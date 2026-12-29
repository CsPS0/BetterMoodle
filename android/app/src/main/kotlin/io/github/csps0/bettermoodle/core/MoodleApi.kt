package io.github.csps0.bettermoodle.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.Base64

/**
 * @property auth the token no longer works: the app returns to the sign-in screen
 * @property network the site could not be reached, so saved data is still worth showing
 */
class MoodleException(
    val code: String,
    message: String,
    val auth: Boolean = false,
    val network: Boolean = false,
    /** Moodle itself said no to this one question, and would say it again. Everything else is trouble that passes. */
    val refused: Boolean = false,
) : Exception(message) {
    /** Until the user has done what [message] says on Moodle's website, Moodle refuses everything with this. */
    val onSite get() = code in ON_SITE

    companion object {
        private val ON_SITE = setOf("forcepasswordchangenotice", "usernotfullysetup", "sitepolicynotagreed")
        private val TROUBLE = setOf("sitemaintenance", "upgraderunning", "dbconnectionfailed")

        /** Moodle's own words for what went wrong. */
        fun told(code: String, message: String) = MoodleException(
            code, message, auth = code == "invalidtoken", refused = code != "invalidtoken" && code !in ON_SITE && code !in TROUBLE && !code.startsWith("dml"),
        )
    }
}

class Tokens(val token: String, val privateToken: String?)

/** What a site tells about its sign-in before anyone has signed in. */
class PublicConfig(val siteName: String, val wwwroot: String, val browserLogin: Boolean, val mobileEnabled: Boolean)

/**
 * Client for the Moodle mobile web service, the interface the official Moodle app uses.
 * The token travels in POST bodies; only file URLs carry it, because pluginfile.php reads it from there.
 */
class MoodleApi(val site: String, token: String, private val renew: suspend (old: String) -> String? = { null }) {
    @Volatile
    private var token = token

    /**
     * Moodle ends every token after a while. When that happens, [renew] may sign in again; the refused
     * request, which did nothing, is then sent once more.
     */
    private suspend fun <T> renewing(block: suspend () -> T): T {
        val used = token
        return try {
            block()
        } catch (e: MoodleException) {
            if (!e.auth) throw e
            token = renew(used) ?: throw e
            block()
        }
    }

    /** Returns a JSONObject, a JSONArray, a plain value, or JSONObject.NULL. */
    suspend fun call(function: String, params: Map<String, Any?> = emptyMap(), userAgent: String = USER_AGENT): Any =
        renewing { checkedCall(function, params, userAgent) }

    private suspend fun checkedCall(function: String, params: Map<String, Any?>, userAgent: String): Any = try {
        rawCall(function, params, userAgent).also { if (function in COURSE_LISTS && it.hasNoCourses()) askCalendar() }
    } catch (e: MoodleException) {
        if (e.code == "errorcoursecontextnotvalid") askCalendar()
        // An expired token arrives as the generic "accessexception", which also covers other
        // refusals. Ask for site info: if that is refused too, the token is dead.
        if (e.code != "accessexception") throw e
        val dead = function == SITE_INFO || try {
            rawCall(SITE_INFO, emptyMap(), USER_AGENT)
            false
        } catch (probe: MoodleException) {
            probe.auth || probe.code == "accessexception"
        }
        throw if (dead) MoodleException("invalidtoken", messageFor("invalidtoken", ""), auth = true) else e
    }

    private fun Any.hasNoCourses() = (this as? JSONArray ?: (this as? JSONObject)?.optJSONArray("courses"))?.length() == 0

    /**
     * While the user has something to do on the website first, Moodle does not say so to every question: the lists of courses
     * are empty, as if there were none, and a course is just "not valid". The calendar tells which it is.
     */
    private suspend fun askCalendar() {
        try {
            rawCall("core_calendar_get_action_events_by_timesort", mapOf("timesortfrom" to Format.now(), "limitnum" to 1), USER_AGENT)
        } catch (e: MoodleException) {
            if (e.onSite || e.network) throw e
        }
    }

    private suspend fun rawCall(function: String, params: Map<String, Any?>, userAgent: String): Any {
        val body = encode(params + mapOf("wstoken" to token, "wsfunction" to function, "moodlewsrestformat" to "json"))
        return post("$site/webservice/rest/server.php", body, userAgent = userAgent)
    }

    /**
     * Puts [files] into one new draft area on the server and returns its id. A submission does not
     * change until mod_assign_save_submission is pointed at that area.
     *
     * One request per file: Moodle holds the size of a whole request against its limit for one file.
     */
    suspend fun uploadDraft(files: List<Pair<String, File>>, onProgress: (Float) -> Unit = {}): Long {
        val total = files.sumOf { it.second.length() }.coerceAtLeast(1)
        var done = 0L
        var area = 0L
        for ((name, file) in files) {
            val size = file.length()
            area = renewing { upload(name, file, area) { part -> onProgress(((done + part * size) / total).coerceAtMost(1f)) } }
            done += size
        }
        return area
    }

    /** An empty draft area, which removes every file when a submission is pointed at it. */
    suspend fun emptyDraft(): Long = (call(UNUSED_DRAFT) as? JSONObject)?.optLong("itemid")?.takeIf { it > 0 }
        ?: throw MoodleException("invalidresponse", tr("A Moodle-oldal nem a várt választ adta."))

    private suspend fun upload(name: String, file: File, area: Long, onProgress: (Float) -> Unit): Long = withContext(Dispatchers.IO) {
        val boundary = "BetterMoodle" + System.nanoTime().toString(36)
        fun field(name: String, value: String) =
            "--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray()

        val head = field("token", token) + field("filearea", "draft") + field("itemid", area.toString()) + run {
            val safe = name.replace("\"", "%22").replace("\r", " ").replace("\n", " ")
            ("--$boundary\r\nContent-Disposition: form-data; name=\"file_1\"; filename=\"$safe\"\r\n" +
                "Content-Type: application/octet-stream\r\n\r\n").toByteArray()
        }
        val tail = "\r\n--$boundary--\r\n".toByteArray()
        val total = head.size + file.length() + tail.size

        val data = request("$site/webservice/upload.php", "multipart/form-data; boundary=$boundary", total) { out ->
            var sent = 0L
            out.write(head)
            file.inputStream().use { input ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    ensureActive()
                    val n = input.read(buffer)
                    if (n < 0) break
                    out.write(buffer, 0, n)
                    sent += n
                    onProgress(sent.toFloat() / file.length())
                }
            }
            out.write(tail)
        }
        val results = data as? JSONArray
        if (results == null || results.length() == 0) throw MoodleException("uploadfailed", tr("A feltöltés nem sikerült."))
        // A refused file (too big, duplicate name) comes back inside a normal answer.
        for (r in results.objects()) {
            if (r.has("error")) {
                val code = r.optString("errortype").ifEmpty { "uploadfailed" }
                throw MoodleException(code, "${r.optString("filename", tr("Fájl"))}: ${messageFor(code, r.optString("error"))}")
            }
        }
        results.getJSONObject(0).getLong("itemid")
    }

    /** Adds the token to a file URL of this site. Null for any other URL: the token never leaves the site. */
    fun fileUrl(url: String?): String? {
        val path = Site.pathOn(site, url) ?: return null
        val file = when {
            path.startsWith("/webservice/pluginfile.php/") -> path
            path.startsWith("/pluginfile.php/") -> "/webservice$path"
            else -> return null
        }
        val query = url.orEmpty().substringAfter('?', "").substringBefore('#')
            .split('&').filter { it.isNotEmpty() && !it.startsWith("token=") }
        return "$site$file?" + (query + "token=$token").joinToString("&")
    }

    class OpenFile(val type: String?, val stream: InputStream)

    /** Opens a file of this site. The caller closes the stream. */
    fun openFile(url: String): OpenFile {
        val signed = fileUrl(url) ?: throw MoodleException("badfileurl", tr("Ez a fájl nem tölthető le az alkalmazásból."))
        try {
            val c = open(signed)
            val status = c.responseCode
            if (c.contentType.orEmpty().contains("application/json")) {
                // Moodle's refusals are JSON, but so can the file itself be.
                val bytes = (if (status < 400) c.inputStream else c.errorStream)?.use { it.readBytes() } ?: ByteArray(0)
                val data = runCatching { JSONTokener(bytes.decodeToString()).nextValue() }.getOrNull() as? JSONObject
                if (data?.has("errorcode") == true) errorIn(data)?.let { throw it }
                if (status in 200..299) return OpenFile(c.contentType, bytes.inputStream())
            }
            if (status !in 200..299) throw MoodleException("http$status", tr("A letöltés nem sikerült (HTTP {1}).", status))
            return OpenFile(c.contentType, c.inputStream)
        } catch (e: IOException) {
            throw interrupted()
        }
    }

    private fun interrupted() = MoodleException("network", tr("Nem sikerült letölteni a fájlt. Ellenőrizd a kapcsolatot."), network = true)

    private suspend fun <T> read(url: String, block: (InputStream) -> T): T = renewing {
        withContext(Dispatchers.IO) {
            try {
                openFile(url).stream.use(block)
            } catch (e: IOException) { // the connection can also drop halfway
                throw interrupted()
            }
        }
    }

    suspend fun fetchText(url: String): String = read(url) { it.readBytes().decodeToString() }

    suspend fun fetchTo(url: String, target: File) {
        read(url) { input -> target.outputStream().use { input.copyTo(it) } }
    }

    companion object {
        const val SITE_INFO = "core_webservice_get_site_info"
        const val UNUSED_DRAFT = "core_files_get_unused_draft_itemid"
        const val SERVICE = "moodle_mobile_app"
        const val URL_SCHEME = "bettermoodle"
        const val USER_AGENT = "BetterMoodle (Android)"
        private val COURSE_LISTS = setOf("core_enrol_get_users_courses", "mod_assign_get_assignments")

        /** tool_mobile_get_autologin_key answers only clients that name themselves like this. */
        const val AUTOLOGIN_USER_AGENT = "BetterMoodle (Android) MoodleMobile"

        suspend fun login(site: String, username: String, password: String): Tokens {
            val data = post(
                "$site/login/token.php",
                encode(mapOf("username" to username, "password" to password, "service" to SERVICE)),
            ) as? JSONObject
            val token = data?.optString("token").orEmpty()
            if (token.isEmpty()) throw MoodleException("notoken", tr("A Moodle-oldal nem adott belépési kulcsot."))
            return Tokens(token, data?.text("privatetoken"))
        }

        /** Null when the site is a Moodle that does not answer this (old versions). */
        suspend fun publicConfig(site: String): PublicConfig? {
            val method = "tool_mobile_get_public_config"
            val body = """[{"index":0,"methodname":"$method","args":{}}]"""
            val answer = post("$site/lib/ajax/service-nologin.php?info=$method", body, "application/json")
            val first = (answer as? JSONArray)?.optJSONObject(0) ?: return null
            val c = first.optJSONObject("data") ?: return null
            return PublicConfig(
                siteName = Html.toText(c.optString("sitename")),
                wwwroot = c.text("httpswwwroot") ?: c.text("wwwroot") ?: site,
                browserLogin = c.optInt("typeoflogin", 1) != 1,
                mobileEnabled = c.flag("enablewebservices") && c.flag("enablemobilewebservice"),
            )
        }

        /** Browser sign-in (single sign-on): Moodle answers by opening bettermoodle://token=... */
        fun browserLoginUrl(site: String, passport: String) =
            "$site/admin/tool/mobile/launch.php?service=$SERVICE&passport=$passport&urlscheme=$URL_SCHEME"

        /** Reads that answer. Null unless it belongs to the sign-in this app started with [passport]. */
        fun readBrowserLogin(link: String?, roots: Collection<String>, passport: String): Tokens? {
            val encoded = link.orEmpty().substringAfter("token=", "").trimEnd('/', '#').ifEmpty { return null }
            val parts = runCatching { Base64.getDecoder().decode(encoded.replace("%3D", "=", true)).decodeToString() }
                .getOrNull()?.split(":::") ?: return null
            if (parts.size < 2 || parts[1].isEmpty()) return null
            if (roots.none { md5(it + passport) == parts[0].lowercase() }) return null
            return Tokens(parts[1], parts.getOrNull(2)?.ifEmpty { null })
        }

        private fun md5(s: String) =
            MessageDigest.getInstance("MD5").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }

        /** Encodes nested parameters the way Moodle reads them: options[0][name]=x */
        fun encode(params: Map<String, Any?>): String {
            val out = StringBuilder()
            fun put(name: String, value: Any?) {
                when (value) {
                    null -> return
                    is Map<*, *> -> value.forEach { (k, v) -> put("$name[$k]", v) }
                    is List<*> -> value.forEachIndexed { i, v -> put("$name[$i]", v) }
                    else -> {
                        if (out.isNotEmpty()) out.append('&')
                        val text = if (value is Boolean) (if (value) "1" else "0") else value.toString()
                        out.append(URLEncoder.encode(name, "UTF-8")).append('=').append(URLEncoder.encode(text, "UTF-8"))
                    }
                }
            }
            params.forEach { (k, v) -> put(k, v) }
            return out.toString()
        }

        private suspend fun post(
            url: String,
            body: String,
            type: String = "application/x-www-form-urlencoded",
            userAgent: String = USER_AGENT,
        ): Any = withContext(Dispatchers.IO) {
            val bytes = body.toByteArray()
            request(url, type, bytes.size.toLong(), userAgent) { it.write(bytes) }
        }

        private fun open(url: String, userAgent: String = USER_AGENT) = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 60_000
            setRequestProperty("User-Agent", userAgent)
        }

        private fun request(
            url: String,
            type: String,
            length: Long,
            userAgent: String = USER_AGENT,
            write: (OutputStream) -> Unit,
        ): Any {
            val text = try {
                val c = open(url, userAgent)
                try {
                    c.requestMethod = "POST"
                    c.doOutput = true
                    c.instanceFollowRedirects = false // a redirect would repeat the request without its body
                    c.setRequestProperty("Content-Type", type)
                    c.setFixedLengthStreamingMode(length)
                    c.outputStream.use(write)
                    val status = c.responseCode
                    if (status in 300..399) {
                        throw MoodleException("redirect", tr("Ez a cím átirányít máshová. Másold be a Moodle-oldal pontos címét a böngészőből."))
                    }
                    if (status !in 200..299) throw MoodleException("http$status", tr("A Moodle-oldal hibát jelzett (HTTP {1}).", status))
                    c.inputStream.use { it.readBytes().decodeToString() }
                } finally {
                    c.disconnect()
                }
            } catch (e: IOException) {
                throw MoodleException("network", tr("Nem sikerült elérni a Moodle-oldalt. Ellenőrizd a címet és az internetkapcsolatot."), network = true)
            }
            val data = try {
                JSONTokener(text).nextValue()
            } catch (e: JSONException) {
                null
            }
            // JSONTokener turns any stray text (an HTML page) into a String.
            if (data == null || data is String && !text.trimStart().startsWith("\"")) {
                throw MoodleException("invalidresponse", tr("A Moodle-oldal nem a várt választ adta. Ellenőrizd a címet."))
            }
            errorIn(data)?.let { throw it }
            return data
        }

        /** REST errors are { exception, errorcode, message }; token.php and upload.php send { error, errorcode }. */
        private fun errorIn(data: Any?): MoodleException? {
            if (data !is JSONObject || (!data.has("exception") && data.text("error") == null)) return null
            val code = data.optString("errorcode")
            return MoodleException.told(code, messageFor(code, data.text("message") ?: data.text("error").orEmpty()))
        }

        private val messages = mapOf(
            "invalidlogin" to "Hibás felhasználónév vagy jelszó.",
            "servicenotavailable" to "Ezen a Moodle-oldalon nincs engedélyezve a mobilalkalmazás-szolgáltatás.",
            "enablewsdescription" to "Ezen a Moodle-oldalon ki vannak kapcsolva a webszolgáltatások.",
            "passwordisexpired" to "A jelszavad lejárt. Változtasd meg a Moodle weboldalán, majd próbáld újra.",
            "sitemaintenance" to "A Moodle-oldal karbantartás alatt áll.",
            "usernotconfirmed" to "A fiókod még nincs megerősítve.",
            "restoredaccountresetpassword" to "A fiókodhoz új jelszót kell beállítanod a Moodle weboldalán.",
            "noguest" to "Vendégfiókkal nem lehet bejelentkezni.",
            "forcepasswordchangenotice" to "Előbb új jelszót kell megadnod a Moodle weboldalán.",
            "usernotfullysetup" to "Előbb ki kell töltened a hiányzó adataidat a Moodle weboldalán.",
            "sitepolicynotagreed" to "Előbb el kell fogadnod a szabályzatot a Moodle weboldalán.",
            "invalidtoken" to "A bejelentkezésed lejárt. Jelentkezz be újra.",
            "userquotalimit" to "Elfogyott a tárhelyed a Moodle-oldalon.",
            "filenameexist" to "Ilyen nevű fájl már van a piszkozatban.",
            "fileoversized" to "A fájl nagyobb a megengedettnél.",
            "nopermissions" to "Ehhez nincs jogosultságod.",
            "requireloginerror" to "Ehhez a kurzushoz nincs hozzáférésed.",
            "submissionslocked" to "A beadás zárolva van.",
        )

        fun messageFor(code: String, fallback: String) =
            messages[code]?.let { tr(it) } ?: Html.toText(fallback).ifEmpty { code.ifEmpty { tr("Ismeretlen hiba") } }
    }
}

// ---- org.json helpers -------------------------------------------------------------------------

fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/** The string at [key], or null when it is missing, JSON null or empty. */
fun JSONObject.text(key: String): String? = if (isNull(key)) null else optString(key).ifEmpty { null }

/** Moodle sends flags as true/false, 1/0 or "1"/"0" depending on the function. */
fun JSONObject.flag(key: String, default: Boolean = false): Boolean =
    if (isNull(key)) default else optString(key).let { it == "true" || it == "1" }
