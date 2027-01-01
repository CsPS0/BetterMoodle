package io.github.csps0.bettermoodle

import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import io.github.csps0.bettermoodle.core.Aside
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.PublicConfig
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.text
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Edit
import io.github.csps0.bettermoodle.data.Notices
import io.github.csps0.bettermoodle.data.Repo
import io.github.csps0.bettermoodle.data.PhoneVault
import io.github.csps0.bettermoodle.data.SavedLogin
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.Updater
import io.github.csps0.bettermoodle.data.Updates
import io.github.csps0.bettermoodle.data.Vault
import io.github.csps0.bettermoodle.data.Watch
import io.github.csps0.bettermoodle.ui.AppIcon
import io.github.csps0.bettermoodle.ui.Cover
import io.github.csps0.bettermoodle.ui.Look
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.NonCancellable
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
    val updater = Updater(context, scope)

    var session by mutableStateOf(Session.load(prefs))
        private set

    init {
        Cover.readFrom(context)
    }

    /** What the settings screens change. */
    var settings by mutableStateOf(settingsIn(prefs))
        private set

    var look by mutableStateOf(Look.entries.firstOrNull { it.name == prefs.getString("look", null) } ?: Look.Tankonyv)
        private set

    /** What this account has put aside. It is not one of the settings: a code for them must not carry it. */
    var aside by mutableStateOf(asideIn(prefs, session))
        private set

    /** By id, for the covers: many answers of Moodle name a course only by its number. */
    var courseNames by mutableStateOf(emptyMap<Long, String>())
        private set

    /** The shorter names that the user gave to courses, teachers and other things. */
    val names by derivedStateOf { settings.namesFor(courseNames) }

    /** The books arrive on the shelf once, when the app has just opened. */
    var shelfFilled = false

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
        // Kept from the first start on: signing in leaves traces that would make a new user look like an old one.
        if (!prefs.contains("settings")) change(settings) else speak()
        downloads.wifiOnly = settings.wifiOnly
        session?.let { connect(it); refreshSession() }
        // Copies left by work that was never handed in. Newer ones stay: a camera may still be writing one.
        scope.launch(Dispatchers.IO) {
            val yesterday = System.currentTimeMillis() - 86_400_000
            uploadDir.listFiles()?.filter { it.lastModified() < yesterday }?.forEach { it.deleteRecursively() }
        }
        updater.cleanUpAtStart()
    }

    /** What is saved, for the app and for what runs without it (data/Watch.kt). */
    companion object {
        fun settingsIn(prefs: SharedPreferences): Settings {
            // Before the app had other languages it was Hungarian: whoever used it then keeps that until they choose another.
            val used = listOf("settings", "theme", "look", "site").any(prefs::contains)
            prefs.getString("settings", null)?.let { saved ->
                runCatching { JSONObject(saved).let { Settings.from(if (it.has("language")) it else it.put("language", "hu")) } }.onSuccess { return it }
            }
            // The versions before this one knew only the name of a theme.
            val old = when (prefs.getString("theme", null)) { "Light" -> "light"; "Midnight" -> "midnight"; "Oled" -> "oled"; "Catppuccin" -> "catppuccin"; else -> null }
            return (if (old == null) Settings() else Settings().choose(old)).copy(language = if (used) "hu" else Lang.AUTO)
        }

        fun speak(context: Context, settings: Settings) {
            val phone = context.resources.configuration.locales
            Lang.use(settings.language, List(phone.size()) { phone[it] })
        }

        private const val SITES = 5
        private fun whose(s: Session) = "${s.site} ${s.userId}"
        fun asideIn(prefs: SharedPreferences, s: Session?): Aside {
            val saved = prefs.getString("aside", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
            return if (s != null && saved?.text("whose") == whose(s)) Aside.from(saved) else Aside()
        }
    }

    /** Again when the app opens: the phone's language may have changed since. */
    fun speak() = speak(context, settings)

    fun change(to: Settings) {
        val before = settings
        settings = to
        speak()
        downloads.wifiOnly = to.wifiOnly
        prefs.edit { putString("settings", to.json().toString()) }
        if (to.notify != before.notify || to.topics != before.topics || to.remind != before.remind) {
            Watch.plan(context, to, session != null)
            if (to.notify) Watch.soon(context, to, session != null) else scope.launch { Watch.stop(context) }
        }
        if (to.notify && to.language != before.language) Notices.name(context)
        if (!to.updates) {
            updater.cancel()
            update = null
        }
    }

    // ---- Notifications and new versions ------------------------------------------------------

    /** Where a notification leads that the user has tapped. The shell goes there. */
    var going by mutableStateOf<Notices.Target?>(null)

    /** The number of a newer version, until the user puts it aside. */
    var update by mutableStateOf<String?>(null)
        private set

    /** The app has come to the front. */
    fun opened() {
        Watch.plan(context, settings, session != null)
        if (settings.updates) scope.launch {
            update = Updates.check(context)?.takeIf { !Updates.isLeft(context, it) }
            updater.syncSize(Updates.knownSize(context))
        }
    }

    /** The app was left: what was done in it, such as a task handed in, counts for the reminders. */
    fun left() = Watch.soon(context, settings, session != null)

    fun leaveUpdate() {
        updater.cancel()
        update?.let { Updates.leave(context, it) }
        update = null
    }

    fun sawNotifications(newest: Long) {
        val s = session ?: return
        scope.launch { Watch.sawBell(context, s, newest) }
    }

    // ---- The icon in the launcher ------------------------------------------------------------

    private fun component(icon: AppIcon) = ComponentName(context, "${AppActivity::class.java.name.substringBeforeLast('.')}.${icon.alias}")

    var icon by mutableStateOf(AppIcon.entries.firstOrNull {
        context.packageManager.getComponentEnabledSetting(component(it)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
    } ?: AppIcon.Klasszikus)
        private set

    /** The one from the manifest is on until something turns it off. */
    private fun isOn(one: AppIcon) = when (context.packageManager.getComponentEnabledSetting(component(one))) {
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
        PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> one == AppIcon.Klasszikus
        else -> false
    }

    /** A change that was cut short leaves two icons in the launcher. Called when the app is left: turning one off may close it. */
    fun repairIcon() {
        if (nextIcon == null && AppIcon.entries.count(::isOn) > 1) chooseIcon(icon)
    }

    /** Chosen, but the activity still has to start again: Android closes one that was opened through an icon that is turned off. */
    var nextIcon: AppIcon? = null

    fun chooseIcon(choice: AppIcon) {
        icon = choice
        fun state(one: AppIcon) = if (one == choice) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        if (Build.VERSION.SDK_INT >= 33) {
            return context.packageManager.setComponentEnabledSettings(AppIcon.entries.map { PackageManager.ComponentEnabledSetting(component(it), state(it), PackageManager.DONT_KILL_APP) })
        }
        // The new one first: with none of them on, a launcher takes the app off the home screen.
        for (one in AppIcon.entries.sortedBy { it != choice }) context.packageManager.setComponentEnabledSetting(component(one), state(one), PackageManager.DONT_KILL_APP)
    }

    fun chooseLook(choice: Look) {
        look = choice
        prefs.edit { putString("look", choice.name) }
    }

    fun change(to: Aside) {
        val s = session ?: return
        aside = to
        prefs.edit { putString("aside", to.json().put("whose", whose(s)).toString()) }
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

    /**
     * Signs in again with the saved password after Moodle ended the session. Null when that cannot work.
     * Once begun it goes on when the screen that asked is left: otherwise the new token is lost, and the next screen signs in once more.
     */
    private suspend fun renew(of: Session, old: String): String? = renewing.withLock { withContext(NonCancellable) { signInAgain(of, old) } }

    private suspend fun signInAgain(of: Session, old: String): String? {
        // Never give one account's token to another's site. Whoever asked has signed out: a refusal would end the sign-in of the next one.
        val s = session?.takeIf { it.sameAccount(of) } ?: throw CancellationException("Signed out")
        if (s.token != old) return s.token // another request was first
        val username = login.username ?: return null
        val password = withContext(Dispatchers.IO) { login.password() } ?: return null
        val tokens = try {
            MoodleApi.login(s.site, username, password)
        } catch (e: MoodleException) {
            if (e.network) throw e // no connection says nothing about the password
            if (session !== s) return signInAgain(of, old) // the user did not wait for this: another password may be saved by now
            // Never try a refused password again: repeated failures can lock the account.
            if (e.code == "invalidlogin") login.forgetPassword()
            return null
        }
        if (session !== s) return signInAgain(of, old)
        val renewed = s.copy(token = tokens.token, privateToken = tokens.privateToken ?: s.privateToken)
        renewed.save(prefs)
        session = renewed
        return tokens.token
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
            signInMessage = tr("A böngészős bejelentkezés válasza nem érvényes. Próbáld újra.")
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
        lastSite?.takeIf { it != site }?.let { moveCourses(it, site) }
        s.save(prefs)
        connect(s)
        signInMessage = null
        aside = asideIn(prefs, s)
        session = s
        Watch.plan(context, settings, true)
        Watch.soon(context, settings, true)
    }

    /**
     * Courses are known by their numbers, and another Moodle has other courses under the same ones. So the names and covers
     * that the user chose for them stay with their site. They are not in the settings, whose codes must not carry them.
     */
    private fun moveCourses(from: String, to: String) {
        val elsewhere = prefs.getString("coursesElsewhere", null)?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()
        val there = elsewhere.optJSONObject(to)
        elsewhere.remove(to)
        if (settings.courses.isNotEmpty()) elsewhere.put(from, settings.coursesJson())
        while (elsewhere.length() > SITES) elsewhere.remove(elsewhere.keys().next())
        prefs.edit { putString("coursesElsewhere", elsewhere.toString()) }
        change(settings.withCourses(there))
    }

    /** Sites change which functions they allow; pick that up without signing in again. */
    private fun refreshSession() = scope.launch {
        val s = session ?: return@launch
        try {
            val info = api.call(MoodleApi.SITE_INFO)
            renewing.withLock { // not in the middle of signing in again
                val now = session ?: return@launch // possibly with a renewed token
                val fresh = Session.from(now.site, Tokens(now.token, now.privateToken), info)
                if (now.sameAccount(s) && fresh.functions.isNotEmpty()) {
                    fresh.save(prefs)
                    session = fresh
                }
            }
        } catch (e: MoodleException) {
            if (e.auth && session?.sameAccount(s) == true) signOut(e.message)
        }
    }

    /** With a [message] when Moodle ended the session; without one when the user asked for it. */
    fun signOut(message: String? = null) {
        if (session == null) return
        if (message == null) {
            login.forgetPassword()
            prefs.edit { remove("aside") }
        }
        Session.clear(prefs)
        session = null
        courseNames = emptyMap()
        signInMessage = message
        going = null
        Watch.plan(context, settings, false)
        scope.launch { Watch.stop(context) }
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
