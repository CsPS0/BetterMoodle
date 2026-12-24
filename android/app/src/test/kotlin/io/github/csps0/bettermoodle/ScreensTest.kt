package io.github.csps0.bettermoodle

import android.app.Application
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.performTextInput
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.data.SavedLogin
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.Vault
import io.github.csps0.bettermoodle.ui.BetterMoodleUi
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.ThemeChoice
import io.github.csps0.bettermoodle.ui.screens.webRoute
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate

/** Walks through the real screens against the fake Moodle and keeps a picture of each in build/screens. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "hu-w392dp-h830dp-xhdpi", application = Application::class)
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val moodle = FakeMoodle().fill()
    private lateinit var app: AppState

    @After fun stop() = moodle.close()

    /** The real one needs a phone's key store. */
    private object TestVault : Vault {
        override fun seal(text: String) = text.reversed()
        override fun open(sealed: String) = sealed.reversed()
    }

    private val prefs get() = RuntimeEnvironment.getApplication().getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
    private fun logins() = moodle.logins.get()

    private fun open(theme: ThemeChoice = ThemeChoice.Midnight, signedIn: Boolean = true, look: Look = Look.Tankonyv) {
        val context = RuntimeEnvironment.getApplication()
        if (signedIn) {
            val info = JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap()))
            Session.from(moodle.site, Tokens("good", "private"), info).save(context.getSharedPreferences("bettermoodle", Context.MODE_PRIVATE))
        }
        app = AppState(context, TestVault).apply { chooseTheme(theme); if (look != Look.Tankonyv) chooseLook(look) }
        rule.setContent { BetterMoodleUi(app) }
    }

    private fun waitFor(matcher: SemanticsMatcher) = rule.waitUntil(10_000) { rule.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    private fun waitFor(text: String) = waitFor(hasText(text, substring = true))
    private fun tap(text: String) = rule.onAllNodesWithText(text).onFirst().performClick()

    private fun picture(name: String) {
        rule.waitForIdle()
        val file = File("build/screens/$name.png").apply { parentFile!!.mkdirs() }
        val view = rule.activity.window.decorView
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        rule.runOnUiThread { view.draw(Canvas(bitmap)) }
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun tabs() {
        open()
        waitFor("Matematika 11.B")
        picture("home")
        tap("Naptár"); waitFor(Format.plainDay(LocalDate.now())); picture("calendar")
        tap("Kurzusok"); waitFor("Korábbi kurzusok"); picture("courses")
        tap("Profil"); waitFor("Kijelentkezés"); picture("profile")
        tap("Kezdőlap"); waitFor(hasContentDescription("Értesítések, 1 olvasatlan"))
        rule.onNode(hasContentDescription("Értesítések, 1 olvasatlan")).performClick()
        waitFor("Elmarad a pénteki óra"); picture("notifications")
        rule.onNode(hasContentDescription("Vissza")).performClick()
        waitFor("Matematika 11.B")
    }

    private fun scrollTo(text: String) = rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText(text, substring = true))

    /** One list of every course's assignments, from which each one opens. */
    @Test fun tasksOfEveryCourse() {
        open()
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); picture("tasks")
        for (part in listOf("Közelgő", "Határidő nélkül", "Később nyílik meg", "Kész és korábbi")) scrollTo(part)
        for (text in listOf("5,00 / 5,00", "Nem adtad be", "Nem itt kell beadni", "Nyári feladatsor")) scrollTo(text)
        picture("tasks-end")
        tap("Teendő (6)"); rule.waitForIdle()
        assertTrue(rule.onAllNodesWithText("Kész és korábbi").fetchSemanticsNodes().isEmpty())
        rule.onNode(hasSetTextAction()).performTextInput("hálózati")
        waitFor("Portfólió")
        assertTrue(rule.onAllNodesWithText("Olvasónapló: Az ember tragédiája").fetchSemanticsNodes().isEmpty())
        tap("Packet Tracer labor"); waitFor("labor_v1.pkt")
        rule.onNode(hasContentDescription("Vissza")).performClick()
        waitFor("Portfólió")
    }

    /** Finished work is not asked about again at every look, and one refusal does not empty the list. */
    @Test fun tasksAskOnlyWhatCanHaveChanged() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] == "22") """{"exception":"x","errorcode":"nopermission","message":"nem"}""" else states(it) }
        open()
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése")
        scrollTo("Portfólió")
        fun asked(id: String) = moodle.calls.count { it.function == "mod_assign_get_submission_status" && it.params["assignid"] == id }
        assertEquals(1 to 1, asked("24") to asked("9"))
        for (f in File(app.context.filesDir, "answers").listFiles().orEmpty()) f.setLastModified(System.currentTimeMillis() - 5 * 60_000)
        val later = AppState(app.context, TestVault)
        app = later
        rule.activity.runOnUiThread { rule.activity.setContentView(ComposeView(rule.activity).apply { setContent { BetterMoodleUi(later) } }) }
        waitFor("Matematika 11.B")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése")
        rule.waitUntil(10_000) { asked("9") == 2 }
        rule.waitForIdle()
        assertEquals(1, asked("24"))
    }

    @Test fun tasksShowWithoutConnection() {
        open()
        // Only what has been on the screen is sure to be saved.
        waitFor("Matematika 11.B")
        tap("Kurzusok"); waitFor("Hálózati ismeretek gyakorlat")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése")
        moodle.close()
        val offline = AppState(app.context, TestVault)
        for (f in File(app.context.filesDir, "answers").listFiles().orEmpty()) f.setLastModified(1000)
        app = offline
        rule.activity.runOnUiThread { rule.activity.setContentView(ComposeView(rule.activity).apply { setContent { BetterMoodleUi(offline) } }) }
        waitFor("Matematika 11.B")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); waitFor("Nincs kapcsolat")
        picture("tasks-offline")
        tap("Kezdőlap"); waitFor("Nincs kapcsolat"); picture("home-offline")
        tap("Kurzusok"); waitFor("Nincs kapcsolat"); picture("courses-offline")
    }

    @Test fun lightTheme() = tourIn(ThemeChoice.Light)
    @Test fun oledTheme() = tourIn(ThemeChoice.Oled)
    @Test fun catppuccinTheme() = tourIn(ThemeChoice.Catppuccin)

    @Test fun originalLook() = tourIn(ThemeChoice.Midnight, Look.Eredeti)
    @Test fun originalLookLight() = tourIn(ThemeChoice.Light, Look.Eredeti)
    @Test fun originalLookOled() = tourIn(ThemeChoice.Oled, Look.Eredeti)
    @Test fun originalLookCatppuccin() = tourIn(ThemeChoice.Catppuccin, Look.Eredeti)

    /** The original look is a choice in the developer settings. It changes the app at once and stays after a restart. */
    @Test fun developerSettings() {
        open()
        waitFor("Matematika 11.B")
        assertEquals(Look.Tankonyv, app.look)
        tap("Profil"); waitFor("Fejlesztői beállítások"); tap("Fejlesztői beállítások")
        waitFor("Kinézet"); picture("developer")
        tap("Eredeti"); rule.waitForIdle(); picture("developer-original")
        assertEquals(Look.Eredeti, AppState(app.context, TestVault).look)
        rule.onNode(hasContentDescription("Vissza")).performClick()
        tap("Kezdőlap"); scrollTo("Legutóbb megnyitott kurzusok")
        tap("Profil"); waitFor("Fejlesztői beállítások"); tap("Fejlesztői beállítások")
        waitFor("Kinézet"); tap("Tankönyv"); rule.waitForIdle()
        assertEquals(Look.Tankonyv, AppState(app.context, TestVault).look)
    }

    private fun tourIn(theme: ThemeChoice, look: Look = Look.Tankonyv) {
        val name = theme.name.lowercase() + if (look == Look.Eredeti) "-original" else ""
        open(theme, look = look)
        waitFor("Matematika 11.B")
        picture("home-$name")
        tap("Naptár"); waitFor(LocalDate.now().let { if (look == Look.Eredeti) Format.longDay(it, it) else Format.plainDay(it) }); picture("calendar-$name")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); picture("tasks-$name")
        tap("Profil"); waitFor("Kijelentkezés"); picture("profile-$name")
        tap("Kurzusok"); waitFor("Korábbi kurzusok"); picture("courses-$name")
        tap("Hálózati ismeretek gyakorlat"); waitFor("Tanmenet"); picture("course-$name")
        tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása"); waitFor("labor_v1.pkt"); picture("assign-$name")
        rule.onNode(hasContentDescription("Vissza")).performClick()
        waitFor("Jegyek"); tap("Jegyek"); waitFor("4,67"); picture("grades-$name")
    }

    @Test fun courseAndGrades() {
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat")
        waitFor("Tanmenet")
        picture("course")
        tap("Jegyek"); waitFor("4,67"); picture("grades")
        tap("Tananyag"); tap("Labor fájlok"); waitFor("kiindulas.pkt"); picture("folder")
    }

    /** The player itself needs a phone; this checks everything around it. */
    @Test fun driveVideo() {
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Óravideó"); tap("Óravideó: VLAN alapok")
        waitFor("Megnyitás a Google Drive-ban")
        picture("video")
        tap("Teljes képernyő")
        waitFor(hasContentDescription("Kilépés a teljes képernyőből"))
        assertTrue(app.fullscreen)
        rule.onNode(hasContentDescription("Kilépés a teljes képernyőből")).performClick()
        waitFor("Megnyitás a Google Drive-ban")
    }

    private fun outsideLink(url: String) = Intent(Intent.ACTION_VIEW, Uri.parse("android-app://androidx.navigation/" + webRoute(url, "Moodle")))

    @Test fun foreignPageIsNotLoaded() {
        val course = moodle.answers.getValue("core_course_get_contents")(emptyMap())
        moodle.answers["core_course_get_contents"] = { course.replace("\"modname\":\"quiz\"", "\"modname\":\"quiz\",\"url\":\"https://evil.example/login\"").replace("\"uservisible\":false", "\"uservisible\":true") }
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Témazáró teszt")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Témazáró teszt"))
        tap("Témazáró teszt")
        waitFor("Ez az oldal nem a Moodle-oldalad része")
    }

    /** The navigation library looks for links in the activity's intent, which any app on the phone can send. */
    @Test @Config(application = BetterMoodleApp::class) fun outsideIntentsDoNotNavigate() {
        val extra = outsideLink("https://evil.example/login").putExtra("android-support-nav:controller:deepLinkIds", intArrayOf(1))
        val activity = Robolectric.buildActivity(MainActivity::class.java, extra).create().get()
        assertNull(activity.intent.data)
        assertNull(activity.intent.extras)
    }

    @Test fun manualCompletion() {
        var sent: Map<String, String>? = null
        moodle.answers["core_completion_update_activity_completion_status_manually"] = { sent = it; """{"status":true,"warnings":[]}""" }
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Tanmenet")
        rule.onNode(hasContentDescription("Megjelölés késznek: Tanmenet")).performClick()
        waitFor(hasContentDescription("Kész. Visszavonás: Tanmenet"))
        rule.waitUntil(5000) { sent != null }
        assertEquals("32" to "1", sent?.get("cmid") to sent?.get("completed"))
    }

    /** A file in a draft must not look like finished work. */
    @Test fun draftFilesAreNotShownAsHandedIn() {
        val new = moodle.answers.getValue("mod_assign_get_submission_status")(emptyMap())
        moodle.answers["mod_assign_get_submission_status"] = { new.replace("\"status\":\"new\"", "\"status\":\"draft\"") }
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        rule.onNode(hasText("Hálózati ismeretek gyakorlat")).assertExists()
        rule.onNode(hasText("Beadva", substring = true)).assertDoesNotExist()
        assertTrue(rule.onAllNodes(hasText("Piszkozat, még nincs beadva", substring = true)).fetchSemanticsNodes().size == 2)
    }

    /** Nothing may change on Moodle until the confirmation, and it must send what the user saw. */
    @Test fun handingInNeedsConfirmation() {
        moodle.upload = """[{"itemid":77}]"""
        moodle.answers["mod_assign_save_submission"] = { "[]" }
        // Two files are in; one is taken out, so there is something to save without a file picker.
        val one = moodle.answers.getValue("mod_assign_get_submission_status")(emptyMap())
        moodle.answers["mod_assign_get_submission_status"] = {
            one.replace("\"files\":[", "\"files\":[{\"filename\":\"regi.pkt\",\"fileurl\":\"${moodle.site}/webservice/pluginfile.php/6/regi.pkt\",\"filesize\":10,\"timemodified\":1},")
        }
        fun saves() = moodle.calls.filter { it.function == "mod_assign_save_submission" }
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        picture("assign")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("regi.pkt"))
        rule.onNode(hasContentDescription("Eltávolítás: regi.pkt")).performClick()
        waitFor("Beadás")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Beadás"))
        picture("assign-edit")
        rule.onNode(hasText("Beadás") and hasClickAction()).performClick()
        waitFor("Beadod a megoldást?")
        assertTrue(saves().isEmpty())
        assertTrue(moodle.uploadBody.contains("labor_v1.pkt") && !moodle.uploadBody.contains("regi.pkt"))
        rule.onNodeWithText("Mégse").performClick()
        rule.waitForIdle()
        assertTrue(saves().isEmpty())
        rule.onNode(hasText("Beadás") and hasClickAction()).performClick()
        waitFor("Beadod a megoldást?")
        rule.onAllNodes(hasText("Beadás") and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor("Beadva.")
        assertEquals(1, saves().size)
        assertEquals("77", saves().single().params["plugindata[files_filemanager]"])
        assertTrue(moodle.calls.none { it.function == "mod_assign_submit_for_grading" })
    }

    /** Work added on the website in the meantime must not be replaced by the older list of files. */
    @Test fun handingInStopsWhenTheSubmissionChanged() {
        moodle.upload = """[{"itemid":77}]"""
        moodle.answers["mod_assign_save_submission"] = { "[]" }
        val one = moodle.answers.getValue("mod_assign_get_submission_status")(emptyMap())
        fun with(vararg names: String) = one.replace("\"files\":[", "\"files\":[" + names.joinToString("") {
            "{\"filename\":\"$it\",\"fileurl\":\"${moodle.site}/webservice/pluginfile.php/6/$it\",\"filesize\":10,\"timemodified\":1},"
        })
        moodle.answers["mod_assign_get_submission_status"] = { with("regi.pkt") }
        fun saves() = moodle.calls.filter { it.function == "mod_assign_save_submission" }
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("regi.pkt"))
        rule.onNode(hasContentDescription("Eltávolítás: regi.pkt")).performClick()
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Beadás"))
        rule.onNode(hasText("Beadás") and hasClickAction()).performClick()
        waitFor("Beadod a megoldást?")
        moodle.answers["mod_assign_get_submission_status"] = { with("regi.pkt", "final.pkt") }
        rule.onAllNodes(hasText("Beadás") and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor("A beadásod közben megváltozott")
        assertTrue(saves().isEmpty())
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("final.pkt"))
        // What was taken out stays taken out, and the new file goes along.
        rule.onNode(hasContentDescription("Visszaállítás: regi.pkt")).assertExists()
        moodle.uploadBodies.clear()
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Beadás"))
        // The message about the change is still on the screen: the list must scroll the button clear of it.
        rule.onNode(hasScrollAction()).performTouchInput { swipeUp() }
        rule.onNode(hasText("Beadás") and hasClickAction()).performClick()
        waitFor("Beadod a megoldást?")
        assertTrue(moodle.uploadBody.contains("final.pkt") && !moodle.uploadBody.contains("regi.pkt"))
        rule.onAllNodes(hasText("Beadás") and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor("Beadva.")
        assertEquals(1, saves().size)
    }

    @Test fun savedDataShowsWithoutConnection() {
        open()
        waitFor("Matematika 11.B")
        rule.waitUntil(5000) { File(app.context.filesDir, "answers").listFiles().orEmpty().count { it.name.endsWith(".json") } >= 2 }
        moodle.close()
        val offline = AppState(app.context, TestVault)
        app = offline
        rule.activity.runOnUiThread { rule.activity.setContentView(ComposeView(rule.activity).apply { setContent { BetterMoodleUi(offline) } }) }
        waitFor("Matematika 11.B")
    }

    @Test fun expiredSignInGoesBackWithAReason() {
        open()
        waitFor("Matematika 11.B")
        moodle.token = "other"
        tap("Naptár")
        waitFor("A bejelentkezésed lejárt")
        assertNull(app.session)
        picture("signin-expired")
    }

    /** Moodle ends the session: with a saved password nobody notices. */
    @Test fun expiredSignInIsRenewedWithTheSavedPassword() {
        SavedLogin(prefs, TestVault).save("anna", "jo")
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár")
        // The title of the chosen day, which is there only once the month has loaded.
        waitFor(Format.plainDay(LocalDate.now()))
        rule.waitUntil(10_000) { app.session?.token == "new" }
        assertEquals(1, logins())
        tap("Profil"); waitFor("Kijelentkezés")
        // The renewed token is what the next start uses.
        assertEquals("new", Session.load(prefs)?.token)
    }

    /** A changed password is tried once, then asked for, with the address and name filled in. */
    @Test fun refusedSavedPasswordIsNotTriedAgain() {
        SavedLogin(prefs, TestVault).save("anna", "regi")
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár")
        waitFor("A bejelentkezésed lejárt")
        assertEquals(1, logins())
        assertNull(SavedLogin(prefs, TestVault).password())
        waitFor("anna")
        waitFor(moodle.site)
    }

    @Test fun signingInRemembersAndSigningOutForgets() {
        prefs.edit().putString("site", moodle.site).commit()
        open(signedIn = false)
        waitFor("Felhasználónév")
        picture("signin-password")
        rule.onNode(hasText("Felhasználónév") and hasSetTextAction()).performTextInput("anna")
        rule.onNode(hasText("Jelszó") and hasSetTextAction()).performTextInput("jo")
        rule.onNode(hasText("Bejelentkezés") and hasClickAction()).performScrollTo().performClick()
        waitFor("Matematika 11.B")
        rule.waitUntil(5000) { app.login.password() == "jo" }
        tap("Profil"); tap("Kijelentkezés")
        waitFor("Kijelentkezel?")
        rule.onAllNodes(hasText("Kijelentkezés") and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor("anna")
        assertNull(app.login.password())
        assertNull(app.session)
    }

    @Test fun signInScreen() {
        open(signedIn = false)
        picture("signin")
        rule.onNode(hasText("Moodle-cím")).performTextInput("nem cím")
        tap("Tovább")
        waitFor("Ez nem jó cím")
    }
}
