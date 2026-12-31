package io.github.csps0.bettermoodle

import android.app.Application
import android.os.Looper
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.data.Deadlines
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Repo
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.TaskLoader
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File

/** What the app asks about the assignments, and what it makes of a refusal and of trouble on the way. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class)
class TaskLoaderTest {
    private val moodle = FakeMoodle().fill()
    private val dir by lazy { File(RuntimeEnvironment.getApplication().filesDir, "answers") }
    private var repo = newRepo()
    private val states = moodle.answers.getValue(STATE)

    @After fun stop() = moodle.close()

    private fun newRepo() = Repo(MoodleApi(moodle.site, "good"), dir)
    private fun session() = Session.from(moodle.site, Tokens("good", "private"), JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap())))
    private fun loader() = TaskLoader(repo, session())

    /** The app starts again some time later: only what it wrote down is left. */
    private fun restart(minutesLater: Long) {
        for (f in dir.listFiles().orEmpty()) assertTrue(f.setLastModified(System.currentTimeMillis() - minutesLater * 60_000))
        repo = newRepo()
    }

    private class Seen<T>(val shown: T?, val error: MoodleException?)

    private fun <T> seen(look: suspend (show: (T) -> Unit) -> Unit): Seen<T> {
        var shown: T? = null
        var error: MoodleException? = null
        val job = CoroutineScope(Dispatchers.Default).launch { try { look { shown = it } } catch (e: MoodleException) { error = e } }
        val end = System.currentTimeMillis() + 20_000
        while (!job.isCompleted) { check(System.currentTimeMillis() < end); shadowOf(Looper.getMainLooper()).idle(); Thread.sleep(5) }
        return Seen(shown, error)
    }
    private fun look(force: Boolean = false, toGrade: Boolean = false) = seen<List<Task>> { show -> loader().load(force, toGrade, show) }
    private fun Seen<List<Task>>.task(id: Long) = shown!!.single { it.assignment.id == id }
    private fun open(id: Long, force: Boolean = false): Seen<Submission?> {
        val a = look().task(id).assignment
        return seen { show -> loader().load(a, force, show) }
    }

    private fun asked(function: String, id: String? = null) = moodle.calls.count { it.function == function && (id == null || it.params["assignid"] == id && "groupid" !in it.params) }
    private fun summary(waiting: Int) = """{"gradingsummary":{"participantcount":22,"submissionssubmittedcount":20,"submissionsneedgradingcount":$waiting}}"""
    private fun refusal(code: String = "nopermissions") = """{"exception":"x","errorcode":"$code","message":"No."}"""

    /** What Moodle says about some assignments. The rest are the user's own. */
    private fun answer(vararg some: Pair<String, String>) {
        val known = some.toMap()
        moodle.answers[STATE] = { known[it["assignid"]] ?: states(it) }
    }

    /** Moodle 5.1: for assignment 2 it says how many wait in the overview of its course, or what [text] says. */
    private fun overview(waiting: Int = 0, text: String? = null) {
        moodle.answers[MoodleApi.SITE_INFO].let { info ->
            if (OVERVIEW !in info!!(emptyMap())) moodle.answers[MoodleApi.SITE_INFO] = { JSONObject(info(it)).apply { getJSONArray("functions").put(JSONObject("""{"name":"$OVERVIEW","version":"1"}""")) }.toString() }
        }
        val works = JSONObject.quote("""{"value":20,"content":"20 of 22"}""")
        moodle.answers[OVERVIEW] = { text ?: """{"courseid":24,"activities":[{"cmid":102,"haserror":false,"items":[{"key":"submissions","contentjson":$works},{"key":"actions","alertcount":"$waiting","contentjson":"{}"}]}]}""" }
    }

    @Test fun troubleLeavesTheOldNumbersAndSaysSo() {
        answer("2" to summary(5))
        overview(waiting = 2)
        look().let { assertEquals(2, it.task(2).waiting); assertNull(it.error) }
        for (trouble in listOf(HTML, refusal("sitemaintenance"))) {
            overview(text = trouble)
            look(force = true).let { assertEquals(2, it.task(2).waiting); assertTrue(it.error != null && !it.error.network) }
        }
        overview(waiting = 1)
        look(force = true).let { assertEquals(1, it.task(2).waiting); assertNull(it.error) }
    }

    @Test fun aRefusedOverviewIsForgotten() {
        answer("2" to summary(5))
        overview(waiting = 2)
        look()
        answer("2" to summary(4))
        overview(text = refusal())
        look(force = true).let { assertEquals(4, it.task(2).waiting); assertNull(it.error) }
        val before = asked(OVERVIEW)
        val a = look().task(2).assignment
        assertEquals("asked again at once", before, asked(OVERVIEW))
        restart(minutesLater = 0)
        assertEquals("what it told is gone for good", 4, runBlocking { loader().saved(a) }?.grading?.waiting)
    }

    @Test fun withoutTheOverviewEachAssignmentKeepsItsOwnTime() {
        // One that waits, one that is long over, and one in separate groups.
        moodle.answers["core_group_get_activity_allowed_groups"] = { """{"groups":[{"id":7,"name":"A"}]}""" }
        moodle.answers[STATE] = { if (it["groupid"] == "7") summary(3) else mapOf("2" to summary(5), "21" to summary(0), "22" to "{}")[it["assignid"]] ?: states(it) }
        overview(text = refusal())
        look().let { assertEquals(listOf(5, 0, 3), listOf(2L, 21L, 22L).map { id -> it.task(id).waiting }); assertNull(it.error) }
        assertEquals("the first look asks once", listOf(1, 1, 1), listOf("2", "21", "22").map { asked(STATE, it) })
        look(force = true)
        assertEquals("and so does pulling down", listOf(2, 2, 2), listOf("2", "21", "22").map { asked(STATE, it) })
        restart(minutesLater = 5)
        look()
        assertEquals(listOf(3, 2), listOf("2", "21").map { asked(STATE, it) })
    }

    /** For the first screen one question tells where the user grades, so nobody else is asked about each of their assignments. */
    @Test fun whoGradesNothingIsAskedOnce() {
        fun asked() = asked(LISTS) to asked(STATE)
        look(toGrade = true).let { assertEquals(0, it.shown?.size); assertNull(it.error) }
        assertEquals(1 to 0, asked())
        // No courses can also mean that something is to be done on the website first. The calendar tells.
        assertEquals(listOf(LISTS, DEADLINES), moodle.calls.map { it.function })
        restart(minutesLater = 5 * 60)
        assertEquals(0, look(toGrade = true).shown?.size)
        assertEquals("not again for hours", 1 to 0, asked())
        restart(minutesLater = 7 * 60)
        look(toGrade = true)
        assertEquals("but somebody can start to teach at any time", 2 to 0, asked())
        look(force = true, toGrade = true)
        assertEquals("as the user knows who pulls the list down", 3 to 0, asked())
    }

    @Test fun onlyTheCoursesOfTheirOwnGradesAreAskedAbout() {
        moodle.grades = setOf(24)
        answer("2" to summary(5), "22" to refusal())
        look(toGrade = true).let { assertEquals(listOf(2L, 4L, 21L, 22L), it.shown!!.map { task -> task.assignment.id }.sorted()); assertEquals(5, it.task(2).waiting) }
        assertEquals(listOf("2", "21", "22", "4"), moodle.calls.filter { it.function == STATE }.map { it.params["assignid"]!! }.sorted())
        assertEquals("what Moodle refuses to tell holds nothing back", 4, loader().inMemory(toGrade = true)?.size)
        // The others are still to be asked about, so the list of all of them has to wait.
        runBlocking { repo.fetch(Queries.allAssignments()) }
        assertNull(loader().inMemory())
    }

    // ---- What is due -------------------------------------------------------------------------

    private val now = Format.now()
    private fun event(assignment: Int, days: Int, type: String = "due", id: Int = assignment, done: Boolean = false) =
        """{"id":$id,"name":"x","activityname":"Feladat","modulename":"assign","eventtype":"$type","timesort":${now + days * 86400},"url":"${moodle.site}/mod/assign/view.php?id=${100 + assignment}"${if (done) "" else ACTION}}"""
    private fun list(vararg events: String) { moodle.answers[DEADLINES] = { """{"events":[${events.joinToString(",")}]}""" } }
    private fun state(more: String) = """{"lastattempt":{"submission":{"status":"new","plugins":[]},"canedit":true,"locked":false,"gradingstatus":"notgraded",$more}}"""
    private fun due(force: Boolean = false) = seen<List<Event>> { show -> Deadlines(repo, session()).load(force, show) }

    /** The assignments that the start page shows, each with the days that are left. */
    private fun List<Event>?.open() = Event.open(orEmpty(), now, late = true).map { (it.cmid!! - 100).toInt() to ((it.time - now) / 86400).toInt() }

    /** An assignment can have its grade although nothing was handed in, and Moodle keeps its deadline open all the same. Its state tells, and is asked for only when it is late. */
    @Test fun workWithAGradeAndNoAnswer() {
        val graded = states(mapOf("assignid" to "9")).replace("notgraded", "graded")
        fun asked() = listOf(asked(DEADLINES), asked(LISTS), asked(STATE, "4"), asked(STATE, "9"))
        list(event(23, 5))
        assertEquals(listOf(23 to 5), due().shown.open())
        assertEquals("nothing is late", listOf(1, 0, 0, 0), asked())
        list(event(4, -3), event(9, -2), event(4, -1, "gradingdue", id = 90), event(23, 5))
        answer("4" to graded)
        val left = listOf(9 to -2, 4 to -1, 23 to 5)
        assertEquals("the works of others are still to be graded", left, due(force = true).shown.open())
        assertEquals("at once when the user comes back", left, Deadlines(repo, session()).inMemory().open())
        due()
        assertEquals("not again for some minutes", listOf(2, 1, 1, 1), asked())
        due(force = true)
        assertEquals("until the user pulls the screen down", listOf(3, 1, 2, 2), asked())
        assertEquals("what is still to come is not asked about", 0, asked(STATE, "23"))
        // The place of an assignment stays. Its grade can be taken back.
        restart(minutesLater = 60)
        answer()
        assertEquals(listOf(4 to -3) + left, due().shown.open())
        assertEquals(listOf(4, 1, 3, 3), asked())
        // What Moodle does not tell changes nothing, and is nothing to talk about here: nothing is missing without it.
        answer("4" to graded)
        due(force = true)
        for (trouble in listOf(HTML, refusal())) {
            answer("4" to trouble)
            restart(minutesLater = 60)
            due().let { assertEquals(left, it.shown.open()); assertNull(it.error) }
        }
        val before = asked(STATE, "4")
        due()
        assertEquals("refused a moment ago", before, asked(STATE, "4"))
        // Without the list itself there is something to say.
        moodle.close()
        restart(minutesLater = 60)
        due().let { assertEquals(left, it.shown.open()); assertEquals(true, it.error?.network) }
    }

    /** Before 4.5 Moodle tells about more time only with the state of the assignment, so it is not asked for anything else. */
    @Test fun moreTimeOnAnOlderMoodle() {
        val info = moodle.answers.getValue(MoodleApi.SITE_INFO)
        moodle.answers[MoodleApi.SITE_INFO] = { info(it).replace("2024100700.00", "2024042213.04") }
        list(event(4, -3), event(9, 5))
        answer("4" to state("\"extensionduedate\":${now + 9 * 86400}"))
        assertEquals(listOf(9 to 5, 4 to 9), due().shown.open())
        assertEquals("it does not go back and forth", listOf(9 to 5, 4 to 9), Deadlines(repo, session()).inMemory().open())
        assertEquals(listOf(9 to 5, 4 to 9), due(force = true).shown.open())
        answer("4" to state("\"extensionduedate\":${now - 86400}"))
        assertEquals("that day can be over too", listOf(4 to -1, 9 to 5), due(force = true).shown.open())
        // The teacher has put it off for everybody, further than that.
        list(event(4, 12), event(9, 5))
        assertEquals(listOf(9 to 5, 4 to 12), due(force = true).shown.open())
        assertEquals(0, asked(OWN))
    }

    /** Moodle 4.5 has it among the user's own events, also when the old day is still to come. */
    @Test fun moreTimeIsAmongTheOwnEvents() {
        fun asked() = listOf(asked(OWN), asked(ONE), asked(STATE))
        list(event(4, -3), event(2, 1), event(9, 5))
        moodle.moreTime(71 to event(4, 9, "extension", id = 71), 72 to event(2, 3, "extension", id = 72))
        val left = listOf(2 to 3, 9 to 5, 4 to 9)
        assertEquals(left, due().shown.open())
        assertEquals("so nothing is late", listOf(1, 2, 0), asked())
        assertEquals(left, Deadlines(repo, session()).inMemory().open())
        due()
        assertEquals("not again at once", listOf(1, 2, 0), asked())
        restart(minutesLater = 2)
        due()
        assertEquals("these days are as fresh as those in the list", listOf(1, 4, 0), asked())
        // What Moodle does not tell now stays as it was, and one refusal does not take the others along.
        val one = moodle.answers.getValue(ONE)
        moodle.answers[ONE] = { if (it["eventid"] == "71") refusal() else one(it) }
        due(force = true).let { assertEquals(left, it.shown.open()); assertNull(it.error) }
        moodle.answers[OWN] = { HTML }
        due(force = true).let { assertEquals(left, it.shown.open()); assertNull(it.error) }
        restart(minutesLater = 60)
        due().let { assertEquals(left, it.shown.open()); assertNull(it.error) }
        // It can be a long time.
        moodle.moreTime(72 to event(2, 200, "extension", id = 72))
        assertEquals(listOf(4 to -3, 9 to 5, 2 to 200), due(force = true).shown.open())
        // The teacher takes it back.
        moodle.moreTime()
        assertEquals(listOf(4 to -3, 2 to 1, 9 to 5), due(force = true).shown.open())
        // What was handed in leaves the list, but its new day stays among the user's events, with nothing to do for it.
        list(event(2, 1), event(9, 5))
        moodle.moreTime(71 to event(4, 9, "extension", id = 71, done = true), 72 to event(2, 3, "extension", id = 72))
        assertEquals(listOf(2 to 3, 9 to 5), due(force = true).shown.open())
    }

    @Test fun whatFailedIsAskedAgain() {
        moodle.grades = setOf(24, 49)
        moodle.answers[STATE] = { HTML }
        assertEquals("invalidresponse", look(toGrade = true).error?.code)
        assertEquals(Work.Unknown, look().task(2).work)
        answer("2" to summary(5), "9" to refusal())
        look(toGrade = true).let { assertEquals(5, it.task(2).waiting); assertNull(it.error) }
        val before = asked(STATE, "9")
        look(toGrade = true)
        assertEquals("what Moodle refuses stands", before, asked(STATE, "9"))
        look(force = true)
        assertEquals("until the list is pulled down", before + 1, asked(STATE, "9"))
    }

    @Test fun oneBrokenAnswerStopsNothingElse() {
        answer("2" to HTML, "21" to summary(5))
        look().let { assertEquals(5, it.task(21).waiting); assertEquals(Work.Unknown, it.task(2).work); assertEquals("invalidresponse", it.error?.code) }
        // The list is whole all the same: coming back to it, it is there at once.
        assertEquals(11, loader().inMemory()?.size)
    }

    @Test fun anAssignmentOpensWithoutTheOverview() {
        answer("2" to summary(5), "22" to "{}")
        overview(text = HTML)
        open(2).let { assertEquals(5, it.shown?.grading?.waiting); assertEquals("invalidresponse", it.error?.code) }
        // Nothing is known, which is not the same as nothing to do.
        open(22).let { assertNull(it.shown); assertEquals("invalidresponse", it.error?.code) }
        assertEquals(Work.Unknown, look().task(22).work)
        overview(waiting = 2)
        open(2).let { assertEquals(2, it.shown?.grading?.waiting); assertNull(it.error) }
        open(22).let { assertEquals(false, it.shown?.own); assertNull(it.shown?.grading); assertNull(it.error) }
    }

    @Test fun pullingDownTheFirstScreenAsksTheCourses() {
        moodle.grades = setOf(24)
        answer("2" to summary(5), "4" to summary(0), "21" to summary(0), "22" to summary(0))
        overview(waiting = 2)
        look(toGrade = true)
        val before = asked(STATE) to asked(OVERVIEW)
        overview(waiting = 1)
        assertEquals(1, look(force = true, toGrade = true).task(2).waiting)
        assertEquals(before.first to before.second + 1, asked(STATE) to asked(OVERVIEW))
    }

    @Test fun aGroupThatIsMissingIsNotNothing() {
        moodle.answers["core_group_get_activity_allowed_groups"] = { """{"groups":[{"id":7,"name":"A"},{"id":8,"name":"B"}]}""" }
        fun second(text: String) { moodle.answers[STATE] = { if (it["assignid"] != "22") states(it) else when (it["groupid"]) { "7" -> summary(1); "8" -> text; else -> "{}" } } }
        second(HTML)
        look().let { assertEquals(Work.Unknown, it.task(22).work); assertEquals("invalidresponse", it.error?.code) }
        second(summary(2))
        look().let { assertEquals(3, it.task(22).waiting); assertNull(it.error) }
        second(HTML)
        look(force = true).let { assertEquals(3, it.task(22).waiting); assertEquals("invalidresponse", it.error?.code) }
        // One that the user may not see does not hide the rest.
        second(refusal())
        dir.deleteRecursively()
        repo = newRepo()
        look().let { assertEquals(1, it.task(22).waiting); assertNull(it.error) }
    }

    private companion object {
        const val LISTS = "mod_assign_get_assignments"
        const val STATE = "mod_assign_get_submission_status"
        const val OVERVIEW = "core_courseformat_get_overview_information"
        const val DEADLINES = "core_calendar_get_action_events_by_timesort"
        const val OWN = "core_calendar_get_calendar_events"
        const val ONE = "core_calendar_get_calendar_event_by_id"
        const val ACTION = ""","action":{"name":"Beadás","itemcount":1,"actionable":true}"""
        /** What comes in place of an answer when a server has trouble. */
        const val HTML = "<html><body>503 Service Unavailable</body></html>"
    }
}
