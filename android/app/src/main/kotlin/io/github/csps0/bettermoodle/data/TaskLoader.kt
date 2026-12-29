package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.Assignment
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Work
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.util.Collections

/**
 * Every assignment of every course with the user's own state. Moodle lists the assignments in one
 * answer but tells the state one assignment at a time. Those answers are the ones the assignment's
 * own screen uses, so handing something in there shows here too.
 *
 * Whoever grades gets numbers in place of a state. Moodle 5.1 has them for a whole course at once, and those are the right
 * ones: an older one counts a person in two groups twice, no groups that hand in together, and also for those who only look.
 *
 * What Moodle refuses to tell stands, and is not asked for again for hours. After any other trouble the older answers stay,
 * what has none is unknown and not nothing, and the caller gets the error once everything else is there.
 */
class TaskLoader(private val repo: Repo, private val session: Session) {
    private val overviews = session.has(Queries.OVERVIEW)

    /** What can be shown at once, or null when the whole list is not in memory yet. */
    fun inMemory(): List<Task>? = repo.inMemory(Queries.allAssignments())?.let(::tasks)?.takeIf(::whole)

    /** With states missing, late and finished work would trade places a moment later. */
    private fun whole(tasks: List<Task>) = repo.everyTaskAsked || tasks.none { it.submission == null }

    /** How the user stands with one assignment, for its own screen. */
    fun inMemory(a: Assignment): Submission? = state(a) { repo.inMemory(it) }
    suspend fun saved(a: Assignment): Submission? = withContext(Dispatchers.Default) { state(a) { repo.saved(it) } }

    /** Calls [show] with what Moodle tells about one assignment, and then throws what went wrong. */
    suspend fun load(a: Assignment, force: Boolean, show: (Submission?) -> Unit): Unit = withContext(Dispatchers.Default) {
        // Whoever grades may be coming back from the website, where the numbers have just changed.
        val age = ages(force || saved(a)?.grading != null)
        var failure: MoodleException? = null
        try {
            ask(a, age(MINUTE))
            if (overviews && first(a) { repo.inMemory(it) }?.simple == false && !askOverview(a.courseId, age(MINUTE), force)) askNumbers(a, age(MINUTE))
        } catch (e: MoodleException) {
            failure = e
        }
        inMemory(a).let { withContext(Dispatchers.Main) { show(it) } }
        failure?.let { throw it }
    }

    /**
     * Calls [show] with the saved list if there is a whole one, then with the fresh one. With [toGrade] it is for a screen that
     * only shows what waits for the user's grades: work that is known to be the user's own is not asked about then. That
     * would be a read for each assignment, and nothing to show for it.
     */
    suspend fun load(force: Boolean, toGrade: Boolean = false, show: (List<Task>) -> Unit): Unit = withContext(Dispatchers.Default) {
        val list = Queries.allAssignments()
        fun refused(a: Assignment) = repo.refused(Queries.submission(a.id), SETTLED)
        fun mayGrade(t: Task) = if (t.submission == null) !refused(t.assignment) else !t.submission.simple
        repo.saved(list)?.let { saved ->
            val tasks = Parse.assignments(saved.data).map { a -> Task(a, state(a) { repo.saved(it) }) }
            if (whole(tasks)) withContext(Dispatchers.Main) { show(tasks) }
            // Somebody can start to teach at any time, so the list itself is not good for ever.
            if (toGrade && !force && System.currentTimeMillis() - saved.time < SETTLED && tasks.none(::mayGrade)) return@withContext
        }
        val age = ages(force)
        val fresh = repo.get(list, age(MINUTE))
        val lines = Semaphore(5)
        val now = Format.now()
        fun good(t: Task) = age(goodFor(t, now))
        var failure: MoodleException? = null
        suspend fun <T> all(things: Collection<T>, ask: suspend (T) -> Unit) = coroutineScope {
            things.map { thing ->
                async {
                    lines.withPermit {
                        try {
                            // Without a connection the rest would only wait for the same failure.
                            if (failure?.network != true) ask(thing)
                        } catch (e: MoodleException) {
                            if (e.auth) throw e
                            if (!e.refused && failure?.network != true) failure = e
                        }
                    }
                }
            }.awaitAll()
        }
        all(Parse.assignments(fresh.data)) { a ->
            val first = first(a) { repo.saved(it) }
            when {
                first == null && !force && refused(a) -> Unit
                toGrade && first?.simple == true -> Unit
                // Its numbers come with those of the course.
                overviews && first?.simple == false && (toGrade || !force) -> ask(a, SETTLED)
                else -> ask(a, good(Task(a, state(a) { repo.saved(it) })))
            }
        }
        if (overviews) {
            val alone = Collections.synchronizedList(mutableListOf<Task>())
            all(tasks(fresh).filter { t -> first(t.assignment) { repo.inMemory(it) }?.simple == false }.groupBy { it.assignment.courseId }.entries) { (course, tasks) ->
                // A new assignment is not among those of an old answer.
                val known = repo.saved(Queries.overview(course))?.data
                val whole = known != null && tasks.all { Parse.inOverview(known, it.assignment.cmid) != null }
                if (!askOverview(course, if (whole) tasks.minOf(::good) else age(MINUTE), force)) alone += tasks
            }
            all(alone) { askNumbers(it.assignment, good(it)) }
        }
        if (failure?.network != true) repo.everyTaskAsked = true
        tasks(fresh).let { withContext(Dispatchers.Main) { show(it) } }
        failure?.let { throw it }
    }

    /** How old an answer may be. When all have to be fresh, those of this very look are: nothing is asked twice. */
    private fun ages(fresh: Boolean): (Long) -> Long {
        val began = System.currentTimeMillis()
        return { age -> if (fresh) System.currentTimeMillis() - began else age }
    }

    private suspend fun ask(a: Assignment, age: Long) {
        val first = Parse.submission(repo.get(Queries.submission(a.id), age).data, a.team)
        if (!overviews && first.empty) askGroups(a, age)
    }

    /** The numbers of a whole course. False where Moodle does not want to tell them: then each assignment is asked about, as before 5.1. */
    private suspend fun askOverview(course: Long, age: Long, force: Boolean): Boolean {
        val query = Queries.overview(course)
        if (!force && repo.refused(query, SETTLED)) return false
        if (unlessRefused { repo.get(query, age) } != null) return true
        repo.forget(query)
        return false
    }

    private suspend fun askNumbers(a: Assignment, age: Long) {
        if (Parse.submission(repo.get(Queries.submission(a.id), age).data, a.team).empty) askGroups(a, age)
    }

    private suspend fun askGroups(a: Assignment, age: Long) {
        if (!session.has(Queries.GROUPS)) return
        val groups = unlessRefused { repo.get(Queries.groups(a.cmid), if (age < MINUTE) age else SETTLED) }?.let { Parse.groups(it.data) }.orEmpty()
        for (group in groups) unlessRefused { repo.get(Queries.submission(a.id, group), age) }
    }

    /** Null when Moodle does not want to tell. */
    private suspend fun <T> unlessRefused(ask: suspend () -> T): T? = try {
        ask()
    } catch (e: MoodleException) {
        if (e.refused) null else throw e
    }

    private fun tasks(list: Repo.Entry) = Parse.assignments(list.data).map { Task(it, inMemory(it)) }

    /** What Moodle says about the user's own part. For those who grade it is nothing, or the numbers of an older Moodle. */
    private inline fun first(a: Assignment, answer: (Query) -> Repo.Entry?) = answer(Queries.submission(a.id))?.let { Parse.submission(it.data, a.team) }

    /**
     * What the answers at hand say, or null when one is missing. Without the course's overview: where groups are separate, whoever
     * may see only their own is told nothing until Moodle is asked about one of them, so those answers are added up.
     */
    private inline fun state(a: Assignment, answer: (Query) -> Repo.Entry?): Submission? {
        val first = first(a, answer) ?: return null
        if (first.simple) return first
        val overview = if (overviews) answer(Queries.overview(a.courseId)) else null
        val row = overview?.let { Parse.inOverview(it.data, a.cmid) }
        if (row != null) return first.copy(grading = Parse.grading(row)?.let { if (it.total > 0) it else it.copy(total = first.grading?.total ?: 0) })
        if (first.empty && overview != null) return first
        val grading = if (!first.empty) first.grading else {
            val groups = answer(Queries.groups(a.cmid)) ?: return first.takeIf { silent(Queries.overview(a.courseId)) && silent(Queries.groups(a.cmid)) }
            Parse.groups(groups.data).map { Queries.submission(a.id, it) }.filter { !repo.refused(it) }
                .mapNotNull { Parse.submission((answer(it) ?: return null).data, a.team).grading }.reduceOrNull { x, y -> x + y }
        }
        // Without a grade to give, nothing waits for one. Moodle counts it all the same.
        return first.copy(grading = if (a.graded) grading else grading?.copy(waiting = 0))
    }

    /** Asking would bring nothing: the site does not offer it, or Moodle refused it. */
    private fun silent(query: Query) = !session.has(query.function) || repo.refused(query)

    private companion object {
        const val MINUTE = 60_000L
        const val SETTLED = 6 * 60 * MINUTE

        val Submission.empty get() = !own && grading == null

        /** The user hands it in and does not grade it: Moodle has told everything. */
        val Submission.simple get() = own && grading == null

        /** How long an answer can be used without asking again. */
        fun goodFor(t: Task, now: Long) = when {
            t.submission == null || t.work.open || t.waiting > 0 -> MINUTE
            // The class can hand in at any time, also late.
            t.work == Work.Grading && (t.due == 0L || t.due > now - 14 * 86400) -> 10 * MINUTE
            // Finished work hardly changes, and there can be a year of it.
            else -> SETTLED
        }
    }
}
