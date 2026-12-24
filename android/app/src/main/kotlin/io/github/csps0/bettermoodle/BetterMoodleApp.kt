package io.github.csps0.bettermoodle

import android.app.Application
import android.content.Context
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.PublicConfig
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.text
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Edit
import io.github.csps0.bettermoodle.data.Repo
import io.github.csps0.bettermoodle.data.PhoneVault
import io.github.csps0.bettermoodle.data.SavedLogin
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.Vault
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.ThemeChoice
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.URLEncoder
import java.util.UUID

class BetterMoodleApp : Application() {
    val state by lazy { AppState(this) }
}

/** Everything that outlives a screen. */
class AppState(val context: Context, vault: Vault = PhoneVault) {
    // "bettermoodle" is also what the earlier WebView app used, so its site address carries over.
    private val prefs = context.getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
    val login = SavedLogin(prefs, vault)
    private val renewing = Mutex()
    val scope = MainScope()
    val downloads = Downloads(context, context.getSharedPreferences("downloads", Context.MODE_PRIVATE), scope)

    var session by mutableStateOf(Session.load(prefs))
        private set
    var theme by mutableStateOf(ThemeChoice.entries.firstOrNull { it.name == prefs.getString("theme", null) } ?: ThemeChoice.Auto)
        private set

    var look by mutableStateOf(Look.entries.firstOrNull { it.name == prefs.getString("look", null) } ?: Look.Tankonyv)
        private set

    /** By id, for the covers: many answers of Moodle name a course only by its number. */
    var courseNames by mutableStateOf(emptyMap<Long, String>())
        private set

    /** A video fills the screen: the shell hides the system bars. */
    var fullscreen by mutableStateOf(false)

    /** Shown on the sign-in screen: why the app went back there, or what went wrong. */
    var signInMessage by mutableStateOf<String?>(null)
    var signingIn by mutableStateOf(false)
        private set

    /** Titles and HTML for the page view, which are too long to pass in a route. */
    val pages = mutableMapOf<Int, Pair<String, String>>()

    fun keepPage(title: String, html: String): Int {
        val page = title to html
        return page.hashCode().also { pages[it] = page }
    }

    /** Unfinished work by assignment: it must survive scrolling, turning the phone and visiting the website. */
    val edits = mutableMapOf<Long, Edit>()
    val uploadDir get() = File(context.cacheDir, "uploads")

    val lastSite: String? get() = prefs.getString("site", null)

    lateinit var api: MoodleApi
        private set
    lateinit var repo: Repo
        private set

    init {
        session?.let { connect(it); refreshSession() }
        // Copies left by work that was never handed in. Newer ones stay: a camera may still be writing one.
        scope.launch(Dispatchers.IO) {
            val yesterday = System.currentTimeMillis() - 86_400_000
            uploadDir.listFiles()?.filter { it.lastModified() < yesterday }?.forEach { it.deleteRecursively() }
        }
    }

    fun chooseTheme(choice: ThemeChoice) {
        theme = choice
        prefs.edit { putString("theme", choice.name) }
    }

    fun chooseLook(choice: Look) {
        look = choice
        prefs.edit { putString("look", choice.name) }
    }

    fun learnNames(courses: List<Course>) {
        courseNames = courses.associate { it.id to it.name }
    }

    private fun connect(s: Session) {
        api = MoodleApi(s.site, s.token) { old -> renew(s, old) }
        repo = Repo(api, cacheDir())
    }

    private fun cacheDir() = File(context.filesDir, "answers")

    // ---- Sign-in -----------------------------------------------------------------------------

    suspend fun signIn(site: String, username: String, password: String, remember: Boolean) {
        finishSignIn(site, MoodleApi.login(site, username, password))
        login.save(username, if (remember) password else null)
    }

    /** Signs in again with the saved password after Moodle ended the session. Null when that cannot work. */
    private suspend fun renew(of: Session, old: String): String? = renewing.withLock {
        val s = session?.takeIf { it.sameAccount(of) } ?: return null // never give one account's token to another's site
        if (s.token != old) return s.token // another request was first
        val username = login.username ?: return null
        val password = withContext(Dispatchers.IO) { login.password() } ?: return null
        val tokens = try {
            MoodleApi.login(s.site, username, password)
        } catch (e: MoodleException) {
            if (e.network) throw e // no connection says nothing about the password
            // Never try a refused password again: repeated failures can lock the account.
            if (e.code == "invalidlogin") login.forgetPassword()
            return null
        }
        if (session !== s) return null
        val renewed = s.copy(token = tokens.token, privateToken = tokens.privateToken ?: s.privateToken)
        renewed.save(prefs)
        session = renewed
        tokens.token
    }

    /** The address to open in the browser. The random passport ties Moodle's answer to this request. */
    fun startBrowserSignIn(site: String, config: PublicConfig?): String {
        val passport = UUID.randomUUID().toString()
        prefs.edit {
            putString("passport", passport); putString("passportSite", site); putString("passportRoot", config?.wwwroot ?: site)
        }
        return MoodleApi.browserLoginUrl(site, passport)
    }

    fun completeBrowserSignIn(link: String) {
        val passport = prefs.getString("passport", null)
        val site = prefs.getString("passportSite", null)
        if (session != null || passport == null || site == null) return
        val tokens = MoodleApi.readBrowserLogin(link, setOf(site, prefs.getString("passportRoot", null) ?: site), passport)
        prefs.edit { remove("passport"); remove("passportSite"); remove("passportRoot") }
        if (tokens == null) {
            signInMessage = "A böngészős bejelentkezés válasza nem érvényes. Próbáld újra."
            return
        }
        scope.launch {
            signingIn = true
            try {
                finishSignIn(site, tokens)
                login.clear()
            } catch (e: MoodleException) {
                signInMessage = e.message
            } finally {
                signingIn = false
            }
        }
    }

    private suspend fun finishSignIn(site: String, tokens: Tokens) {
        val info = MoodleApi(site, tokens.token).call(MoodleApi.SITE_INFO)
        val s = Session.from(site, tokens, info)
        cacheDir().deleteRecursively()
        s.save(prefs)
        connect(s)
        signInMessage = null
        session = s
    }

    /** Sites change which functions they allow; pick that up without signing in again. */
    private fun refreshSession() = scope.launch {
        val s = session ?: return@launch
        try {
            val info = api.call(MoodleApi.SITE_INFO)
            val now = session ?: return@launch // possibly with a renewed token
            val fresh = Session.from(now.site, Tokens(now.token, now.privateToken), info)
            if (now.sameAccount(s) && fresh.functions.isNotEmpty()) {
                fresh.save(prefs)
                session = fresh
            }
        } catch (e: MoodleException) {
            if (e.auth && session?.sameAccount(s) == true) signOut(e.message)
        }
    }

    /** With a [message] when Moodle ended the session; without one when the user asked for it. */
    fun signOut(message: String? = null) {
        if (session == null) return
        if (message == null) login.forgetPassword()
        Session.clear(prefs)
        session = null
        signInMessage = message
        downloads.forgetAll()
        cacheDir().deleteRecursively()
        edits.values.forEach { it.stop() }
        edits.clear()
        pages.clear()
        uploadDir.deleteRecursively()
        context.getSharedPreferences("positions", Context.MODE_PRIVATE).edit { clear() }
        CookieManager.getInstance().removeAllCookies(null)
        WebStorage.getInstance().deleteAllData()
    }

    // ---- Files -------------------------------------------------------------------------------

    fun downloadKey(file: RemoteFile) = "${file.url.substringBefore('?')}@${file.modified}"

    fun download(file: RemoteFile): Boolean {
        val url = api.fileUrl(file.url) ?: return false
        downloads.start(downloadKey(file), url, file.name, file.mime, file.size)
        return true
    }

    // ---- Website -----------------------------------------------------------------------------

    /**
     * An address that opens [target] on the website already signed in, or null when the site refuses
     * (it allows this once every few minutes, and never for administrators).
     */
    suspend fun signedInUrl(target: String): String? {
        val s = session ?: return null
        val key = s.privateToken ?: return null
        return try {
            val r = api.call("tool_mobile_get_autologin_key", mapOf("privatetoken" to key), MoodleApi.AUTOLOGIN_USER_AGENT) as? JSONObject
            val base = r?.text("autologinurl") ?: return null
            "$base?userid=${s.userId}&key=${r.optString("key")}&urltogo=${URLEncoder.encode(target, "UTF-8")}"
        } catch (e: MoodleException) {
            null
        }
    }
}
