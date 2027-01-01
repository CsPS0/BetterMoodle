package io.github.csps0.bettermoodle

import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.app.job.JobScheduler
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.Signature
import android.graphics.drawable.Icon
import io.github.csps0.bettermoodle.core.Aside
import io.github.csps0.bettermoodle.core.Change
import io.github.csps0.bettermoodle.core.CourseCovers
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.News
import io.github.csps0.bettermoodle.core.Notice
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Talk
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.Topic
import io.github.csps0.bettermoodle.core.Version
import io.github.csps0.bettermoodle.data.ApkInspect
import io.github.csps0.bettermoodle.data.ApkInstaller
import io.github.csps0.bettermoodle.data.Notices
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.UpdateReceiver
import io.github.csps0.bettermoodle.data.UpdateUi
import io.github.csps0.bettermoodle.data.Updater
import io.github.csps0.bettermoodle.data.Updates
import io.github.csps0.bettermoodle.data.Watch
import io.github.csps0.bettermoodle.core.ApkMeta
import io.github.csps0.bettermoodle.core.UpdateCheck
import io.github.csps0.bettermoodle.core.UpdateProblem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking
import java.io.File
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import io.github.csps0.bettermoodle.core.Notification as Bell

/** What is new since the last look, and what the phone shows of it. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "hu", application = Application::class)
class NewsTest {
    private val now = System.currentTimeMillis() / 1000
    private val hour = 3600L
    private val nothing = { _: Long -> false }

    private fun bell(id: Long, read: Boolean = false, type: String = "") = Bell(id, "Tárgy $id", "Szöveg", now, read, null, type)
    private fun event(id: Long, time: Long, name: String = "Feladat $id") = Event(id, name, "assign", 48, "Matematika 11.B", time, false, "https://x.hu/mod/assign/view.php?id=${100 + id}", 100 + id)
    /** As it is after the phone has closed the app in between. */
    private fun News.again() = News.from(JSONObject(json().toString()))

    // ---- What is new -------------------------------------------------------------------------

    @Test fun theFirstLookOnlyLearns() {
        val news = News("a")
        assertEquals(0, news.bell(listOf(bell(2), bell(1)), nothing, true).size)
        assertEquals(0, news.messages(listOf(Talk(1, "Éva", 1, false, 9, 3, "Szia", now)), 5, "https://x.hu").size)
        assertEquals(0, news.dates(listOf(event(1, now + 99 * hour)), false, now).size)
        assertEquals(emptyList<Long>(), news.changed(mapOf(1L to "4,00")))
    }

    @Test fun bellTellsEachOnceAndNotWhatIsReadOrDeleted() {
        val news = News("a").apply { bell(listOf(bell(1)), nothing, true) }.again()
        val list = listOf(bell(6, type = "assign_due_soon"), bell(5), bell(4, read = true), bell(3), bell(2), bell(1))
        assertEquals(listOf("5", "2"), news.bell(list, { it == 3L }, true).map { it.id })
        assertTrue(Topic.Bell to "4" in news.over && Topic.Bell to "3" in news.over)
        assertEquals(0, news.again().bell(list, nothing, true).size)
        // Without reminders of its own the app passes on Moodle's.
        val other = News("a").apply { bell(listOf(bell(1)), nothing, false) }
        assertEquals(listOf("6", "5", "3", "2"), other.bell(list, nothing, false).map { it.id })
        // What was seen in the app does not come any more, and an empty list does not begin from the start.
        val seen = News("a").apply { bell(listOf(bell(1)), nothing, true); sawBell(6); bell(emptyList(), nothing, true) }
        assertEquals(0, seen.again().bell(list, nothing, false).size)
    }

    @Test fun messagesFromOthersOnly() {
        val news = News("a").apply { messages(emptyList(), 5, "https://x.hu") }.again()
        fun talk(id: Long, last: Long, from: Long = 3, unread: Int = 1, muted: Boolean = false) = Talk(id, "Kiss Éva", unread, muted, last, from, "Szia!", now)
        val told = news.messages(listOf(talk(1, 10), talk(2, 11, from = 5), talk(3, 12, muted = true), talk(4, 13, unread = 0)), 5, "https://x.hu")
        assertEquals(listOf("https://x.hu/message/index.php?convid=1"), told.map { it.to })
        assertEquals("Kiss Éva" to "Szia!", told.single().let { it.title to it.text })
        assertEquals(0, news.again().messages(listOf(talk(1, 10)), 5, "https://x.hu").size)
        assertEquals(1, news.again().messages(listOf(talk(1, 20)), 5, "https://x.hu").size)
    }

    @Test fun gradesThatChanged() {
        val news = News("a").apply { sawGrades(mapOf(1L to "-", 2L to "4,00", 3L to "5,00", 4L to "3,00")) }.again()
        // The fifth course is new, and a dash is not a grade.
        assertEquals(listOf(1L, 2L), news.changed(mapOf(1L to "4,50", 2L to "4,20", 3L to "5,00", 4L to "-", 5L to "2,00")))
    }

    @Test fun newAndMovedDeadlines() {
        val far = now + 200 * hour
        var news = News("a").apply { dates(listOf(event(1, far), event(2, far + hour)), false, now) }.again()
        val told = news.dates(listOf(event(1, far + 48 * hour), event(3, far), event(4, now - hour)), false, now)
        assertEquals(listOf("Módosult a határidő: Feladat 1", "Új határidő: Feladat 3"), told.map { it.title })
        assertEquals(listOf("module/48/101", "Matematika 11.B"), told[0].let { listOf(it.to, it.course) })
        // The second one was handed in. If it can be done again later, that is not a new deadline.
        assertTrue(Topic.Soon to "2" in news.over)
        news = news.again()
        assertEquals(0, news.dates(listOf(event(1, far + 48 * hour), event(2, far + hour), event(3, far)), false, now).size)
    }

    @Test fun whatWasBeyondTheEndOfTheListIsNotNew() {
        val far = now + 200 * hour
        val news = News("a").apply { dates(listOf(event(1, far), event(2, far + 10 * hour)), true, now) }.again()
        val told = news.dates(listOf(event(2, far + 10 * hour), event(3, far + 5 * hour), event(4, far + 20 * hour)), true, now)
        assertEquals(listOf("3"), told.map { it.id })
    }

    /** The day on which a quiz opens is not its deadline. */
    @Test fun anOpeningIsNoDeadline() {
        val news = News("a").apply { dates(emptyList(), false, now) }.again()
        val opening = event(1, now + 30 * hour).copy(opens = true)
        assertEquals(0, news.dates(listOf(opening), true, now).size)
        assertEquals(0, news.reminders(listOf(48), now).size)
        assertNull(news.nextReminder(listOf(24), now))
        // It is still the end of what Moodle has sent, so what comes after it is not new later.
        assertEquals(listOf("3"), news.dates(listOf(opening, event(2, now + 40 * hour), event(3, now + 20 * hour)), false, now).map { it.id })
    }

    /** Whoever got more time has a second day, and the old one is nothing to them any more. */
    @Test fun moreTimeTakesThePlaceOfTheOldDate() {
        val old = event(1, now + 30 * hour).copy(type = Event.DUE)
        val longer = event(2, now + 90 * hour, old.name).copy(type = Event.EXTENSION, cmid = old.cmid, url = old.url)
        val news = News("a").apply { dates(listOf(old), false, now) }.again()
        assertEquals(listOf("Új határidő: Feladat 1" to "2"), news.dates(listOf(old), false, now, listOf(longer)).map { it.title to it.id })
        assertTrue("a reminder that has come goes away", Topic.Soon to "1" in news.over)
        assertEquals(0, news.again().reminders(listOf(24), now + 10 * hour).size)
        assertEquals(longer.time - 24 * hour, news.nextReminder(listOf(24), now))
        // It is not from Moodle's list, so it says nothing about how far that reaches: what was known behind its end is still open.
        val far = News("a").apply { dates(listOf(old, event(3, now + 60 * hour)), false, now) }
        far.dates(listOf(old), true, now, listOf(longer))
        assertEquals(listOf("3"), far.reminders(listOf(24), now + 40 * hour).map { it.id })
        // That list can end before the new day, which comes by itself: it is new when it comes, and over when it is gone.
        val short = News("a").apply { dates(listOf(old), true, now) }.again()
        assertEquals(listOf("2"), short.dates(listOf(old), true, now, listOf(longer)).map { it.id })
        val back = short.again().apply { dates(listOf(old), true, now) }
        assertEquals("the teacher took it back", listOf("1"), back.reminders(listOf(100), now).map { it.id })
        // What Moodle cannot tell now stays as it was.
        val unknown = news.again().apply { dates(listOf(old), false, now, null) }
        assertEquals(listOf("2"), unknown.reminders(listOf(100), now).map { it.id })
    }

    @Test fun eachReminderComesOnce() {
        val due = now + 30 * hour
        val hours = listOf(24, 3)
        val news = News("a").apply { dates(listOf(event(1, due), event(2, now + 2 * hour), event(3, now - hour)), false, now) }.again()
        assertEquals(listOf("2"), news.reminders(hours, now).map { it.id }) // only 2 hours are left: one reminder is enough
        assertEquals(0, news.again().reminders(hours, now).size)
        assertEquals(due - 24 * hour, news.nextReminder(hours, now))
        assertEquals(listOf("1"), news.reminders(hours, due - 24 * hour).map { it.id })
        assertEquals(due - 3 * hour, news.nextReminder(hours, due - 24 * hour))
        // Put off by a week: both reminders come again. Handed in: none.
        val moved = news.again().apply { dates(listOf(event(1, due + 168 * hour)), false, now) }
        assertEquals(due + 144 * hour, moved.nextReminder(hours, now))
        val done = news.again().apply { dates(emptyList(), false, now) }
        assertEquals(0, done.reminders(hours, due - 2 * hour).size)
        assertNull(done.nextReminder(hours, now))
    }

    @Test fun materialWithoutWhatHasADeadline() {
        val news = News("a").apply { dates(listOf(event(1, now + 99 * hour)), false, now); sawMaterial(emptyMap(), now) }.again()
        val answers = mapOf(48L to listOf(Change(101, "101 a"), Change(7, "7 a")), 49L to emptyList())
        assertEquals(mapOf(48L to setOf(7L)), news.changedMaterial(answers))
        news.sawMaterial(answers, now)
        assertEquals(0, news.again().changedMaterial(answers).size)
        assertEquals(mapOf(48L to setOf(7L)), news.again().changedMaterial(mapOf(48L to listOf(Change(7, "7 b")))))
    }

    @Test fun versions() {
        assertEquals(listOf("1.3.0", "2.0", null, null), listOf("v" + "1.3.0", "2.0-beta", "next", null).map(Version::of))
        assertTrue(Version.isNewer("1.10.0", "1.9.9"))
        assertTrue(Version.isNewer("v2", "1.9.9"))
        for ((one, than) in listOf("1.4" to "1.4.0", "1.3.9" to "1.4.0", null to "1.0", "x" to "1.0", "1.0" to null)) assertFalse("$one $than", Version.isNewer(one, than))
    }

    @Test fun settingsOfTheNotifications() {
        val own = Settings(notify = true, topics = setOf(Topic.Soon, Topic.Grades), remind = "1d3h", offered = true, updates = false)
        assertEquals(own, Settings.from(JSONObject(own.json().toString())))
        assertEquals(listOf(24, 3), own.remindHours)
        assertEquals(Settings().remind, Settings.from(JSONObject("""{"appRemind":"1w"}""")).remind)
        // How the app works stays the user's own, whatever is in a code.
        val code = JSONObject(own.json().toString())
        val given = io.github.csps0.bettermoodle.core.ShareCode.encode("setup", JSONObject().put("settings", code))
        val received = Settings().receive(given).settings
        assertEquals(listOf(false, Topic.entries.toSet(), "1d", true), listOf(received.notify, received.topics, received.remind, received.updates))
    }

    // ---- On the phone ------------------------------------------------------------------------

    private val moodle = FakeMoodle().fill()
    private val context get() = RuntimeEnvironment.getApplication()
    private val prefs get() = context.getSharedPreferences("bettermoodle", Context.MODE_PRIVATE)
    private val manager get() = context.getSystemService(NotificationManager::class.java)
    private fun shown() = manager.activeNotifications.map { it.tag to it.notification.extras.getString(Notification.EXTRA_TITLE) }.toSet()
    private fun look(at: Long = now, all: Boolean = false) = runBlocking { Watch.look(context, all, at) }

    @After fun stop() {
        moodle.close()
        Lang.use("hu")
    }

    private fun signIn(settings: Settings = Settings(notify = true, language = "hu")) {
        val info = JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap()))
        for (f in listOf("core_message_get_conversations", "core_course_get_updates_since")) info.getJSONArray("functions").put(JSONObject().put("name", f))
        Session.from(moodle.site, Tokens("good", "private"), info).save(prefs)
        prefs.edit().putString("settings", settings.json().toString()).commit()
        Updates.address = moodle.releases
        moodle.answers["gradereport_overview_get_course_grades"] = { """{"grades":[{"courseid":48,"grade":"4,00"}]}""" }
        moodle.answers["core_message_get_conversations"] = { """{"conversations":[]}""" }
        moodle.answers["core_course_get_updates_since"] = { """{"instances":[],"warnings":[]}""" }
    }

    private fun news(id: Int, subject: String, read: Boolean = false) =
        """{"id":$id,"subject":"$subject","fullmessagehtml":"<p>Nézd meg!</p>","timecreated":$now,"read":$read,"contexturl":"${moodle.site}/mod/assign/view.php?id=102","eventtype":"assign_notification"}"""

    @Test fun aWholeRound() {
        signIn()
        look()
        // At the first look only the two deadlines of tomorrow may come, as reminders.
        assertTrue(shown().all { it.first == "soon" })
        manager.cancelAll()

        moodle.answers["message_popup_get_popup_notifications"] = { """{"notifications":[${news(7, "Értékelték a feladatodat")},${news(1, "régi")}]}""" }
        moodle.answers["core_message_get_conversations"] = { """{"conversations":[{"id":3,"name":"","type":1,"ismuted":false,"unreadcount":2,"members":[{"id":8,"fullname":"Kiss Éva"}],"messages":[{"id":50,"useridfrom":8,"text":"<p>Mi a házi?</p>","timecreated":$now}]}]}""" }
        moodle.answers["gradereport_overview_get_course_grades"] = { """{"grades":[{"courseid":48,"grade":"4,50"}]}""" }
        moodle.answers["core_course_get_updates_since"] = { p ->
            if (p["courseid"] == "24") """{"instances":[{"contextlevel":"module","id":43,"updates":[{"name":"configuration","timeupdated":$now}]},{"contextlevel":"module","id":102,"updates":[{"name":"configuration","timeupdated":$now}]}]}""" else """{"instances":[]}"""
        }
        moodle.release = moodle.tagged("99.1.0")
        look(now + 4 * hour)
        val expected = setOf("bell" to "Értékelték a feladatodat", "messages" to "Kiss Éva", "grades" to "Változott a jegyed", "material" to "Új vagy módosult tananyag")
        assertTrue("${shown()}", shown().containsAll(expected))
        val grade = manager.activeNotifications.first { it.tag == "grades" }.notification
        assertEquals("A kurzus eredménye most: 4,50", grade.extras.getString(Notification.EXTRA_TEXT))
        assertEquals("Matematika 11.B", grade.extras.getString(Notification.EXTRA_SUB_TEXT))
        assertEquals(Icon.TYPE_BITMAP, grade.getLargeIcon().type) // the course's own cover
        assertEquals("Labor fájlok", manager.activeNotifications.first { it.tag == "material" }.notification.extras.getString(Notification.EXTRA_TEXT))
        assertEquals("material", grade.let { manager.getNotificationChannel("material").id })

        // Nothing new, so nothing comes again; and what was read on the website goes away.
        manager.cancel("grades", "48".hashCode())
        moodle.answers["message_popup_get_popup_notifications"] = { """{"notifications":[${news(7, "Értékelték a feladatodat", read = true)}]}""" }
        look(now + 5 * hour)
        assertFalse(shown().any { it.first == "grades" || it.first == "bell" })
    }

    private fun deadline(id: Int, type: String, hours: Long, more: String = ""","action":{"name":"Beadás","itemcount":1,"actionable":true}""") =
        """{"id":$id,"name":"x","activityname":"Feladat","modulename":"assign","eventtype":"$type","timesort":${now + hours * hour}$more,"course":{"id":24,"fullname":"Hálózati ismeretek gyakorlat"},"url":"${moodle.site}/mod/assign/view.php?id=102"}"""

    /** Moodle leaves the new day out of its list of deadlines, so the app has to ask for it. */
    @Test fun whoeverGotMoreTimeIsRemindedOfTheNewDay() {
        signIn()
        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[${deadline(1, "due", 30)}]}""" }
        look()
        moodle.moreTime(7 to deadline(7, "extension", 90))
        look(now + 2 * hour)
        assertTrue("dates" to "Új határidő: Feladat" in shown())
        look(now + 10 * hour)
        assertFalse("20 hours before the old day", shown().any { it.first == "soon" })
        look(now + 70 * hour)
        assertTrue("20 hours before the new one", "soon" to "Feladat" in shown())
        // Handed in, its new day stays among the user's events, with nothing to do for it.
        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[]}""" }
        moodle.moreTime(7 to deadline(7, "extension", 90, more = ""))
        look(now + 71 * hour)
        assertFalse(shown().any { it.first == "soon" })
        // A school that does not tell it keeps the rest.
        manager.cancelAll()
        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[${deadline(2, "due", 90)}]}""" }
        moodle.answers["core_calendar_get_calendar_events"] = { """{"exception":"x","errorcode":"accessexception","message":"No."}""" }
        look(now + 72 * hour)
        assertTrue("${shown()}", "soon" to "Feladat" in shown())
    }

    /** Trouble that passes does not bring the old day back, and the new one stays. */
    @Test fun theNewDayStaysWhenMoodleCannotTellIt() {
        val own = "core_calendar_get_calendar_events"
        val trouble = { _: Map<String, String> -> "<html><body>503 Service Unavailable</body></html>" }
        signIn()
        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[${deadline(1, "due", 30)}]}""" }
        for ((at, function) in listOf(0 to own, 11 to "core_calendar_get_calendar_event_by_id")) {
            moodle.moreTime(7 to deadline(7, "extension", 90))
            look(now + at * hour)
            moodle.answers[function] = trouble
            look(now + (at + 10) * hour)
            assertFalse("$function: less than a day before the old one", shown().any { it.first == "soon" || it.first == "dates" })
        }
        look(now + 70 * hour)
        assertTrue("20 hours before the new one", "soon" to "Feladat" in shown())
        // Where it never works there is only the old day, and that is not lost.
        runBlocking { Watch.stop(context) }
        moodle.answers[own] = trouble
        look()
        look(now + 10 * hour)
        assertTrue("${shown()}", "soon" to "Feladat" in shown())
    }

    @Test fun aNewVersionIsToldOnce() {
        signIn()
        moodle.release = moodle.tagged("99.1.0")
        look()
        assertTrue("update" to "Új változat: 99.1.0" in shown())
        manager.cancelAll()
        look(now + 48 * hour)
        assertFalse(shown().any { it.first == "update" })
        assertEquals(2, moodle.releaseCalls.get())
        look(now + 49 * hour)
        assertEquals("once a day", 2, moodle.releaseCalls.get())
        runBlocking {
            assertEquals("99.1.0", Updates.check(context, now = now + 49 * hour))
            moodle.release = """{"message":"API rate limit exceeded"}"""
            assertEquals("99.1.0", Updates.check(context, ask = true))
        }
        assertTrue(Updates.isThrowaway("CN=BetterMoodle throwaway"))
        assertFalse(Updates.isThrowaway("CN=BetterMoodle"))
    }

    @Test fun manyOfOneKindAreOne() {
        signIn()
        look()
        manager.cancelAll()
        moodle.answers["message_popup_get_popup_notifications"] = { "{\"notifications\":[${(20 downTo 11).joinToString(",") { news(it, "Hír $it") }}]}" }
        look(now + hour)
        assertEquals(setOf("bell" to "A Moodle értesítései: 10 új"), shown().filter { it.first == "bell" }.toSet())
    }

    @Test fun aRefusedSignInIsToldOnceAndNotTriedAgain() {
        signIn()
        look()
        moodle.token = "another"
        look(now + hour)
        assertTrue("bell" to "Jelentkezz be újra" in shown())
        assertEquals(0, moodle.logins.get())
        assertNotNull(Session.load(prefs)) // only the app itself signs out
        manager.cancelAll()
        val calls = moodle.calls.size
        look(now + 2 * hour)
        assertEquals(calls, moodle.calls.size)
        assertFalse(shown().any { it.first == "bell" })
    }

    /** What the teacher left out of the course's page is not for everybody's eyes, so nothing tells about it. */
    @Test fun whatIsNotOnTheCoursesPageIsNoNews() {
        signIn()
        look()
        manager.cancelAll()
        moodle.answers["core_course_get_updates_since"] = { p ->
            if (p["courseid"] == "24") """{"instances":[${listOf(43, 44).joinToString { """{"contextlevel":"module","id":$it,"updates":[{"name":"configuration","timeupdated":$now}]}""" }}]}""" else """{"instances":[]}"""
        }
        val contents = moodle.answers.getValue("core_course_get_contents")
        moodle.answers["core_course_get_contents"] = { contents(it).replace("\"id\":43,", "\"id\":43,\"visibleoncoursepage\":0,") }
        look(now + 4 * hour)
        assertEquals("Cisco dokumentáció", manager.activeNotifications.first { it.tag == "material" }.notification.extras.getString(Notification.EXTRA_TEXT))
    }

    @Test fun whatHasNoNameYetComesLater() {
        signIn()
        look()
        manager.cancelAll()
        // Moodle answers about the changes, and then the site cannot say what they are called.
        moodle.answers["core_course_get_updates_since"] = { p -> if (p["courseid"] == "24") """{"instances":[{"contextlevel":"module","id":43,"updates":[{"name":"configuration","timeupdated":$now}]}]}""" else """{"instances":[]}""" }
        val contents = moodle.answers.remove("core_course_get_contents")!!
        look(now + 4 * hour)
        assertFalse(shown().any { it.first == "material" })
        moodle.answers["core_course_get_contents"] = contents
        look(now + 8 * hour)
        assertTrue(shown().any { it.first == "material" })
    }

    @Test fun offMeansNoQuestionsAndNoJobs() {
        signIn(Settings())
        look()
        assertEquals(0, moodle.calls.size)
        val jobs = context.getSystemService(JobScheduler::class.java)
        Watch.plan(context, Settings(notify = true), true)
        val job = jobs.allPendingJobs.single()
        assertTrue(job.isPeriodic && job.isPersisted && job.intervalMillis == 15 * 60_000L)
        Watch.plan(context, Settings(notify = true), false)
        assertEquals(0, jobs.allPendingJobs.size)
        // Only the parts that are on are asked for.
        signIn(Settings(notify = true, topics = setOf(Topic.Grades), updates = false))
        look()
        assertEquals(listOf("gradereport_overview_get_course_grades"), moodle.calls.map { it.function })
        assertEquals(0, moodle.releaseCalls.get())
    }

    @Test fun signingOutTakesThemAway() {
        signIn()
        look()
        Notices.show(context, Settings(), listOf(Notice(Topic.Grades, "1", "Cím", "Szöveg", "grades")))
        assertTrue(shown().isNotEmpty())
        runBlocking { Watch.stop(context) }
        assertEquals(0, shown().size)
        assertFalse(context.getSharedPreferences("news", Context.MODE_PRIVATE).contains("news"))
    }

    @Test fun remindersComeWithoutAConnection() {
        signIn(Settings(notify = true, language = "en", remind = "3h", topics = setOf(Topic.Soon), updates = false))
        val due = now + 10 * hour
        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[{"id":1,"activityname":"Essay","modulename":"assign","timesort":$due,"course":{"id":21,"fullname":"Angol B2"},"url":"${moodle.site}/mod/assign/view.php?id=101"}]}""" }
        look()
        assertEquals(0, shown().size)
        val alarm = shadowOf(context.getSystemService(android.app.AlarmManager::class.java)).nextScheduledAlarm!!
        assertEquals((due - 3 * hour) * 1000, alarm.triggerAtMs)
        moodle.close()
        Watch.remind(context, due - 3 * hour)
        assertEquals(setOf("soon" to "Essay"), shown())
        assertTrue(manager.activeNotifications.single().notification.extras.getString(Notification.EXTRA_TEXT)!!.startsWith("Due: "))
    }

    @Test fun notificationsHaveTheShortNames() {
        val settings = Settings(names = mapOf("Dr. Mintané Teszt Katalin" to "Kati néni"), courses = mapOf(24L to CourseCovers(name = "Hálózat")))
        fun notice(id: String) = Notice(Topic.Grades, id, "Dr. Mintané Teszt Katalin értékelt", "Dr. Mintané Teszt Katalin: 5", "grades", 24, "Hálózati ismeretek gyakorlat")
        Notices.show(context, settings, listOf(notice("1")))
        val extras = manager.activeNotifications.single().notification.extras
        assertEquals(listOf("Kati néni értékelt", "Kati néni: 5", "Hálózat"), listOf(Notification.EXTRA_TITLE, Notification.EXTRA_TEXT, Notification.EXTRA_SUB_TEXT).map { extras.getCharSequence(it).toString() })
        manager.cancelAll()
        Notices.show(context, settings, (1..5).map { notice("$it") })
        val all = manager.activeNotifications.single().notification.extras
        assertEquals("Kati néni értékelt, Hálózat", all.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)!!.first().toString())
    }

    @Test fun onlyOurOwnNotificationsLeadSomewhere() {
        Notices.show(context, Settings(), listOf(Notice(Topic.Bell, "7", "Cím", "Szöveg", "grades")))
        val ours = shadowOf(manager.activeNotifications.single().notification.contentIntent).savedIntent
        assertEquals(Notices.Target("grades", 7), Notices.target(context, ours))
        assertNull(Notices.target(context, Intent().putExtra("to", "grades").putExtra("key", "x")))
        assertNull(Notices.target(context, Intent().putExtra("to", "grades")))
    }

    @Test fun deletedInTheAppMeansDeletedHere() {
        signIn(Settings(notify = true, language = "hu", topics = setOf(Topic.Bell), updates = false))
        look()
        val session = Session.load(prefs)!!
        prefs.edit().putString("aside", Aside(goneTo = 7).json().put("whose", "${session.site} ${session.userId}").toString()).commit()
        moodle.answers["message_popup_get_popup_notifications"] = { """{"notifications":[${news(8, "Új")},${news(7, "Törölt")}]}""" }
        look(now + hour)
        assertEquals(setOf("bell" to "Új"), shown())
    }

    @Test fun apkInspectFallsBackToLegacySignaturesWhenSigningInfoIsNull() {
        val certBytes = byteArrayOf(10, 20, 30, 40)
        @Suppress("DEPRECATION")
        val legacy = PackageInfo().apply {
            packageName = "io.github.csps0.bettermoodle"
            longVersionCode = 10600L
            signatures = arrayOf(Signature(certBytes))
        }
        val meta = ApkInspect.toMeta(legacy)
        assertEquals(ApkMeta("io.github.csps0.bettermoodle", 10600L, setOf(UpdateCheck.sha256Hex(certBytes))), meta)

        // Neither signingInfo nor legacy signatures -> empty signer set (refused by UpdateCheck.verifyApk)
        val unreadable = PackageInfo().apply {
            packageName = "io.github.csps0.bettermoodle"
            longVersionCode = 10600L
        }
        assertEquals(emptySet<String>(), ApkInspect.toMeta(unreadable)?.signerDigests)
    }

    @Test fun updaterPermissionAndInstallReceiverFlow() {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        var allowed = false
        var abandoned = 0
        val fakeInstaller = object : ApkInstaller {
            override fun canInstall() = allowed
            override fun abandonStale() { abandoned++ }
            override fun install(apkFile: File, onSession: (Int) -> Unit) { onSession(42) }
        }
        val updater = Updater(
            context = context,
            scope = scope,
            installer = fakeInstaller,
            installedMeta = { ApkMeta("io.github.csps0.bettermoodle", 10500L, setOf("aa".repeat(32))) },
            inspectApk = { ApkMeta("io.github.csps0.bettermoodle", 10600L, setOf("aa".repeat(32))) },
            address = { "http://127.0.0.1:1/releases" },
        )
        try {
            // Without install permission: enters NeedPermission and downloads nothing
            updater.start()
            assertEquals(UpdateUi.NeedPermission, updater.state)

            // Returning from Settings without granting keeps NeedPermission
            updater.onResume()
            assertEquals(UpdateUi.NeedPermission, updater.state)

            // Simulating PackageInstaller broadcasts via UpdateReceiver
            Updater.active = updater
            val confirm = Intent("android.intent.action.VIEW")
            UpdateReceiver().onReceive(
                context,
                Intent(UpdateReceiver.ACTION)
                    .putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_PENDING_USER_ACTION)
                    .putExtra(PackageInstaller.EXTRA_SESSION_ID, 42)
                    .putExtra(Intent.EXTRA_INTENT, confirm),
            )
            assertEquals(UpdateUi.Installing(confirm), updater.state)
            updater.consumeConfirm()
            assertEquals(UpdateUi.Installing(null), updater.state)

            UpdateReceiver().onReceive(
                context,
                Intent(UpdateReceiver.ACTION)
                    .putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE_ABORTED)
                    .putExtra(PackageInstaller.EXTRA_SESSION_ID, 42),
            )
            assertEquals(UpdateUi.Failed(UpdateProblem.InstallAborted), updater.state)

            UpdateReceiver().onReceive(
                context,
                Intent(UpdateReceiver.ACTION)
                    .putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE_STORAGE)
                    .putExtra(PackageInstaller.EXTRA_SESSION_ID, 42),
            )
            assertEquals(UpdateUi.Failed(UpdateProblem.InstallStorage), updater.state)

            // Granting permission allows retry from Failed state
            allowed = true
            updater.cancel()
            assertEquals(UpdateUi.Idle, updater.state)
        } finally {
            Updater.active = null
            scope.cancel()
        }
    }
}
