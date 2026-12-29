package io.github.csps0.bettermoodle

import android.app.Application
import android.os.Looper
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.Work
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
    private fun loader() = TaskLoader(repo, Session.from(moodle.site, Tokens("good", "private"), JSONObject(moodle.answers.getValue(MoodleApi.SITE_INFO)(emptyMap()))))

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

    @Test fun whatFailedIsAskedAgain() {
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
        answer("2" to summary(5), "4" to summary(0), "21" to summary(0))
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
        const val STATE = "mod_assign_get_submission_status"
        const val OVERVIEW = "core_courseformat_get_overview_information"
        /** What comes in place of an answer when a server has trouble. */
        const val HTML = "<html><body>503 Service Unavailable</body></html>"
    }
}
