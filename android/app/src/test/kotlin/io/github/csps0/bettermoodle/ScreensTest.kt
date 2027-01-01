package io.github.csps0.bettermoodle

import android.app.Application
import android.app.DownloadManager
import android.content.ComponentName
import android.app.NotificationManager
import android.app.job.JobScheduler
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import io.github.csps0.bettermoodle.core.CourseCovers
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.builtInThemes
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.core.words
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.SavedLogin
import io.github.csps0.bettermoodle.core.Topic
import io.github.csps0.bettermoodle.data.Notices
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Repo
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.TaskLoader
import io.github.csps0.bettermoodle.data.Updates
import io.github.csps0.bettermoodle.data.Vault
import io.github.csps0.bettermoodle.ui.AppIcon
import io.github.csps0.bettermoodle.ui.BetterMoodleUi
import io.github.csps0.bettermoodle.ui.Cover
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.coverStyles
import io.github.csps0.bettermoodle.ui.screens.webRoute
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowDialog
import java.io.File
import java.io.IOException
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.util.TimeZone
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Walks through the real screens against the fake Moodle and keeps a picture of each in build/screens. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "hu-w392dp-h830dp-xhdpi", application = Application::class)
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val moodle = FakeMoodle().fill()
    private lateinit var app: AppState

    @After fun stop() {
        moodle.close()
        Lang.use("hu")
    }

    /** The real one needs a phone's key store. */
    private object TestVault : Vault {
        override fun seal(text: String) = text.reversed()
        override fun open(sealed: String) = sealed.reversed()
    }

    private val prefs get() = RuntimeEnvironment.getApplication().getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
    private fun logins() = moodle.logins.get()

    private fun account() = Session.from(moodle.site, Tokens("good", "private"), JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap())))

    /** What the app was told when it was open some time ago. If Moodle broke off, that much less. */
    private fun told(minutesAgo: Long) {
        val dir = File(RuntimeEnvironment.getApplication().filesDir, "answers")
        val repo = Repo(MoodleApi(moodle.site, "good"), dir)
        val reads = CoroutineScope(Dispatchers.Default).launch {
            for (query in listOf(Queries.courses(account()), Queries.deadlines())) repo.fetch(query)
            try { TaskLoader(repo, account()).load(true) {} } catch (_: MoodleException) {}
        }
        until(20) { reads.isCompleted }
        for (f in dir.listFiles()!!) assertTrue(f.setLastModified(System.currentTimeMillis() - minutesAgo * 60_000))
    }

    private fun open(theme: String = "midnight", signedIn: Boolean = true, look: Look = Look.Tankonyv, offered: Boolean = true, show: (@Composable () -> Unit) -> Unit = rule::setContent) {
        val context = RuntimeEnvironment.getApplication()
        if (signedIn) account().save(prefs)
        app = AppState(context, TestVault).apply { change(Settings(offered = offered).choose(theme)); if (look != Look.Tankonyv) chooseLook(look) }
        show { BetterMoodleUi(app) }
    }

    /** Waits for something that is not on the screen. What the app does on the main thread only goes on when the test lets it. */
    private fun until(seconds: Long = 10, happened: () -> Boolean) = rule.waitUntil(seconds * 1000) { rule.waitForIdle(); happened() }
    private fun waitFor(matcher: SemanticsMatcher) = rule.waitUntil(10_000) { rule.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }
    private fun waitFor(text: String) = waitFor(hasText(text, substring = true))
    private fun tap(text: String) = rule.onAllNodesWithText(text).onFirst().performClick()

    /** A dialog has a window of its own. */
    private fun dialog(name: String) = picture(name, ShadowDialog.getLatestDialog().window!!.decorView)

    private fun picture(name: String, view: View = rule.activity.window.decorView) {
        rule.waitForIdle()
        val file = File("build/screens/$name.png").apply { parentFile!!.mkdirs() }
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

    private fun described(text: String) = rule.onNode(hasContentDescription(text))
    private fun shows(text: String) = rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()

    /** Moodle cannot delete a notification, so the app remembers which ones are gone and marks them as read. */
    @Test fun notificationsCanBeDeleted() {
        val graded = "Tanár Éva értékelte a feladatodat"
        val post = "Új bejegyzés: Elmarad a pénteki óra"
        open()
        waitFor(hasContentDescription("Értesítések, 1 olvasatlan")); described("Értesítések, 1 olvasatlan").performClick()
        waitFor(graded); described("Törlés: $graded").performClick()
        waitFor("Törölve a listából."); picture("notifications-deleted")
        assertEquals(listOf("1"), moodle.read.toList())
        assertFalse(shows(graded)); assertTrue(shows(post))
        tap("Visszavonás"); waitFor(graded)
        described("Törlés: $graded").performClick(); waitFor("Törölve a listából.")
        assertTrue(AppState(app.context, TestVault).aside.isGone(1))
        rule.mainClock.advanceTimeBy(12_000); rule.waitForIdle()
        tap("Összes törlése"); waitFor("Nincs értesítésed"); waitFor("A lista üres."); picture("notifications-empty")
        tap("Visszavonás"); waitFor(post)
        assertFalse(shows(graded))
        // In the first look the button is a picture beside the title.
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; rule.waitForIdle(); picture("notifications-original")
        described("Összes törlése").performClick(); waitFor("Nincs értesítésed")
        rule.runOnIdle { app.chooseLook(Look.Tankonyv) }
        back(); waitFor("Matematika 11.B")
        described("Értesítések").assertExists()
        // Moodle ending the session does not bring them back. Another account has its own, and signing out forgets them.
        val aside = app.aside
        rule.runOnIdle { app.signOut("Lejárt") }
        assertTrue(prefs.contains("aside"))
        val info = JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap()))
        fun again(user: Int) = Session.from(moodle.site, Tokens("good", "private"), info.put("userid", user)).save(prefs).let { AppState(app.context, TestVault) }
        assertEquals(aside, again(5).aside)
        assertFalse(again(6).aside.isGone(1))
        rule.runOnIdle { again(5).signOut() }
        assertFalse(prefs.contains("aside"))
    }

    /** What Moodle did not take stays on the list. */
    @Test fun aRefusedNotificationStays() {
        moodle.answers["core_message_mark_notification_read"] = { """{"exception":"x","errorcode":"nopermission","message":"Most nem lehet"}""" }
        open()
        waitFor(hasContentDescription("Értesítések, 1 olvasatlan")); described("Értesítések, 1 olvasatlan").performClick()
        waitFor("Tanár Éva értékelte a feladatodat"); described("Törlés: Tanár Éva értékelte a feladatodat").performClick()
        waitFor("Most nem lehet")
        assertTrue(shows("Tanár Éva értékelte a feladatodat"))
        assertFalse(app.aside.isGone(1))
    }

    /** Another course of Maths: it has the picture that the first one has. */
    private fun oneMoreOfMaths() {
        val courses = moodle.answers.getValue("core_enrol_get_users_courses")
        moodle.answers["core_enrol_get_users_courses"] = { courses(it).dropLast(1) + """,{"id":51,"fullname":"Matematika emelt szint","shortname":"MATE","progress":null,"enddate":0,"lastaccess":1,"isfavourite":false}]""" }
    }

    @Test fun notificationsAreOfferedOnce() {
        open(offered = false)
        waitFor("Szóljon a telefon?"); picture("offer")
        tap("Nem kell"); waitFor("A beállításokban később is bekapcsolhatod.")
        assertFalse(shows("Szóljon a telefon?"))
        assertTrue(app.settings.offered && !app.settings.notify)
        rule.runOnIdle { app.change(app.settings.copy(offered = false)) }
        tap("Bekapcsolom"); waitFor("kiválaszthatod, miről szóljon")
        assertTrue(app.settings.notify)
        assertEquals(1, app.context.getSystemService(JobScheduler::class.java).allPendingJobs.count { it.isPeriodic })
        assertTrue(app.context.getSystemService(NotificationManager::class.java).notificationChannels.isEmpty()) // they come with the first one
    }

    @Test fun notificationSettings() {
        open("light")
        tap("Profil"); tap("Beállítások"); waitFor("Kikapcsolva"); picture("settings-list")
        tap("Értesítések"); waitFor("Értesítések a telefonon"); picture("notify-off")
        assertFalse(shows("Miről szóljon?"))
        tap("Értesítések a telefonon"); waitFor("Miről szóljon?"); picture("notify-on")
        rule.onNodeWithText("Jegyek").performScrollTo().performClick()
        rule.onNodeWithText("1 nappal és 3 órával is").performScrollTo().performClick(); picture("notify-remind")
        rule.waitForIdle()
        assertFalse(Topic.Grades in app.settings.topics)
        assertEquals(listOf(24, 3), app.settings.remindHours)
        rule.onNodeWithText("Próbaértesítés").performScrollTo().performClick(); rule.waitForIdle()
        val shown = app.context.getSystemService(NotificationManager::class.java).activeNotifications
        assertEquals("Működnek az értesítések", shown.single { it.id == "test".hashCode() }.notification.extras.getString("android.title"))
        rule.onNodeWithText("Új változat keresése").performScrollTo().performClick(); picture("notify-end")
        rule.waitForIdle()
        assertFalse(app.settings.updates || shows("Ha megjelent egy újabb BetterMoodle."))
        rule.onNodeWithText("Értesítések a telefonon").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals(0, app.context.getSystemService(JobScheduler::class.java).allPendingJobs.size)
        assertEquals(app.settings, AppState(app.context, TestVault).settings)
    }

    @Test fun aNewVersionIsOnTheFirstScreen() {
        Updates.address = moodle.releases
        moodle.release = """{"tag_name":"v${"99.1.0"}","assets":[{"name":"BetterMoodle-android.apk","size":33554432,"browser_download_url":"https://github.com/CsPS0/BetterMoodle/releases/download/x/BetterMoodle-android.apk"}]}"""
        open()
        rule.runOnIdle { app.opened() }
        waitFor("Új változat: 99.1.0"); waitFor("Az alkalmazás letölti és telepíti (32,0 MB)."); waitFor("Frissítés"); picture("update")
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; waitFor("Új változat: 99.1.0")
        tap("Most nem"); rule.waitForIdle()
        assertFalse(shows("Új változat"))
        rule.runOnIdle { app.opened() }; rule.waitForIdle()
        assertNull(app.update)
    }

    @Test fun aTappedNotificationOpensItsPage() {
        moodle.answers["core_course_get_course_module"] = { """{"cm":{"id":102,"course":24,"modname":"assign","instance":2,"name":"Packet Tracer labor"},"warnings":[]}""" }
        open()
        waitFor("Matematika 11.B")
        rule.runOnIdle { app.going = Notices.Target("course/24?tab=1", 1) }
        waitFor("1. labor")
        until { "1" in moodle.read }
        rule.runOnIdle { app.going = Notices.Target("${moodle.site}/mod/assign/view.php?id=102", 0) }
        waitFor("Állítsd be a két kapcsolót")
        rule.runOnIdle { app.going = Notices.Target("notifications", 0) }
        waitFor("Elmarad a pénteki óra")
        rule.runOnIdle { app.going = Notices.Target("update", 0) }
        waitFor("Matematika 11.B")
    }

    @Test @Config(qualifiers = "de-w392dp-h830dp-xhdpi") fun notificationSettingsInGerman() {
        open(offered = false)
        rule.runOnIdle { app.change(app.settings.copy(language = "de")) }
        waitFor("Benachrichtigungen einschalten?"); picture("offer-de")
        rule.runOnIdle { app.change(app.settings.copy(notify = true)); app.going = Notices.Target("settings/notify", 0) }
        waitFor("Benachrichtigungen auf dem Handy"); picture("notify-de")
    }

    @Test fun sameCovers() {
        val notice = "Matematika 11.B és Matematika emelt szint borítóján ugyanaz a rajz van."
        oneMoreOfMaths()
        open()
        waitFor(notice); picture("same")
        tap("Lecserélem"); waitFor("Egyforma borítók"); waitFor("Válassz némelyiknek"); picture("same-list")
        tap("Matematika emelt szint"); waitFor("A halvány rajzok már egy másik kurzusodon vannak."); picture("same-choose")
        find("Fizika").performClick(); rule.waitForIdle()
        assertEquals("fizika", app.settings.courses.getValue(51).art)
        back(); waitFor("Minden kurzusod borítóján más a rajz."); picture("same-solved")
        tap("Matematika emelt szint"); waitFor("Vissza az eredetire"); tap("Vissza az eredetire"); back(); back()
        waitFor(notice); tap("Maradjon így"); waitFor("Rendben, maradnak.")
        assertFalse(shows(notice))
        assertEquals(listOf(setOf(48L, 51L)), AppState(app.context, TestVault).aside.same)
        // A third one with the same picture is something new.
        rule.runOnIdle { app.change(app.settings.copy(courses = mapOf(49L to CourseCovers(art = "matek")))) }
        waitFor("3 kurzusod borítóján ugyanaz a rajz van."); picture("same-three")
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; rule.waitForIdle()
        assertFalse(shows("ugyanaz a rajz"))
    }

    /** Shorter names, which only the user sees: from the course's page, for teachers, and for anything else. */
    @Test fun shortNames() {
        val long = "Hálózati ismeretek gyakorlat"
        val teacher = "Dr. Mintané Teszt Katalin"
        open("light")
        waitFor(long); tap("Kurzusok"); waitFor("Korábbi kurzusok"); tap(long)
        waitFor(hasContentDescription("Átnevezés")); picture("names-course"); described("Átnevezés").performClick()
        waitFor("Csak te látod."); rule.onNode(hasSetTextAction()).performTextInput("Hálózat"); dialog("names-dialog")
        tap("Mentés"); waitFor("Hálózat"); picture("names-course-short")
        assertFalse(shows(long))
        assertEquals("Hálózat", app.settings.courses.getValue(24).name)
        back(); waitFor("Matematika 11.B"); assertTrue(shows("Hálózat")); assertFalse(shows(long)); picture("names-courses")
        // Found by either name, and the picture is still that of the long one.
        assertEquals(Cover.artOf(24, long, Settings()), Cover.artOf(24, app.courseNames.getValue(24), app.settings))
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); assertFalse(shows(long))
        for (query in listOf("hálózati ismeretek", "hálózat")) {
            rule.onNode(hasSetTextAction()).performTextReplacement(query); waitFor("Portfólió")
            assertFalse(shows("Olvasónapló"))
        }
        picture("names-tasks")
        tap("Kezdőlap"); rule.waitForIdle(); assertFalse(shows(long)); picture("names-home")

        tap("Profil"); tap("Beállítások"); waitFor("Rövid név kurzusoknak"); picture("names-in-settings"); tap("Nevek")
        waitFor("A kurzusaid neve"); waitFor(long); picture("names")
        // The teachers come after the courses.
        scrollTo(teacher); tap(teacher); waitFor("Rövid név")
        rule.onNode(hasSetTextAction()).performTextInput("Kati néni"); tap("Mentés"); waitFor("Kati néni")
        assertEquals(mapOf(teacher to "Kati néni"), app.settings.names)
        scrollTo("Hozzáadás"); tap("Hozzáadás"); waitFor("Így áll a Moodle-ban")
        val fields = rule.onAllNodes(hasSetTextAction())
        fields[0].performTextInput("Ta"); waitFor("Legalább három betű kell"); fields[0].performTextInput("nár Évi"); fields[1].performTextInput("Évi"); dialog("names-add")
        rule.onAllNodesWithText("Hozzáadás").onLast().performClick()
        fun last() = app.settings.names["Tanár Évi"]
        waitFor("Tanár Évi"); assertEquals("Évi", last())
        picture("names-end")
        // Emptied: gone.
        tap("Évi"); waitFor("Rövid név"); rule.onNode(hasSetTextAction()).performTextReplacement(""); tap("Mentés"); rule.waitForIdle()
        assertEquals(null, last())
        rule.runOnIdle { app.change(app.settings.copy(names = app.settings.names + ("Tanár Éva" to "Évi néni"))) }
        back(); back(); tap("Kezdőlap"); waitFor(hasContentDescription("Értesítések, 1 olvasatlan")); described("Értesítések, 1 olvasatlan").performClick()
        waitFor("Évi néni értékelte a feladatodat"); assertFalse(shows("Tanár Éva")); picture("names-notifications")
        described("Törlés: Évi néni értékelte a feladatodat").assertExists()
        // They stay when the app starts again, and the first look has them too.
        assertEquals(app.settings, AppState(app.context, TestVault).settings)
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; back(); waitFor("Hálózat"); assertFalse(shows(long)); picture("names-original")
        tap("Profil"); tap("Beállítások"); tap("Nevek"); waitFor(long); picture("names-original-list")
    }

    /** The list and the page of the same task count the days in the same way. */
    @Test fun overdueTask() {
        val tasks = moodle.answers.getValue("mod_assign_get_assignments")
        // Late in the evening three days ago: less than three times 24 hours.
        val due = java.time.LocalDate.now().minusDays(3).atTime(23, 59).atZone(java.time.ZoneId.systemDefault()).toEpochSecond()
        moodle.answers["mod_assign_get_assignments"] = { tasks(it).replaceFirst(Regex("(\"cmid\":102,.*?\"duedate\":)\\d+", RegexOption.DOT_MATCHES_ALL), "$1$due") }
        open("light")
        waitFor("Matematika 11.B"); tap("Feladatok"); waitFor("3 napja lejárt")
        tap("Packet Tracer labor"); waitFor("labor_v1.pkt"); waitFor("3 napja lejárt")
    }

    /** The dialogs with a field on smaller phones: nothing may be cut off, and they have to come to rest. */
    private fun dialogsFit(width: Int) {
        open("light")
        waitFor("Matematika 11.B"); tap("Profil"); tap("Beállítások"); tap("Nevek"); waitFor("A kurzusaid neve")
        fun fits(name: String) {
            dialog("$name-$width")
            val window = ShadowDialog.getLatestDialog().window!!.decorView.width
            for (node in rule.onAllNodes(hasSetTextAction()).fetchSemanticsNodes()) assertTrue("$name: ${node.boundsInRoot} in $window", node.boundsInRoot.left >= 0 && node.boundsInRoot.right <= window && node.size.width == node.boundsInRoot.width.toInt())
        }
        tap("Matematika 11.B"); waitFor("Csak te látod."); fits("dialog-name"); tap("Mégse"); rule.waitForIdle()
        scrollTo("Hozzáadás"); tap("Hozzáadás"); waitFor("Így áll a Moodle-ban"); fits("dialog-add"); tap("Mégse"); rule.waitForIdle()
        back(); tap("Téma"); find("Saját szín keverése").performClick(); waitFor("Színkód"); fits("dialog-colour")
    }

    @Test @Config(qualifiers = "hu-w360dp-h740dp-xhdpi") fun dialogsFitAUsualPhone() = dialogsFit(360)
    @Test @Config(qualifiers = "hu-w320dp-h568dp-xhdpi") fun dialogsFitASmallPhone() = dialogsFit(320)

    /** Waits as well: parts of a page come from different answers, and one can be later than the others. */
    private fun scrollTo(text: String) = rule.waitUntil("\"$text\" is on the page", 10_000) {
        runCatching { rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText(text, substring = true)) }.isSuccess
    }

    /** What a day is for stands with the name, and a quiz that has opened is not over. */
    @Test fun openingsAndGradingOnTheHomePage() {
        val now = System.currentTimeMillis() / 1000
        fun event(id: Int, type: String, what: String, days: Int) = """{"id":$id,"name":"Témazáró $id $what","activityname":"Témazáró $id","modulename":"quiz",
            "eventtype":"$type","timesort":${now + days * 86400},"course":{"id":48,"fullname":"Matematika 11.B"},"url":"${moodle.site}/mod/quiz/view.php?id=$id"}"""
        moodle.answers["core_calendar_get_action_events_by_timesort"] = {
            """{"events":[${event(1, "open", "megnyílik", -1)},${event(2, "open", "megnyílik", 3)},${event(3, "gradingdue", "értékelése esedékes", 4)}]}"""
        }
        open()
        waitFor("Témazáró 2 megnyílik"); waitFor("Témazáró 3 értékelése esedékes"); waitFor("2 teendő")
        for (text in listOf("Lejárt", "Témazáró 1")) assertTrue(text, rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isEmpty())
    }

    /** Late is only what can still be done: nothing on paper, nothing that is closed, nothing that has its grade although nothing was handed in, and no old date for those who got more time. */
    private fun whatIsLate(look: Look) {
        val now = Format.now()
        fun event(id: Int, name: String, type: String, days: Int, can: Boolean = true) = """{"id":${id * 10 + days},"name":"$name esedékes","activityname":"$name","modulename":"assign","eventtype":"$type","timesort":${now + days * 86400},
            "course":{"id":24,"fullname":"Hálózati ismeretek gyakorlat"},"url":"${moodle.site}/mod/assign/view.php?id=${100 + id}","action":{"name":"Beadás","itemcount":1,"actionable":$can}}"""
        moodle.answers["core_calendar_get_action_events_by_timesort"] = {
            """{"events":[${event(26, "Papíros dolgozat", "due", -5, can = false)},${event(24, "1. házi feladat", "due", -4)},${event(2, "Packet Tracer labor", "due", -3)},${event(4, "Beszámoló beadása", "due", -2)}]}"""
        }
        moodle.moreTime(29 to event(2, "Packet Tracer labor", "extension", 9))
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] == "24") """{"lastattempt":{"submission":{"status":"new","plugins":[]},"canedit":true,"locked":false,"gradingstatus":"graded"}}""" else states(it) }
        open(look = look)
        fun top(text: String) = rule.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().singleOrNull()?.positionInRoot?.y ?: 0f
        waitFor("Beszámoló beadása"); until { !shows("1. házi feladat") && top("Packet Tracer labor") > top("Beszámoló beadása") }
        assertFalse(shows("Papíros dolgozat"))
        assertEquals("only the new date", 1, rule.onAllNodes(hasText("Packet Tracer labor", substring = true)).fetchSemanticsNodes().size)
        picture("home-late-$look")
        assertEquals("nothing is asked about the rest", setOf("4", "24"), moodle.calls.filter { it.function == "mod_assign_get_submission_status" }.map { it.params["assignid"] }.toSet())
        // Coming back, it is not there for a moment and then gone.
        tap("Kurzusok"); waitFor("Hálózati")
        rule.mainClock.autoAdvance = false
        tap("Kezdőlap"); rule.mainClock.advanceTimeByFrame(); rule.mainClock.advanceTimeByFrame()
        assertTrue(shows("Beszámoló beadása")); assertFalse(shows("1. házi feladat"))
        rule.mainClock.autoAdvance = true
    }
    @Test fun onlyWhatCanBeDoneIsLate() = whatIsLate(Look.Tankonyv)
    @Test fun onlyWhatCanBeDoneIsLateOriginalLook() = whatIsLate(Look.Eredeti)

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

    /** The list is there before it is known how the user stands. Until then finished work would show as late. */
    @Test fun tasksWaitForTheirStates() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        val answer = CountDownLatch(1)
        moodle.answers["mod_assign_get_submission_status"] = { answer.await(10, TimeUnit.SECONDS); states(it) }
        open()
        waitFor("Matematika 11.B"); tap("Feladatok")
        until { moodle.calls.count { it.function == "mod_assign_get_submission_status" } > 1 }
        tap("Kezdőlap"); waitFor("Matematika 11.B"); tap("Feladatok"); rule.waitForIdle()
        assertTrue(rule.onAllNodesWithText("Feladat vagy kurzus keresése").fetchSemanticsNodes().isEmpty())
        answer.countDown()
        waitFor("Feladat vagy kurzus keresése"); scrollTo("Kész és korábbi")
    }

    /** Finished work is not asked about again at every look, and one refusal does not empty the list. */
    @Test fun tasksAskOnlyWhatCanHaveChanged() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] == "22") """{"exception":"x","errorcode":"nopermission","message":"nem"}""" else states(it) }
        fun asked(id: String) = moodle.calls.count { it.function == "mod_assign_get_submission_status" && it.params["assignid"] == id }
        told(minutesAgo = 5)
        assertEquals(1 to 1, asked("24") to asked("9"))
        open()
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése")
        assertEquals(1 to 2, asked("24") to asked("9"))
        scrollTo("Portfólió")
    }

    /** In a course that the user teaches there are numbers in place of a state of their own, and nothing to hand in. */
    @Test fun numbersForThoseWhoGrade() = whoGrades(Look.Tankonyv)
    @Test fun numbersForThoseWhoGradeOriginalLook() = whoGrades(Look.Eredeti)

    private fun whoGrades(look: Look) {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        fun summary(total: Int, submitted: Int, waiting: Int) = """{"gradingsummary":{"participantcount":$total,"submissionssubmittedcount":$submitted,"submissionsneedgradingcount":$waiting}}"""
        moodle.answers["mod_assign_get_submission_status"] = {
            when (it["assignid"]) {
                "2" -> summary(22, 20, 5)
                "4" -> summary(22, 3, 0)
                "21" -> summary(22, 22, 0)
                // Separate groups: Moodle says nothing until it is asked about one of the user's own.
                "22" -> when (it["groupid"]) { "7" -> summary(10, 4, 1); "8" -> summary(12, 5, 2); else -> "{}" }
                "9" -> "{}"
                else -> states(it)
            }
        }
        // Their pages need them among the course's material.
        val contents = moodle.answers.getValue("core_course_get_contents")
        fun module(id: Int, name: String) = """{"id":$id,"name":"$name","modname":"assign","uservisible":true,"visible":1,"url":"${moodle.site}/mod/assign/view.php?id=$id"}"""
        moodle.answers["core_course_get_contents"] = {
            JSONArray(contents(it)).put(JSONObject("""{"id":3,"name":"3. hét","summary":"","modules":[${module(122, "Portfólió")},${module(109, "Olvasónapló: Az ember tragédiája")}]}""")).toString()
        }
        moodle.answers["core_group_get_activity_allowed_groups"] = { """{"groups":[${if (it["cmid"] == "122") """{"id":7,"name":"A"},{"id":8,"name":"B"}""" else ""}],"canaccessallgroups":false,"warnings":[]}""" }
        open(look = look)
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); waitFor("Javításra vár")
        for (text in listOf("5 javításra vár", "20 / 22 beadva", "3 javításra vár", "9 / 22 beadva", "3 / 22 beadva", "22 / 22 beadva")) scrollTo(text)
        scrollTo("Javításra vár"); picture("tasks-grading-$look")
        // Two with works to grade and two of the user's own. What only the class has to do is not among them.
        tap("Teendő (4)"); rule.waitForIdle()
        for (text in listOf("Beszámoló beadása", "Olvasónapló: Az ember tragédiája")) assertTrue(text, rule.onAllNodesWithText(text).fetchSemanticsNodes().isEmpty())
        tap("Packet Tracer labor"); waitFor("5 javításra vár"); waitFor("20 / 22 beadva"); waitFor("Leadott munkák")
        picture("assign-grading-$look")
        for (text in listOf("Beadásom", "Még nincs fájl.", "A beadás most nem szerkeszthető.", "Még nincs beadva")) assertTrue(text, rule.onAllNodesWithText(text).fetchSemanticsNodes().isEmpty())
        rule.onNode(hasContentDescription("Vissza")).performClick()
        tap("Portfólió"); waitFor("3 javításra vár"); waitFor("9 / 22 beadva")
        rule.onNode(hasContentDescription("Vissza")).performClick()
        tap("Mind (11)"); scrollTo("Olvasónapló: Az ember tragédiája"); tap("Olvasónapló: Az ember tragédiája"); waitFor("Itt nincs mit beadnod")
        assertTrue(rule.onAllNodesWithText("Leadott munkák").fetchSemanticsNodes().isEmpty())
    }

    /** Moodle 5.1 has the numbers of a whole course in one answer, and only those are right: for groups that hand in together, for works without a grade, and for whoever may only look. */
    @Test fun numbersFromTheOverviewOfTheCourse() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        val info = moodle.answers.getValue(MoodleApi.SITE_INFO)
        moodle.answers[MoodleApi.SITE_INFO] = { JSONObject(info(it)).apply { getJSONArray("functions").put(JSONObject("""{"name":"core_courseformat_get_overview_information","version":"1"}""")) }.toString() }
        moodle.answers["mod_assign_get_submission_status"] = {
            fun summary(total: Int, submitted: Int, waiting: Int) = """{"gradingsummary":{"participantcount":$total,"submissionssubmittedcount":$submitted,"submissionsneedgradingcount":$waiting}}"""
            when (it["assignid"]) {
                "2" -> summary(8, 5, 0) // teams, of which Moodle never says that they wait
                "4" -> summary(22, 3, 3) // it gives no grade
                "21" -> summary(8, 5, 3) // the user may only look
                "22" -> "{}" // separate groups
                else -> states(it)
            }
        }
        fun item(key: String, content: String, alerts: Int = 0) = """{"key":"$key","alertcount":"$alerts","contentjson":${JSONObject.quote(content)}}"""
        fun row(cmid: Int, total: Int, submitted: Int, waiting: Int) =
            """{"cmid":$cmid,"haserror":false,"items":[${item("submissions", """{"value":$submitted,"content":"<strong>$submitted</strong>, összesen $total"}""")},${item("actions", "{}", waiting)}]}"""
        var waiting = 2
        moodle.answers["core_courseformat_get_overview_information"] = {
            """{"courseid":${it["courseid"]},"hasintegration":true,"headers":[],"activities":[${row(102, 8, 5, waiting)},${row(104, 22, 3, 0)},{"cmid":121,"haserror":false,"items":[${item("duedate", "{}")}]},${row(122, 22, 9, 3)}]}"""
        }
        fun asked(function: String) = moodle.calls.count { function in it.function }
        moodle.grades = setOf(24)
        open()
        waitFor("Javításra vár"); waitFor("2 javításra vár"); waitFor("3 javításra vár")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); waitFor("5 / 8 beadva")
        for (text in listOf("9 / 22 beadva", "3 / 22 beadva")) scrollTo(text)
        assertEquals("only the course with such assignments, and none of its groups", 1 to 0, asked("get_overview_information") to asked("get_activity_allowed_groups"))
        assertEquals(setOf("24"), moodle.calls.filter { "get_overview_information" in it.function }.map { it.params["courseid"] }.toSet())
        // Coming back from the website, the numbers are asked for again.
        waiting = 1
        tap("Teendő (5)"); rule.waitForIdle()
        for (text in listOf("Beszámoló beadása", "Alhálózatok számolása")) assertTrue(text, rule.onAllNodesWithText(text).fetchSemanticsNodes().isEmpty())
        tap("Packet Tracer labor"); waitFor("1 javításra vár"); waitFor("5 / 8 beadva"); waitFor("Leadott munkák")
    }

    /** An older Moodle counts works that wait for a grade also where none is given. */
    @Test fun withoutAGradeNothingWaits() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        val list = moodle.answers.getValue("mod_assign_get_assignments")
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] in listOf("2", "4")) """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":7}}""" else states(it) }
        moodle.answers["mod_assign_get_assignments"] = { list(it).replace(""""cmid":104,""", """"cmid":104,"grade":0,""").replace(""""cmid":102,""", """"cmid":102,"grade":-3,""") }
        moodle.grades = setOf(24)
        open()
        waitFor("Javításra vár"); waitFor("7 javításra vár")
        assertEquals(1, rule.onAllNodes(hasText("7 javításra vár", substring = true)).fetchSemanticsNodes().size)
    }

    /** The first screen finds out that there is something to grade, also when it has a list from before, or one that was interrupted. */
    @Test fun homeNoticesNewWorks() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        // Moodle answers about four and then says nothing sensible any more.
        var left = 4
        moodle.answers["mod_assign_get_submission_status"] = { synchronized(this) { if (left-- > 0) states(it) else "<html>" } }
        told(minutesAgo = 5)
        moodle.calls.clear()
        moodle.answers["mod_assign_get_submission_status"] = {
            if (it["assignid"] in listOf("26", "27", "25", "24")) """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":6}}""" else states(it)
        }
        moodle.grades = setOf(48, 49)
        open()
        waitFor("Javításra vár"); waitFor("6 javításra vár")
        val asked = moodle.calls.filter { it.function == "mod_assign_get_submission_status" }.map { it.params["assignid"] }.toSet()
        assertEquals("nothing outside the courses where the user grades", emptySet<String?>(), asked - setOf("1", "23", "24", "25", "26", "9", "27"))
    }

    /** Moodle has everything for the first screen but the states of the assignments, about which it only says [code]. */
    private fun homeWhenMoodleSays(code: String) {
        moodle.answers["mod_assign_get_submission_status"] = { """{"exception":"moodle_exception","errorcode":"$code","message":"No."}""" }
        moodle.grades = setOf(24)
        open()
        waitFor("Matematika 11.B")
        until(20) { Queries.gradable() in app.repo.askedThrough }
        rule.waitForIdle(); Thread.sleep(300); rule.waitForIdle()
    }

    /** What the first screen does not know about works to grade, it says. */
    @Test fun homeSaysWhenMoodleBreaksOff() {
        homeWhenMoodleSays("sitemaintenance")
        waitFor("A Moodle-oldal karbantartás alatt áll. A legutóbb mentett adatokat látod.")
    }

    /** What Moodle does not want to tell is no trouble: nobody can do anything about it. */
    @Test fun homeIsSilentAboutRefusals() {
        homeWhenMoodleSays("nopermissions")
        for (text in listOf("Ehhez nincs jogosultságod.", "A legutóbb mentett adatokat látod.", "Javításra vár")) assertFalse(text, shows(text))
    }

    /** When Moodle breaks off in the middle, the page of an assignment does not claim that there is nothing to do. */
    @Test fun assignmentWithoutItsNumbers() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        val info = moodle.answers.getValue(MoodleApi.SITE_INFO)
        moodle.answers[MoodleApi.SITE_INFO] = { JSONObject(info(it)).apply { getJSONArray("functions").put(JSONObject("""{"name":"core_courseformat_get_overview_information","version":"1"}""")) }.toString() }
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] == "2") "{}" else states(it) }
        var overview = "<html>"
        moodle.answers["core_courseformat_get_overview_information"] = { overview }
        open()
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); waitFor("A Moodle-oldal nem a várt választ adta.")
        tap("Mind (11)"); scrollTo("Packet Tracer labor"); tap("Packet Tracer labor"); waitFor("Az állapot nem elérhető"); waitFor("A Moodle-oldal nem a várt választ adta.")
        assertFalse(shows("Itt nincs mit beadnod")); picture("assignment-unknown")
        overview = """{"courseid":24,"activities":[{"cmid":102,"haserror":false,"items":[]}]}"""
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.4f) }
        waitFor("Itt nincs mit beadnod")
        assertFalse(shows("A Moodle-oldal nem a várt választ adta."))
    }

    /** What is left of last year's courses does not push this year's works off the first screen. */
    @Test fun worksOfPastCoursesComeLast() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        val courses = moodle.answers.getValue("core_enrol_get_users_courses")
        moodle.answers["core_enrol_get_users_courses"] = { JSONArray(courses(it)).apply { for (i in 0 until length()) if (getJSONObject(i).getInt("id") == 48) getJSONObject(i).put("enddate", 1000) }.toString() }
        moodle.answers["mod_assign_get_submission_status"] = {
            if (it["assignid"] in listOf("1", "2", "23", "24", "25")) """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":${it["assignid"]}}}""" else states(it)
        }
        moodle.grades = setOf(24, 48)
        open()
        waitFor("és még 2 feladat"); waitFor("2 javításra vár"); waitFor("25 javításra vár")
        val top = { text: String -> rule.onAllNodesWithText(text).fetchSemanticsNodes().first().boundsInRoot.top }
        assertTrue(top("2 javításra vár") < top("25 javításra vár"))
    }

    /** Under a day of the calendar stands only the time: what is over may well have been done. */
    @Test fun calendarSaysOnlyTheTime() {
        val past = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toEpochSecond()
        moodle.answers["core_calendar_get_calendar_monthly_view"] = {
            """{"weeks":[{"days":[{"mday":${LocalDate.now().dayOfMonth},"events":[{"id":1,"name":"Dolgozat határideje","activityname":"Dolgozat","modulename":"assign","eventtype":"due","timestart":$past,"timesort":$past,"course":{"id":48,"fullname":"Matematika 11.B"}}]}]}]}"""
        }
        open()
        tap("Naptár"); waitFor("Dolgozat"); waitFor(Format.time(past))
        assertTrue(rule.onAllNodes(hasText("lejárt", substring = true)).fetchSemanticsNodes().isEmpty())
        assertEquals(1, moodle.calls.count { it.function == "core_calendar_get_calendar_monthly_view" })
    }

    /** Somebody is on a journey, or their profile has the wrong time zone: midnight at home is 23:00 of the day before here. */
    @Test fun calendarOfAnotherTimeZone() {
        val zone = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone("Europe/London"))
        try {
            val month = YearMonth.now()
            moodle.answers["core_calendar_get_calendar_monthly_view"] = {
                val asked = YearMonth.of(it.getValue("year").toInt(), it.getValue("month").toInt())
                (1..asked.lengthOfMonth()).joinToString(",", "{\"weeks\":[{\"days\":[", "]}]}") { d ->
                    val midnight = asked.atDay(d).atStartOfDay(ZoneId.of("Europe/Budapest")).toEpochSecond()
                    val event = """{"id":$d,"name":"Napló","activityname":"Napló","modulename":"assign","eventtype":"due","timestart":$midnight,"timesort":$midnight,"course":{"id":48,"fullname":"Matematika 11.B"}}"""
                    """{"mday":$d,"timestamp":$midnight,"events":[${if (d == 1 && asked == month.plusMonths(1)) event else ""}]}"""
                }
            }
            open()
            tap("Naptár"); waitFor(Format.plainDay(LocalDate.now()))
            val last = month.atEndOfMonth()
            waitFor(hasContentDescription(Format.longDay(last, LocalDate.now()) + ", 1 esemény"))
            described(Format.longDay(last, LocalDate.now()) + ", 1 esemény").performClick()
            waitFor("Napló"); waitFor("23:00")
        } finally {
            TimeZone.setDefault(zone)
        }
    }

    /** Works come in and get their grades somewhere else, so an old number is asked for again. */
    @Test fun numbersOfWorksAreAskedAgain() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        var waiting = 5
        moodle.answers["mod_assign_get_submission_status"] = { if (it["assignid"] == "21") """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":$waiting}}""" else states(it) }
        told(minutesAgo = 5)
        waiting = 2
        open()
        tap("Feladatok"); waitFor("2 javításra vár")
    }

    /** What waits for grades is on the first screen too, above the deadlines: the first ones, and a way to the rest. */
    @Test fun gradingOnTheHomePage() {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        moodle.answers["mod_assign_get_submission_status"] = {
            if (it["assignid"] in listOf("2", "4", "9", "21", "22")) """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":${it["assignid"]}}}""" else states(it)
        }
        moodle.grades = setOf(24, 49)
        open()
        waitFor("Javításra vár"); waitFor("és még 2 feladat"); picture("home-grading")
        assertEquals(3, rule.onAllNodes(hasText("javításra vár", substring = true)).fetchSemanticsNodes().size)
        tap("és még 2 feladat"); waitFor("Feladat vagy kurzus keresése"); scrollTo("22 javításra vár")
        tap("Kezdőlap"); waitFor("és még 2 feladat")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése")
    }

    /** The screen can be measured after the courses have arrived and before the next frame. Then the books come onto the shelf in the middle of the measuring. */
    @Test fun coursesArriveBetweenTwoFrames() {
        val courses = moodle.answers.getValue("core_enrol_get_users_courses")
        val answer = CountDownLatch(1)
        moodle.answers["core_enrol_get_users_courses"] = { answer.await(10, TimeUnit.SECONDS); courses(it) }
        open()
        waitFor("Később"); rule.waitForIdle()
        rule.mainClock.autoAdvance = false
        answer.countDown()
        until { app.repo.inMemory(Queries.courses(account())) != null }
        Thread.sleep(300); rule.waitForIdle()
        picture("shelf") // drawing measures first
        rule.mainClock.autoAdvance = true
        waitFor("Matematika 11.B")
    }

    /** A list follows what was first in it. When another book takes the first place, the shelf shows that one. */
    @Test fun shelfShowsItsNewFirstBook() {
        open()
        waitFor("Matematika 11.B"); rule.waitForIdle()
        val courses = moodle.answers.getValue("core_enrol_get_users_courses")
        moodle.answers["core_enrol_get_users_courses"] = { courses(it).dropLast(1) + """,{"id":61,"fullname":"Testnevelés 11.B","shortname":"TESI","progress":null,"enddate":0,"lastaccess":${System.currentTimeMillis() / 1000 + 60},"isfavourite":false}]""" }
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.4f) }
        waitFor("Testnevelés 11.B")
        rule.waitForIdle()
        // Without the scrolling its edge would still peek in on the left.
        assertTrue(rule.onNodeWithText("Testnevelés 11.B").getUnclippedBoundsInRoot().left.value > 0)
    }

    /** For whoever grades nothing the first screen does not ask about each assignment, and that they do not grade is one question every few hours. */
    @Test fun homeDoesNotAskAboutEachAssignment() {
        /** The one that is late can have its grade all the same. */
        fun asked() = moodle.calls.filter { it.function == "mod_assign_get_submission_status" }.map { it.params["assignid"] }.toSet() to moodle.calls.count { "capabilities[0]" in it.params }
        open()
        waitFor("Matematika 11.B")
        // With all the answers stored, and not only all the questions asked: the next start reads them.
        until(20) { Queries.gradable() in app.repo.askedThrough && app.repo.inMemory(Queries.submission(9)) != null }
        assertEquals(setOf("9") to 1, asked())
        // The deadlines came first.
        assertTrue(moodle.calls.indexOfFirst { "action_events" in it.function } < moodle.calls.indexOfFirst { it.function == "mod_assign_get_assignments" })
        for (f in File(app.context.filesDir, "answers").listFiles().orEmpty()) f.setLastModified(System.currentTimeMillis() - 5 * 3_600_000)
        val later = AppState(app.context, TestVault)
        app = later
        val events = moodle.calls.count { "action_events" in it.function }
        rule.activity.runOnUiThread { rule.activity.setContentView(ComposeView(rule.activity).apply { setContent { BetterMoodleUi(later) } }) }
        until { moodle.calls.count { "action_events" in it.function } > events }
        rule.waitForIdle(); Thread.sleep(600); rule.waitForIdle()
        assertEquals(setOf("9") to 1, asked())
        assertTrue(rule.onAllNodesWithText("Javításra vár").fetchSemanticsNodes().isEmpty())
    }

    @Test fun tasksShowWithoutConnection() {
        told(minutesAgo = 3 * 24 * 60)
        moodle.close()
        open()
        waitFor("Matematika 11.B")
        tap("Feladatok"); waitFor("Feladat vagy kurzus keresése"); waitFor("Nincs kapcsolat")
        picture("tasks-offline")
        tap("Kezdőlap"); waitFor("Nincs kapcsolat"); picture("home-offline")
        tap("Kurzusok"); waitFor("Nincs kapcsolat"); picture("courses-offline")
    }

    @Test fun lightTheme() = tourIn("light")
    @Test fun oledTheme() = tourIn("oled")
    @Test fun catppuccinTheme() = tourIn("catppuccin")

    @Test fun originalLook() = tourIn("midnight", Look.Eredeti)
    @Test fun originalLookLight() = tourIn("light", Look.Eredeti)
    @Test fun originalLookOled() = tourIn("oled", Look.Eredeti)
    @Test fun originalLookCatppuccin() = tourIn("catppuccin", Look.Eredeti)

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

    /** The five names of the versions before there was more to choose. They were in Hungarian, so the app stays that. */
    @Test fun oldThemeIsKept() {
        val old = Settings(language = "hu")
        prefs.edit().putString("theme", "Oled").commit()
        assertEquals(old.choose("oled"), AppState(RuntimeEnvironment.getApplication(), TestVault).settings)
        prefs.edit().remove("settings").putString("theme", "Auto").commit()
        assertEquals(old, AppState(RuntimeEnvironment.getApplication(), TestVault).settings)
        prefs.edit().putString("settings", JSONObject(old.json().toString()).apply { remove("language") }.toString()).commit()
        assertEquals("hu", AppState(RuntimeEnvironment.getApplication(), TestVault).settings.language)
    }

    /** A new user gets the phone's language, also at the second start, when there is an account already. */
    @Test @Config(qualifiers = "de-w392dp-h830dp-xhdpi") fun newUserGetsThePhonesLanguage() {
        open(signedIn = false)
        waitFor("Welches Moodle benutzt du?"); picture("signin-de")
        tap("English"); waitFor("Which Moodle do you use?")
        tap("Magyar"); waitFor("Melyik Moodle-t használod?")
        prefs.edit().clear().commit()
        AppState(app.context, TestVault)
        prefs.edit().putString("site", moodle.site).commit()
        assertEquals("auto", AppState(app.context, TestVault).settings.language)
        assertEquals("de", Lang.id)
    }

    @Test fun english() = tourOfWords("en")
    @Test fun german() = tourOfWords("de")

    /** Every screen in [language]. None may still show a text that the app has a translation for. */
    private fun tourOfWords(language: String) {
        val seen = sortedSetOf<String>()
        val left = words.filter { (text, both) -> both[if (language == "en") 0 else 1] != text }.keys.map { it.substringBefore('|') }
            .map { it.split(Regex("""\{\d\}""")) }.map { parts ->
                // "{1} óra" stands for a number of hours, not for every sentence that ends so.
                Regex(parts.joinToString(if (parts.sumOf { it.count(Char::isLetter) } < 8) "\\d+" else ".+", transform = Regex::escape))
            }
        fun look(name: String) {
            picture("$name-$language")
            for (node in rule.onAllNodes(SemanticsMatcher("any") { true }, useUnmergedTree = true).fetchSemanticsNodes()) {
                val texts = node.config.getOrElse(SemanticsProperties.Text) { emptyList() }.map { it.text } + node.config.getOrElse(SemanticsProperties.ContentDescription) { emptyList() }
                for (text in texts) { seen += text; assertTrue("$name: \"$text\" is not translated", Lang.ALL.any { it.second == text } || left.none { it.matches(text) }) }
            }
        }
        fun go(text: String, then: String = text) { tap(tr(text)); waitFor(tr(then)) }
        fun back() { rule.onNode(hasContentDescription(tr("Vissza"))).performClick(); rule.waitForIdle() }

        // Moodle writes these labels itself, in its own language.
        val course = moodle.answers.getValue("core_course_get_contents")(emptyMap())
        moodle.answers["core_course_get_contents"] = { course.replace("Határidő:", "Due:") }
        oneMoreOfMaths()
        prefs.edit().putString("settings", Settings(language = language).json().toString()).commit()
        val info = JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap()))
        Session.from(moodle.site, Tokens("good", "private"), info).save(prefs)
        app = AppState(RuntimeEnvironment.getApplication(), TestVault)
        assertEquals(language, Lang.id)
        rule.setContent { BetterMoodleUi(app) }
        waitFor(tr("Szóljon a telefon?")); waitFor("Matematika 11.B"); look("home-offer")
        go("Nem kell", "Rendben. A beállításokban később is bekapcsolhatod.")
        waitFor(tr("{1} és {2} borítóján ugyanaz a rajz van.", "Matematika 11.B", "Matematika emelt szint")); look("home")
        go("Lecserélem", "Egyforma borítók"); look("same"); tap("Matematika emelt szint"); waitFor(tr("Rajz")); look("same-choose"); back(); back()
        go("Maradjon így", "Rendben, maradnak. A beállításokban később is átállíthatod őket."); look("same-kept")
        described(tr("Értesítések, {1} olvasatlan", 1)).performClick(); waitFor("Tanár Éva"); look("notifications")
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; look("notifications-original"); rule.runOnIdle { app.chooseLook(Look.Tankonyv) }; rule.waitForIdle()
        tap(tr("Összes törlése")); waitFor(tr("Nincs értesítésed")); look("notifications-empty"); back()
        go("Naptár", "Kezdőlap"); waitFor(Format.plainDay(LocalDate.now())); look("calendar")
        go("Feladatok", "Feladat vagy kurzus keresése"); look("tasks")
        rule.onNode(hasSetTextAction()).performTextInput("nincs"); waitFor(tr("Nincs ilyen feladat")); look("tasks-none")
        go("Kurzusok", "Korábbi kurzusok"); look("courses")
        tap("Hálózati ismeretek gyakorlat"); waitFor("Tanmenet"); look("course")
        tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása"); waitFor("labor_v1.pkt"); look("assign")
        back(); tap("Közlemények"); waitFor("Elmarad a pénteki óra"); look("forum")
        back(); go("Jegyek"); waitFor("4,67"); look("grades"); back()
        go("Profil", "Kijelentkezés"); look("profile")
        go("Jegyeim"); rule.waitUntil(10_000) { rule.onAllNodes(hasContentDescription(tr("Betöltés|folyamatban"))).fetchSemanticsNodes().isEmpty() }; look("my-grades"); back()
        go("Letöltött fájlok", "Még nem töltöttél le semmit"); look("downloads"); back()
        go("Fejlesztői beállítások", "Kinézet"); look("developer"); tap(tr("Eredeti")); rule.waitForIdle(); back()
        for ((tab, name) in listOf("Kezdőlap" to "home", "Naptár" to "calendar", "Feladatok" to "tasks", "Kurzusok" to "courses", "Profil" to "profile")) {
            rule.onNode(hasText(tr(tab)) and hasClickAction() and SemanticsMatcher.keyIsDefined(SemanticsProperties.Selected)).performClick()
            rule.waitForIdle(); look("$name-original")
        }
        assertEquals(Look.Eredeti, app.look)
        go("Fejlesztői beállítások", "Kinézet"); tap(tr("Tankönyv")); rule.waitForIdle(); back()
        go("Beállítások", "Alkalmazásikon"); look("settings")
        go("Téma", "Kiemelőszín"); look("settings-theme")
        rule.onAllNodesWithText(tr("Új téma")).onFirst().performScrollTo().performClick(); waitFor(tr("A téma neve")); look("settings-theme-new"); back(); back()
        go("Borítók", "Rajzstílus"); look("settings-covers"); back()
        go("Kurzusok"); tap("Matematika 11.B"); waitFor(tr("Rajz")); look("settings-course"); back(); back()
        go("Kezdőlap és menü", "Ezzel nyílik meg"); look("settings-home"); back()
        go("Alkalmazásikon"); look("settings-icon"); back()
        go("Nevek", "A tanáraid neve"); scrollTo("Tanár Éva"); look("settings-names")
        tap("Matematika 11.B"); waitFor(tr("Rövid név")); look("settings-names-one"); tap(tr("Mégse")); rule.waitForIdle()
        scrollTo(tr("Hozzáadás")); look("settings-names-end"); tap(tr("Hozzáadás")); waitFor(tr("Így áll a Moodle-ban")); look("settings-names-add"); tap(tr("Mégse")); rule.waitForIdle(); back()
        go("Értesítések", "Új változat keresése"); tap(tr("Értesítések a telefonon")); waitFor(tr("Miről szóljon?")); look("settings-notify"); back()
        go("Megosztás", "Kód betöltése"); look("settings-share")
        rule.onNode(hasSetTextAction()).performTextInput("x"); tap(tr("Betöltés")); waitFor(tr("Ez nem BetterMoodle-kód. A kódok így kezdődnek: BM1-")); back()
        go("Nyelv (Language)", "Automatikus"); look("settings-language")
        // It changes at once, and stays.
        tap("Magyar"); waitFor("Nyelv (Language)"); waitFor("Automatikus")
        assertEquals("hu", AppState(app.context, TestVault).settings.language)
        tap(if (language == "en") "English" else "Deutsch"); rule.waitForIdle(); back(); back()
        go("Kijelentkezés", "Kijelentkezel?"); look("signout")
        rule.onAllNodes(hasText(tr("Kijelentkezés")) and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor(tr("Jelszó megjegyzése")); look("signin")
        File("build/screens/texts-$language.txt").writeText(seen.joinToString("\n"))
    }

    private fun back() = rule.onNode(hasContentDescription("Vissza")).performClick()
    private fun find(text: String) = rule.onAllNodesWithText(text).onFirst().performScrollTo()

    /** A download that may only use wifi says that it waits, and goes on when the user lets it. */
    @Test fun downloadsThatWait() {
        val context = RuntimeEnvironment.getApplication()
        val scope = CoroutineScope(Dispatchers.Unconfined)
        val downloads = Downloads(context, context.getSharedPreferences("downloads", Context.MODE_PRIVATE), scope)
        val manager = shadowOf(context.getSystemService(DownloadManager::class.java))
        fun item() = downloads.items.getValue("a")
        fun wait(what: () -> Boolean) { val end = System.currentTimeMillis() + 12_000; while (!what()) { check(System.currentTimeMillis() < end) { downloads.items }; Thread.sleep(50) } }
        downloads.wifiOnly = true
        downloads.start("a", "https://iskola.hu/a.pdf", "a.pdf", "application/pdf")
        val first = item().id
        assertFalse(item().waiting)
        assertFalse(shadowOf(manager.getRequest(first)).allowedOverMetered)
        shadowOf(manager.getRequest(first)).setStatus(DownloadManager.STATUS_PENDING)
        wait { item().waiting }
        downloads.wifiOnly = false
        assertEquals(1, manager.requestCount)
        assertTrue(item().id != first && !item().waiting)
        assertTrue(shadowOf(manager.getRequest(item().id)).allowedOverMetered)
        scope.cancel()
    }

    /** Two icons in the launcher, after a change that was cut short, become one again. */
    @Test fun iconsAfterACutShortChange() {
        open()
        val packages = app.context.packageManager
        fun name(icon: AppIcon) = ComponentName(app.context, "io.github.csps0.bettermoodle.${icon.alias}")
        packages.setComponentEnabledSetting(name(AppIcon.Konyv), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        AppState(app.context, TestVault).repairIcon()
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(app.context.packageName)
        assertEquals(listOf("IconKonyv"), packages.queryIntentActivities(launcher, 0).map { it.activityInfo.name.substringAfterLast('.') })
    }

    /** Every page of the settings but the colour mixer (a text field in a dialog never comes to rest in Robolectric), and that what they change is there after a restart. */
    @Test fun settingsPages() {
        fun kept() = AppState(app.context, TestVault).settings
        open()
        waitFor("Matematika 11.B")
        tap("Profil"); waitFor("Beállítások"); tap("Beállítások")
        waitFor("Alkalmazásikon"); picture("settings")

        tap("Téma"); waitFor("Kiemelőszín"); picture("settings-theme")
        find("Iskolai tábla").performClick(); rule.waitForIdle(); picture("settings-theme-tabla")
        assertEquals("tabla", kept().theme)
        find("Ahogy a telefon van beállítva").performClick()
        find("Papír").performClick(); find("Szilva").performClick(); rule.waitForIdle()
        assertEquals(listOf("papir", "szilva"), kept().let { listOf(it.light, it.dark) })
        rule.onNode(hasContentDescription("Kiemelőszín: #e11d48")).performScrollTo().performClick(); rule.waitForIdle()
        assertEquals(0xE11D48, kept().accent)
        picture("settings-theme-accent")
        // Any other colour, by its number.
        find("Saját szín keverése").performClick(); waitFor("Színkód"); rule.onNode(hasSetTextAction()).performTextReplacement("#0F766E"); dialog("settings-theme-colour")
        tap("Kész"); rule.waitForIdle(); assertEquals(0x0F766E, kept().accent); find("Saját szín: #0f766e").assertExists()
        find("Új téma").performClick(); waitFor("A téma neve"); picture("settings-theme-new")
        rule.onNode(hasSetTextAction()).performTextInput("Tengerpart")
        find("Mentés és használat").performClick(); rule.waitForIdle()
        assertEquals("Tengerpart", kept().themes.single().name)
        assertEquals(kept().themes.single().id, kept().theme)
        rule.mainClock.advanceTimeBy(8000) // until the message is gone
        find("Szerkesztés").performClick(); waitFor("Törlés"); picture("settings-theme-edit")
        // Saved again on the same screen, it can still be deleted.
        rule.onNode(hasSetTextAction()).performTextInput(" 2"); find("Mentés és használat").performClick(); rule.waitForIdle()
        assertTrue("2" in kept().themes.single().name)
        rule.mainClock.advanceTimeBy(8000)
        find("Törlés").performClick(); waitFor("Törlöd a témát?"); rule.onAllNodesWithText("Törlés")[1].performClick(); rule.waitForIdle()
        assertEquals("midnight", kept().theme)
        assertTrue(kept().themes.isEmpty())
        back()

        tap("Borítók"); waitFor("Rajzstílus"); picture("settings-covers")
        find("Állatok").performClick(); rule.waitForIdle(); picture("settings-covers-animals")
        find("Krétarajz").performClick(); find("Őszi").performClick(); rule.waitForIdle()
        assertEquals(listOf("allatok", "kreta", "oszi"), kept().let { listOf(it.pictures, it.cover, it.inks) })
        picture("settings-covers-below"); back()

        tap("Kurzusok"); waitFor("Matematika 11.B"); picture("settings-courses"); tap("Matematika 11.B")
        waitFor("Rajz"); find("Ének-zene").performClick(); rule.waitForIdle(); picture("settings-course")
        assertEquals("zene", kept().courses.values.single().art)
        find("Vissza az eredetire").performClick(); rule.waitForIdle()
        assertTrue(kept().courses.isEmpty())
        back(); back()

        tap("Kezdőlap és menü"); waitFor("Ezzel nyílik meg"); picture("settings-home")
        tap("Feladatok"); find("Feliratok az alsó menüben").performClick(); rule.waitForIdle()
        assertEquals("tasks" to false, kept().let { it.start to it.tabNames })
        back()

        tap("Alkalmazásikon"); waitFor("Piros tankönyv"); picture("settings-icon")
        find("Piros tankönyv").performClick(); rule.waitForIdle()
        assertEquals(AppIcon.Konyv, AppState(app.context, TestVault).icon)
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(app.context.packageName)
        assertEquals(listOf("IconKonyv"), app.context.packageManager.queryIntentActivities(launcher, 0).map { it.activityInfo.name.substringAfterLast('.') })
        back()

        tap("Megosztás"); waitFor("Kód betöltése"); picture("settings-share")
        rule.onNode(hasSetTextAction()).performTextInput("nem kód"); tap("Betöltés"); waitFor("Ez nem BetterMoodle-kód")
        // As long as a code may be: the field must not grow with it.
        rule.onNode(hasSetTextAction()).performTextReplacement("BM1-" + "A".repeat(200_000)); rule.waitForIdle()
        back(); back()
        // The books of the home screen in the new way of drawing.
        rule.onNode(hasContentDescription("Kezdőlap")).performClick(); waitFor("Matematika 11.B"); picture("home-kreta")
    }

    /** The books in every way of drawing, and the app in every theme. */
    @Test fun everyStyle() {
        open()
        waitFor("Matematika 11.B")
        val before = app.settings
        for (style in coverStyles) { rule.runOnIdle { app.change(before.copy(cover = style.id)) }; picture("style-${style.id}") }
        for (theme in builtInThemes) { rule.runOnIdle { app.change(before.choose(theme.id)) }; picture("theme-${theme.id}") }
    }

    private fun tourIn(theme: String, look: Look = Look.Tankonyv) {
        val name = theme + if (look == Look.Eredeti) "-original" else ""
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

    /** The activities of a section inside a section stand under its name, before what comes after it, and the search finds them. */
    @Test fun sectionInsideASection() {
        moodle.answers["core_course_get_contents"] = {
            fun module(id: Int, name: String, type: String, instance: Int, more: String = "") = "{\"id\":$id,\"name\":\"$name\",\"modname\":\"$type\",\"instance\":$instance,\"uservisible\":true,\"visible\":1$more}"
            val rest = (61..72).joinToString(",") { module(it, "Olvasmány ${it - 60}", "page", it) }
            "[{\"id\":1,\"name\":\"1. hét\",\"summary\":\"\",\"component\":null,\"itemid\":null,\"modules\":[${module(51, "Bevezető", "page", 1)},${module(52, "Gyakorlás otthonra", "subsection", 9)},${module(53, "Összefoglaló", "page", 2)}]}," +
                "{\"id\":2,\"name\":\"2. hét\",\"summary\":\"\",\"modules\":[$rest]}," +
                "{\"id\":3,\"name\":\"Gyakorlás otthonra\",\"summary\":\"<p>Aki szeretne többet.</p>\",\"component\":\"mod_subsection\",\"itemid\":9,\"modules\":[${module(54, "Nehezebb feladat", "assign", 3)},${module(55, "Megoldások", "page", 4)}]}]"
        }
        val look = Look.entries.first { it != Look.Tankonyv }
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Nehezebb feladat"); picture("course-inner")
        rule.runOnIdle { app.chooseLook(look) }; rule.waitForIdle(); picture("course-inner-$look"); rule.runOnIdle { app.chooseLook(Look.Tankonyv) }
        fun top(text: String) = rule.onAllNodesWithText(text).fetchSemanticsNodes().single().boundsInRoot.top
        val order = listOf("1. hét", "Bevezető", "Gyakorlás otthonra", "Aki szeretne többet.", "Nehezebb feladat", "Megoldások", "Összefoglaló", "2. hét")
        assertEquals(order, order.sortedBy(::top))
        rule.onNode(hasSetTextAction()).performTextInput("otthonra"); waitFor("Nincs találat.")
        rule.onNode(hasSetTextAction()).performTextReplacement("megoldás"); waitFor("Megoldások"); tap("Megoldások"); rule.waitForIdle()
        assertTrue(rule.onAllNodesWithText("Nehezebb feladat").fetchSemanticsNodes().isEmpty())
    }

    /** What the teacher left out of the course's page is not in the list and not found there, but a link to it still works. */
    @Test fun whatIsNotOnTheCoursesPage() {
        moodle.answers["core_course_get_contents"] = {
            fun module(id: Int, name: String, more: String = "") = """{"id":$id,"name":"$name","modname":"page","instance":$id,"description":"<p>Erről szól: $name.</p>","uservisible":true,"visible":1$more}"""
            fun hidden(id: Int, name: String) = module(id, name, ""","visibleoncoursepage":0""")
            """[{"id":1,"name":"Csak linkkel","summary":"","modules":[${hidden(51, "Javítókulcs")}]},{"id":2,"name":"1. hét","summary":"","modules":[${hidden(52, "Pótlás")},${(1..13).joinToString(",") { module(60 + it, "Olvasmány $it") }}]}]"""
        }
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Olvasmány 1")
        for (text in listOf("Csak linkkel", "Javítókulcs", "Pótlás")) assertFalse(text, shows(text))
        rule.onNode(hasSetTextAction()).performTextInput("Pótlás"); waitFor("Nincs találat.")
        rule.runOnIdle { app.going = Notices.Target("module/24/52", 0) }
        waitFor("Erről szól: Pótlás.")
    }

    /** A section that is locked says what opens it, also inside another one. */
    @Test fun lockedSections() {
        moodle.answers["core_course_get_contents"] = {
            """[{"id":1,"name":"1. hét","summary":"","modules":[{"id":51,"name":"Bevezető","modname":"page","instance":1,"uservisible":true,"visible":1},
                {"id":52,"name":"Gyakorlás otthonra","modname":"subsection","instance":9,"uservisible":false,"availabilityinfo":"Elérhető <strong>január 7-től</strong>","visible":1}]},
                {"id":2,"name":"2. hét","summary":"<p>A rétegekről lesz szó.</p>","uservisible":false,"availabilityinfo":"Elérhető <strong>január 12-től</strong>","modules":[]},
                {"id":3,"name":"3. hét","summary":"","uservisible":false,"availabilityinfo":"Elérhető <strong>január 19-től</strong>","modules":[]},
                {"id":4,"name":"Gyakorlás otthonra","summary":"<p>Aki szeretne többet.</p>","component":"mod_subsection","itemid":9,"uservisible":false,"availabilityinfo":"Elérhető <strong>január 7-től</strong>","modules":[]}]"""
        }
        open()
        tap("Kurzusok"); waitFor("Hálózati"); tap("Hálózati ismeretek gyakorlat"); waitFor("Bevezető"); picture("course-locked")
        fun top(text: String) = rule.onAllNodesWithText(text).fetchSemanticsNodes().single().boundsInRoot.top
        val order = listOf("1. hét", "Bevezető", "Gyakorlás otthonra", "Elérhető január 7-től", "Aki szeretne többet.", "2. hét", "Elérhető január 12-től", "A rétegekről lesz szó.", "3. hét", "Elérhető január 19-től")
        assertEquals(order, order.sortedBy(::top))
        rule.runOnIdle { app.chooseLook(Look.Eredeti) }; rule.waitForIdle(); picture("course-locked-Eredeti")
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
        val activity = Robolectric.buildActivity(AppActivity::class.java, extra).create().get()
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
        until { sent != null }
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
        putIn("regi.pkt")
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

    /** Gives the assignment that the tests hand in another setting. */
    private fun setAssignment(more: String) {
        val all = moodle.answers.getValue("mod_assign_get_assignments")(emptyMap())
        moodle.answers["mod_assign_get_assignments"] = { all.replace("\"submissiondrafts\":0", more) }
    }

    private fun giveMoreTime(until: Long) {
        val states = moodle.answers.getValue("mod_assign_get_submission_status")
        moodle.answers["mod_assign_get_submission_status"] = { states(it).replace("\"canedit\":true", "\"canedit\":true,\"extensionduedate\":$until") }
    }

    /** Whoever got more time can hand in after the day that is the last one for the others. */
    @Test fun moreTimeMovesTheLastDayToo() {
        val (last, longer) = listOf(3L, 6L).map { LocalDate.now().plusDays(it).atTime(18, 0).atZone(ZoneId.systemDefault()).toEpochSecond() }
        setAssignment("\"cutoffdate\":$last")
        giveMoreTime(longer)
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("(hosszabbítva)")
        assertTrue(shows("Eddig fogadják el: ${Format.dateTime(longer)}"))
    }

    /** The later day counts, as on the website: the teacher can put it off for everybody after one of them got more time. */
    @Test fun moreTimeThatIsShorterThanTheDeadline() {
        giveMoreTime(Format.now() - 3600)
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        assertTrue(shows("Határidő: ")); assertTrue(shows("Még ")); assertFalse(shows("(hosszabbítva)"))
    }

    /** The new day of whoever got more time is an answer of its own, and Moodle does not take it back when the work is handed in. */
    @Test fun whatIsHandedInLeavesTheHomePage() {
        fun event(type: String, days: Int, more: String = ""","action":{"name":"Beadás","itemcount":1,"actionable":true}""") = """{"id":${20 + days},"name":"x","activityname":"Packet Tracer labor, VLAN-ok és trunk portok beállítása",
            "modulename":"assign","eventtype":"$type","timesort":${Format.now() + days * 86400},"course":{"id":24,"fullname":"Hálózati ismeretek gyakorlat"},"url":"${moodle.site}/mod/assign/view.php?id=102"$more}"""
        fun list(vararg events: String) { moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[${events.joinToString(",")}]}""" } }
        list(event("due", -3))
        moodle.moreTime(29 to event("extension", 9))
        moodle.answers["mod_assign_save_submission"] = { list(); moodle.moreTime(29 to event("extension", 9, more = "")); "[]" }
        putIn("regi.pkt")
        open()
        waitFor("Később")
        removeAndHandIn()
        waitFor("Beadod a megoldást?")
        rule.onAllNodes(hasText("Beadás") and hasClickAction()).onLast().performClick()
        waitFor("Beadva.")
        back()
        waitFor("Szia"); until { !shows("Packet Tracer labor") }
    }

    /** With a time limit the clock starts on the website, and the app knows nothing of it. */
    @Test fun whatTheAppCannotHandInIsLeftToTheWebsite() {
        setAssignment("\"timelimit\":3600")
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Ezt a feladatot csak a weboldalon tudod beadni."))
        picture("assign-website")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Megnyitás a weboldalon"))
        assertFalse(shows("Fénykép"))
        described("Eltávolítás: labor_v1.pkt").assertDoesNotExist()
    }

    private fun askStatement(text: String, drafts: Int = 0) {
        putIn("regi.pkt")
        setAssignment("\"submissiondrafts\":$drafts,\"requiresubmissionstatement\":1,\"submissionstatement\":\"$text\"")
    }

    /** Whoever hands in agrees to it. */
    @Test fun theStatementIsReadBeforeHandingIn() {
        askStatement("<p>Kijelentem, hogy ez a saját munkám, és megjelöltem minden forrást, amit felhasználtam.</p>")
        open()
        removeAndHandIn()
        waitFor("Beadod a megoldást?"); waitFor("A beadással ezt a nyilatkozatot is elfogadod:"); waitFor("Kijelentem, hogy ez a saját munkám")
        dialog("assign-statement")
    }

    /** However long it is, it can be read to its end, and what the button does stands above it. */
    @Test fun aLongStatementHidesNothing() {
        val end = "Tudom, hogy a másolt munka nem fogadható el."
        askStatement("<p>Elolvastam az iskola szabályait a beadott munkákról.</p>".repeat(40) + "<p>$end</p>")
        open()
        removeAndHandIn()
        waitFor("Beadod a megoldást?"); dialog("assign-statement-long")
        rule.onNodeWithText("A mentés egyben be is adja a munkát értékelésre.").assertIsDisplayed()
        val shown = rule.onNode(hasText(end, substring = true))
        val top = shown.getUnclippedBoundsInRoot().top
        rule.onNode(hasScrollAction() and hasAnyDescendant(hasText(end, substring = true))).performTouchInput { repeat(6) { swipeUp() } }
        assertTrue(shown.getUnclippedBoundsInRoot().top < top)
        rule.onAllNodes(hasText("Beadás") and hasClickAction()).onLast().assertIsDisplayed()
        dialog("assign-statement-end")
    }

    /** A draft is not handed in yet: the website asks for it when it is. */
    @Test fun noStatementForADraft() {
        askStatement("<p>Ez a saját munkám.</p>", drafts = 1)
        open()
        removeAndHandIn("Mentés piszkozatként")
        waitFor("Mented a piszkozatot?")
        assertFalse(shows("Ez a saját munkám."))
    }

    /** The answer has these files in it too, before labor_v1.pkt. */
    private fun putIn(vararg names: String) {
        val files = names.joinToString("") { "{\"filename\":\"$it\",\"fileurl\":\"${moodle.site}/webservice/pluginfile.php/6/$it\",\"filesize\":10,\"timemodified\":1}," }
        val state = one.replace("\"files\":[", "\"files\":[$files")
        moodle.answers["mod_assign_get_submission_status"] = { state }
    }
    private val one by lazy { moodle.answers.getValue("mod_assign_get_submission_status")(emptyMap()) }

    /** Goes to the question before the end. One of two files is taken out, so there is something to save without a file picker. */
    private fun removeAndHandIn(button: String = "Beadás") {
        moodle.upload = """[{"itemid":77}]"""
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("regi.pkt"))
        described("Eltávolítás: regi.pkt").performClick()
        rule.onNode(hasScrollAction()).performScrollToNode(hasText(button))
        rule.onNode(hasText(button) and hasClickAction()).performClick()
    }

    /** Work added on the website in the meantime must not be replaced by the older list of files. */
    @Test fun handingInStopsWhenTheSubmissionChanged() {
        moodle.upload = """[{"itemid":77}]"""
        moodle.answers["mod_assign_save_submission"] = { "[]" }
        putIn("regi.pkt")
        fun saves() = moodle.calls.filter { it.function == "mod_assign_save_submission" }
        open()
        waitFor("Packet Tracer labor"); tap("Packet Tracer labor, VLAN-ok és trunk portok beállítása")
        waitFor("labor_v1.pkt")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("regi.pkt"))
        rule.onNode(hasContentDescription("Eltávolítás: regi.pkt")).performClick()
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Beadás"))
        rule.onNode(hasText("Beadás") and hasClickAction()).performClick()
        waitFor("Beadod a megoldást?")
        putIn("regi.pkt", "final.pkt")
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
        until { File(app.context.filesDir, "answers").listFiles().orEmpty().count { it.name.endsWith(".json") } >= 2 }
        moodle.close()
        val offline = AppState(app.context, TestVault)
        app = offline
        rule.activity.runOnUiThread { rule.activity.setContentView(ComposeView(rule.activity).apply { setContent { BetterMoodleUi(offline) } }) }
        waitFor("Matematika 11.B")
    }

    private fun page(view: View = rule.activity.window.decorView): WebView? =
        view as? WebView ?: (view as? ViewGroup)?.let { group -> (0 until group.childCount).firstNotNullOfOrNull { page(group.getChildAt(it)) } }

    /** Moodle gives fifty topics at a time. */
    @Test fun olderTopicsOfAForum() {
        fun topics(ids: Iterable<Int>) = ids.joinToString(",", "{\"discussions\":[", "],\"warnings\":[]}") { """{"id":${900 + it},"discussion":$it,"name":"Bejegyzés $it","userfullname":"Tanár Éva","message":"","timemodified":${Format.now() - it * 86400},"numreplies":0,"numunread":0}""" }
        var online = false
        // The last one of the first page got a new topic before it meanwhile, so it comes again.
        moodle.answers["mod_forum_get_forum_discussions"] = { if (it["page"] == "0") topics(1..50) else if (online) topics(50..52) else throw IOException("lost") }
        moodle.answers["mod_forum_get_discussion_posts"] = { """{"posts":[{"id":1,"parentid":null,"subject":"Bejegyzés 52","message":"<p>A legrégebbi.</p>","author":{"id":7,"fullname":"Tanár Éva"},"timecreated":900,"timemodified":900}]}""" }
        open()
        waitFor("Matematika 11.B")
        rule.runOnIdle { app.going = Notices.Target("module/24/31", 0) }
        waitFor("Bejegyzés 1")
        fun toEnd(text: String) = rule.onNode(hasScrollAction()).performScrollToNode(hasText(text))
        toEnd("Régebbiek"); picture("forum-older"); tap("Régebbiek"); waitFor("Nincs kapcsolat.")
        online = true
        toEnd("Régebbiek"); tap("Régebbiek")
        until { rule.onAllNodesWithText("Régebbiek").fetchSemanticsNodes().isEmpty() }
        toEnd("Bejegyzés 52")
        assertEquals(1, rule.onAllNodesWithText("Bejegyzés 50").fetchSemanticsNodes().size)
        assertEquals(listOf("0", "1", "1"), moodle.calls.filter { it.function == "mod_forum_get_forum_discussions" }.map { it.params["page"] })
        // They are still there when the user comes back from one of them.
        tap("Bejegyzés 52"); waitFor("A legrégebbi."); back()
        waitFor("Bejegyzés 52")
    }

    /** A teacher can answer one student alone. */
    @Test fun whoSeesAPost() {
        moodle.answers["mod_forum_get_discussion_posts"] = {
            """{"posts":[{"id":1,"parentid":null,"subject":"Kérdések","message":"<p>Kinek mi nem világos?</p>","author":{"id":7,"fullname":"Tanár Éva"},"timecreated":null,"timemodified":900},
            {"id":2,"parentid":1,"subject":"Re: Kérdések","message":"<p>Neked elég a második feladat.</p>","author":{"id":7,"fullname":"Tanár Éva"},"timecreated":${Format.now() - 7200},"timemodified":900,"isprivatereply":true}]}"""
        }
        open()
        waitFor("Matematika 11.B")
        rule.runOnIdle { app.going = Notices.Target("discussion/90", 0) }
        waitFor("Neked elég a második feladat."); picture("forum-private")
        assertEquals(1, rule.onAllNodesWithText("Privát válasz: a többiek nem látják.").fetchSemanticsNodes().size)
        assertTrue(shows("2 órája"))
        assertFalse("nobody knows when", shows("1970"))
    }

    /** What was sent to the teacher's topic, each as the text of a new post. */
    private val sent = CopyOnWriteArrayList<String>()
    /** What Moodle makes of the text of a post. */
    private var stored: (String) -> String = { it }
    private fun sends() = moodle.calls.count { it.function == "mod_forum_add_discussion_post" }

    private fun openTopic(show: (@Composable () -> Unit) -> Unit = rule::setContent) {
        val now = System.currentTimeMillis() / 1000
        moodle.answers["mod_forum_get_discussion_posts"] = {
            val own = sent.mapIndexed { i, message -> """,{"id":${101 + i},"parentid":91,"subject":"Re: Elmarad a pénteki óra","message":${JSONObject.quote(stored(message))},"author":{"id":5,"fullname":"Minta Anna"},"timecreated":${now + i},"timemodified":${now + i}}""" }
            """{"posts":[{"id":91,"parentid":null,"subject":"Elmarad a pénteki óra","replysubject":"Re: Elmarad a pénteki óra","message":"<p>Hétfőn pótoljuk. Ki tud jönni?</p>","author":{"id":7,"fullname":"Tanár Éva"},
            "timecreated":${now - 7200},"timemodified":${now - 7200},"capabilities":{"reply":true}}${own.joinToString("")}]}"""
        }
        moodle.answers["mod_forum_add_discussion_post"] = { sent += it.getValue("message"); """{"postid":101,"warnings":[]}""" }
        open(show = show)
        waitFor("Matematika 11.B")
        rule.runOnIdle { app.going = Notices.Target("discussion/90", 0) }
        waitFor("Ki tud jönni?")
    }
    private fun answer(text: String) {
        tap("Válasz"); waitFor("A válaszodat a fórum minden tagja láthatja.")
        rule.onNode(hasSetTextAction()).performTextInput(text)
        tap("Válasz küldése")
    }

    @Test fun answeringInAForum() {
        openTopic()
        answer("Én ott leszek.")
        waitFor(hasText("Én ott leszek.") and !hasSetTextAction())
        assertEquals("<p>Én ott leszek.</p>", sent.single())
        assertFalse(shows("Válasz küldése"))
        // The same words once more are meant so.
        answer("Én ott leszek.")
        until { sent.size == 2 }
    }

    /** It got there, but the word about it was lost on the way back: that is no reason to send it once more. */
    @Test fun anAnswerThatGotThereIsNotSentAgain() {
        openTopic()
        moodle.answers["mod_forum_add_discussion_post"] = { sent += it.getValue("message"); throw IOException("lost") }
        answer("Én ott leszek.")
        waitFor(hasText("Én ott leszek.") and !hasSetTextAction())
        assertEquals(1, sends())
        assertFalse(shows("Válasz küldése"))
        tap("Válasz"); waitFor("A válaszodat a fórum minden tagja láthatja.")
        rule.onNode(hasSetTextAction() and hasText("Én ott leszek.")).assertDoesNotExist()
    }

    /** The connection does not come back, so nobody can tell. The next try looks for it first, also when Android has closed the app in between. */
    @Test fun anUncertainAnswerIsLookedForBeforeItIsSentAgain() {
        val screen = StateRestorationTester(rule)
        openTopic(screen::setContent)
        val posts = moodle.answers.getValue("mod_forum_get_discussion_posts")
        moodle.answers["mod_forum_add_discussion_post"] = {
            sent += it.getValue("message")
            moodle.answers["mod_forum_get_discussion_posts"] = { throw IOException("still lost") }
            throw IOException("lost")
        }
        answer("Én ott leszek.")
        waitFor("nem biztos, hogy a válaszod megérkezett")
        // It stays, beside what the user wrote: a message at the bottom of the screen would be under the keyboard, and gone soon.
        rule.mainClock.advanceTimeBy(12_000); rule.waitForIdle()
        assertTrue(shows("nem biztos, hogy a válaszod megérkezett")); dialog("forum-unsure")
        moodle.answers["mod_forum_get_discussion_posts"] = posts
        screen.emulateSavedInstanceStateRestore()
        waitFor("Ki tud jönni?"); tap("Válasz"); waitFor(hasText("Én ott leszek.") and hasSetTextAction())
        tap("Válasz küldése")
        waitFor(hasText("Én ott leszek.") and !hasSetTextAction())
        assertEquals(1, sends())
        assertFalse(shows("Válasz küldése"))
    }

    /** It had arrived, and the user has changed a word since. Whether both are to stand there is their decision. */
    @Test fun aChangedAnswerIsNotAddedToTheOneThatGotThere() {
        openTopic()
        val posts = moodle.answers.getValue("mod_forum_get_discussion_posts")
        val send = moodle.answers.getValue("mod_forum_add_discussion_post")
        moodle.answers["mod_forum_add_discussion_post"] = {
            moodle.answers["mod_forum_get_discussion_posts"] = { throw IOException("still lost") }
            send(it)
            throw IOException("lost")
        }
        answer("Én ott leszek.")
        waitFor("nem biztos, hogy a válaszod megérkezett")
        moodle.answers["mod_forum_get_discussion_posts"] = posts
        moodle.answers["mod_forum_add_discussion_post"] = send
        rule.onNode(hasSetTextAction()).performTextReplacement("Én is ott leszek.")
        tap("Válasz küldése")
        waitFor("már az előző küldéskor megérkezett"); dialog("forum-arrived")
        assertEquals(1, sends())
        waitFor(hasText("Én ott leszek.") and !hasSetTextAction())
        rule.onNode(hasSetTextAction() and hasText("Én is ott leszek.")).assertExists()
        tap("Válasz küldése")
        waitFor(hasText("Én is ott leszek.") and !hasSetTextAction())
        assertEquals(2, sends())
        assertFalse(shows("Válasz küldése"))
    }

    /** Moodle can put something of its own into the text, such as what a plugin against copying found. */
    @Test fun anAnswerIsKnownWhateverMoodleMakesOfIt() {
        stored = { "$it<p>Hasonlóság: 3%</p>" }
        openTopic()
        moodle.answers["mod_forum_add_discussion_post"] = { sent += it.getValue("message"); throw IOException("lost") }
        answer("Én ott leszek.")
        waitFor("Hasonlóság: 3%")
        assertEquals(1, sends())
        rule.waitForIdle(); assertFalse(shows("Válasz küldése"))
    }

    /** The same words can stand there already, from an earlier answer. */
    @Test fun anEarlierAnswerIsNotTakenForTheLostOne() {
        openTopic()
        answer("Igen.")
        waitFor(hasText("Igen.") and !hasSetTextAction())
        moodle.answers["mod_forum_add_discussion_post"] = { throw IOException("lost") }
        answer("Igen.")
        waitFor("Nem sikerült elérni a Moodle-oldalt")
        assertTrue("it can be sent again", shows("Válasz küldése"))
    }

    /** Nothing got there, so it can be sent again at once. */
    @Test fun anAnswerThatWasLostCanBeSentAgain() {
        openTopic()
        val send = moodle.answers.getValue("mod_forum_add_discussion_post")
        moodle.answers["mod_forum_add_discussion_post"] = { throw IOException("lost") }
        answer("Én ott leszek.")
        waitFor("Nem sikerült elérni a Moodle-oldalt"); assertFalse(shows("nem biztos"))
        assertEquals(1, sends())
        moodle.answers["mod_forum_add_discussion_post"] = send
        tap("Válasz küldése")
        waitFor(hasText("Én ott leszek.") and !hasSetTextAction())
        assertEquals(1, sent.size)
    }

    /** Without a connection from the beginning nothing is sent, and that is certain. Moodle's own "no" is too. */
    @Test fun anAnswerThatIsNotSentAtAll() {
        openTopic()
        val posts = moodle.answers.getValue("mod_forum_get_discussion_posts")
        moodle.answers["mod_forum_get_discussion_posts"] = { throw IOException("no connection") }
        answer("Én ott leszek.")
        waitFor("Nem sikerült elérni a Moodle-oldalt"); assertFalse(shows("nem biztos"))
        assertEquals(0, sends())
        moodle.answers["mod_forum_get_discussion_posts"] = posts
        moodle.answers["mod_forum_add_discussion_post"] = { """{"exception":"moodle_exception","errorcode":"cannotreply","message":"Ide nem írhatsz."}""" }
        tap("Válasz küldése")
        waitFor("Ide nem írhatsz."); assertFalse(shows("Nem sikerült elérni a Moodle-oldalt"))
        assertEquals(1, sends())
    }

    /** What Moodle answers as long as the user has something to do on its website. */
    private fun refuse(code: String) {
        fun error(code: String, message: String) = """{"exception":"moodle_exception","errorcode":"$code","message":"$message"}"""
        for (function in moodle.answers.keys - MoodleApi.SITE_INFO) moodle.answers[function] = {
            when (function) {
                "core_enrol_get_users_courses" -> "[]"
                "mod_assign_get_assignments" -> """{"courses":[],"warnings":[]}"""
                "core_course_get_contents" -> error("errorcoursecontextnotvalid", "You cannot execute functions in the course context")
                else -> error(code, "error/$code")
            }
        }
    }

    /** On the first day Moodle may want a new password before anything else. */
    @Test fun moodleWantsSomethingFirst() {
        val usual = moodle.answers.toMap()
        refuse("forcepasswordchangenotice")
        open("light") // a dark page asks for more of the browser than the test has
        waitFor("Előbb új jelszót kell megadnod a Moodle weboldalán.")
        assertTrue(shows("Egy lépés még hátravan") && !shows("error/"))
        picture("first-day")
        tap("Kurzusok"); waitFor("Előbb új jelszót kell megadnod")
        tap("Feladatok"); waitFor("Előbb új jelszót kell megadnod")
        tap("Megnyitás a weboldalon")
        until { page()?.let { shadowOf(it).lastLoadedUrl } == "${moodle.site}/my/" }
        // It is done there: on the way back the app asks again by itself.
        moodle.answers += usual
        back(); waitFor("Matematika 11.B")
        tap("Kurzusok"); waitFor("Matematika 11.B")
    }

    /** A new policy in the middle of the year: what the app knows stays on the screen, with what to do above it. */
    @Test fun moodleWantsSomethingLater() {
        told(minutesAgo = 3 * 24 * 60)
        refuse("sitepolicynotagreed")
        open("light")
        waitFor("Matematika 11.B"); waitFor("Előbb el kell fogadnod a szabályzatot a Moodle weboldalán.")
        picture("policy")
        tap("Feladatok"); waitFor("Előbb el kell fogadnod a szabályzatot"); waitFor("Matematika 11.B")
        tap("Kurzusok"); waitFor("Előbb el kell fogadnod a szabályzatot"); waitFor("Matematika 11.B")
        picture("policy-courses")
        tap("Megnyitás a weboldalon")
        until { page()?.let { shadowOf(it).lastLoadedUrl } == "${moodle.site}/my/" }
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
        until { app.session?.token == "new" }
        assertEquals(1, logins())
        tap("Profil"); waitFor("Kijelentkezés")
        // The renewed token is what the next start uses.
        assertEquals("new", Session.load(prefs)?.token)
    }

    /** The user goes on to another screen while the app signs in again: that one uses the new sign-in, and does not make one more. */
    @Test fun leavingTheScreenKeepsTheRenewedSignIn() {
        SavedLogin(prefs, TestVault).save("anna", "jo")
        val answer = CountDownLatch(1)
        moodle.beforeLogin = { answer.await(10, TimeUnit.SECONDS) }
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár"); until { logins() == 1 }
        tap("Profil"); rule.waitForIdle()
        answer.countDown()
        until { app.session?.token == "new" }
        tap("Naptár"); waitFor(Format.plainDay(LocalDate.now()))
        assertEquals(1, logins())
    }

    /** At its start the app asks what the site allows. That answer can come while it signs in again, and must not undo it. */
    @Test fun answerAboutTheSiteDoesNotUndoTheRenewedSignIn() {
        SavedLogin(prefs, TestVault).save("anna", "jo")
        val site = moodle.answers.getValue(MoodleApi.SITE_INFO)
        val asked = CountDownLatch(1)
        val answer = CountDownLatch(1)
        moodle.answers[MoodleApi.SITE_INFO] = { if ("wstoken" in it) asked.await(10, TimeUnit.SECONDS); site(it) }
        moodle.beforeLogin = { asked.countDown(); answer.await(10, TimeUnit.SECONDS) }
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár"); until { logins() == 1 }
        repeat(10) { Thread.sleep(50); rule.waitForIdle() } // for the answer about the site to arrive
        answer.countDown()
        waitFor(Format.plainDay(LocalDate.now()))
        until { app.session?.token == "new" }
        assertEquals(1, logins())
        assertEquals("new", Session.load(prefs)?.token)
    }

    /** The same with a password that Moodle refuses: trying it again on the next screen could lock the account. */
    @Test fun leavingTheScreenDoesNotTryARefusedPasswordAgain() {
        SavedLogin(prefs, TestVault).save("anna", "regi")
        val answer = CountDownLatch(1)
        moodle.beforeLogin = { answer.await(10, TimeUnit.SECONDS) }
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár"); until { logins() == 1 }
        tap("Profil"); rule.waitForIdle()
        answer.countDown()
        waitFor("A bejelentkezésed lejárt")
        assertEquals(1, logins())
        assertNull(SavedLogin(prefs, TestVault).password())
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
        until { app.login.password() == "jo" && app.courseNames.isNotEmpty() }
        tap("Profil"); tap("Kijelentkezés")
        waitFor("Kijelentkezel?")
        rule.onAllNodes(hasText("Kijelentkezés") and hasClickAction()).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        waitFor("anna")
        assertNull(app.login.password())
        assertNull(app.session)
        assertEquals("the next one has other courses under the same numbers", emptyMap<Long, String>(), app.courseNames)
    }

    /** The user does not wait for a refusal and signs in with the right password: the late answer must not end that sign-in or take the password away. */
    @Test fun lateRefusalLeavesTheNewSignInAlone() = lateRefusal(moodle)
    @Test fun lateRefusalLeavesAnotherAccountAlone() = FakeMoodle().fill().use { it.token = "other"; lateRefusal(it) }

    private fun lateRefusal(next: FakeMoodle) {
        SavedLogin(prefs, TestVault).save("anna", "regi")
        val answer = CountDownLatch(1)
        moodle.beforeLogin = { answer.await(10, TimeUnit.SECONDS) }
        open()
        waitFor("Matematika 11.B")
        moodle.token = "new"
        tap("Naptár"); until { logins() == 1 }
        moodle.beforeLogin = {}
        app.signOut()
        waitFor("Felhasználónév")
        app.scope.launch { app.signIn(next.site, "anna", "jo", true) }
        until { app.session?.token == next.token && app.login.password() == "jo" }
        answer.countDown()
        repeat(10) { Thread.sleep(50); rule.waitForIdle() } // for the refusal to arrive
        assertEquals(next.token, app.session?.token)
        assertEquals("jo", app.login.password())
        assertEquals(if (next === moodle) 2 else 1, logins())
        waitFor("Matematika 11.B")
    }

    /** Another Moodle has other courses under the same numbers. What the user chose for the first one's comes back with it. */
    @Test fun namesAndCoversStayWithTheirMoodle() {
        open()
        waitFor("Matematika 11.B")
        val own = mapOf(48L to CourseCovers(art = "matek", ink = 3, name = "Matek"))
        app.change(app.settings.copy(courses = own, names = mapOf("Tanár Éva" to "Éva néni")))
        waitFor("Matek")
        fun signIn(site: String) {
            app.scope.launch { app.signIn(site, "anna", "jo", true) }
            until { app.session?.site == site }
        }
        FakeMoodle().fill().use { other ->
            app.signOut()
            signIn(other.site)
            assertEquals(emptyMap<Long, CourseCovers>(), app.settings.courses)
            waitFor("Matematika 11.B")
            app.change(app.settings.copy(courses = mapOf(48L to CourseCovers(name = "Fizika"))))
            app.signOut()
            signIn(moodle.site)
            assertEquals(own, app.settings.courses)
            assertEquals(own, AppState(app.context, TestVault).settings.courses) // and the next time the app opens
            assertEquals(mapOf("Tanár Éva" to "Éva néni"), app.settings.names) // people and words are not known by a number
            app.signOut()
            signIn(other.site)
            assertEquals("Fizika", app.settings.courses[48]?.name)
            // Signing out and in on the same site changes nothing.
            app.signOut()
            signIn(other.site)
            assertEquals("Fizika", app.settings.courses[48]?.name)
        }
    }

    /** Who cannot sign in needs it the most, so it is there as well. Nothing in it tells who reports. */
    @Test fun reportingAProblem() {
        fun sent() = shadowOf(rule.activity).nextStartedActivity
        open("light")
        waitFor("Matematika 11.B"); tap("Profil"); waitFor("Kijelentkezés"); tap("Hibabejelentés"); waitFor("A GitHubon bárki láthatja"); dialog("report")
        tap("Bejelentés a GitHubon"); rule.waitForIdle()
        val page = sent().data!!
        assertEquals("https://github.com/CsPS0/BetterMoodle/issues/new", page.toString().substringBefore('?'))
        val report = page.getQueryParameter("body")!!
        for (part in listOf("Mi történt?", "BetterMoodle ${BuildConfig.VERSION_NAME} (Android)", "Nyelv: hu-HU", "Kinézet: Világos")) assertTrue(report, part in report)
        for (own in listOf(moodle.site.removePrefix("https://"), app.session!!.fullName, "Matematika")) assertFalse(report, own in report)

        tap("Hibabejelentés"); waitFor("Küldés üzenetben"); tap("Küldés üzenetben"); rule.waitForIdle()
        @Suppress("DEPRECATION") val message = sent().getParcelableExtra<android.content.Intent>(android.content.Intent.EXTRA_INTENT)!!
        assertEquals(report, message.getStringExtra(android.content.Intent.EXTRA_TEXT))
        tap("Kijelentkezés"); waitFor("Kijelentkezel?"); rule.onAllNodesWithText("Kijelentkezés").onLast().performClick()
        waitFor("Jelszó megjegyzése"); rule.onNodeWithText("Hibabejelentés").performScrollTo().performClick(); waitFor("A GitHubon bárki láthatja"); dialog("report-signin")
    }

    @Test fun signInScreen() {
        open(signedIn = false)
        picture("signin")
        rule.onNode(hasText("Moodle-cím")).performTextInput("nem cím")
        tap("Tovább")
        waitFor("Ez nem jó cím")
    }
}
