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

/**
 * Every assignment of every course with the user's own state. Moodle lists the assignments in one
 * answer but tells the state one assignment at a time. Those answers are the ones the assignment's
 * own screen uses, so handing something in there shows here too.
 *
 * Whoever grades gets numbers in place of a state. Moodle 5.1 has them for a whole course at once, and those are the right
 * ones: an older one counts a person in two groups twice, no groups that hand in together, and also for those who only look.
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

    suspend fun load(a: Assignment, force: Boolean): Submission? = withContext(Dispatchers.Default) {
        // Whoever grades may be coming back from the website, where the numbers have just changed.
        val age = if (force || saved(a)?.grading != null) 0 else MINUTE
        ask(a, age)
        if (overviews && inMemory(a)?.simple == false) askOverview(a.courseId, listOf(a), age)
        inMemory(a)
    }

    /**
     * Calls [show] with the saved list if there is a whole one, then with the fresh one. With [toGrade] it is for a screen that
     * only shows what waits for the user's grades: work that is known to be the user's own is not asked about then. That
     * would be a read for each assignment, and nothing to show for it.
     */
    suspend fun load(force: Boolean, toGrade: Boolean = false, show: (List<Task>) -> Unit): Unit = withContext(Dispatchers.Default) {
        val list = Queries.allAssignments()
        fun mayGrade(t: Task) = if (t.submission == null) !repo.everyTaskAsked else !t.submission.simple
        repo.saved(list)?.let { saved ->
            val tasks = Parse.assignments(saved.data).map { a -> Task(a, state(a) { repo.saved(it) }) }
            if (whole(tasks)) withContext(Dispatchers.Main) { show(tasks) }
            // Somebody can start to teach at any time, so the list itself is not good for ever.
            if (toGrade && !force && System.currentTimeMillis() - saved.time < SETTLED && tasks.none(::mayGrade)) return@withContext
        }
        val fresh = repo.get(list, if (force) 0 else MINUTE)
        val lines = Semaphore(5)
        val now = Format.now()
        var failure: MoodleException? = null
        suspend fun <T> all(things: Collection<T>, ask: suspend (T) -> Unit) = coroutineScope {
            things.map { thing ->
                async {
                    lines.withPermit {
                        try {
                            if (failure == null) ask(thing)
                        } catch (e: MoodleException) {
                            if (e.auth) throw e
                            // Without a connection the rest would only wait for the same failure.
                            if (e.network) failure = e
                        }
                    }
                }
            }.awaitAll()
        }
        all(Parse.assignments(fresh.data)) { a ->
            val saved = state(a) { repo.saved(it) }
            when {
                toGrade && saved?.simple == true -> Unit
                force -> ask(a, 0)
                saved == null -> ask(a, MINUTE)
                // Its numbers come with those of the course.
                overviews && !saved.simple -> ask(a, SETTLED)
                else -> ask(a, goodFor(Task(a, saved), now))
            }
        }
        if (overviews) all(tasks(fresh).filter { it.submission?.simple == false }.groupBy { it.assignment.courseId }.entries) { (course, tasks) ->
            // A new assignment is not among those of an old answer.
            val known = repo.saved(Queries.overview(course))?.data
            val whole = known != null && tasks.all { Parse.inOverview(known, it.assignment.cmid) != null }
            askOverview(course, tasks.map { it.assignment }, if (force) 0 else if (whole) tasks.minOf { goodFor(it, now) } else MINUTE)
        }
        if (failure == null) repo.everyTaskAsked = true
        tasks(fresh).let { withContext(Dispatchers.Main) { show(it) } }
        failure?.let { throw it }
    }

    private suspend fun ask(a: Assignment, age: Long) {
        val first = Parse.submission(repo.get(Queries.submission(a.id), age).data, a.team)
        if (!overviews && first.empty) askGroups(a, age)
    }

    private suspend fun askOverview(course: Long, assignments: List<Assignment>, age: Long) {
        if (unlessRefused { repo.get(Queries.overview(course), age) } != null) return
        for (a in assignments) if (unlessRefused { Parse.submission(repo.get(Queries.submission(a.id), age).data, a.team) }?.empty == true) askGroups(a, age)
    }

    private suspend fun askGroups(a: Assignment, age: Long) {
        if (!session.has("core_group_get_activity_allowed_groups")) return
        val groups = unlessRefused { repo.get(Queries.groups(a.cmid), if (age == 0L) 0 else SETTLED) }?.let { Parse.groups(it.data) }.orEmpty()
        for (group in groups) unlessRefused { repo.get(Queries.submission(a.id, group), age) }
    }

    /** Null when Moodle does not want to tell: what it told already stands. */
    private suspend fun <T> unlessRefused(ask: suspend () -> T): T? = try {
        ask()
    } catch (e: MoodleException) {
        if (e.auth || e.network) throw e else null
    }

    private fun tasks(list: Repo.Entry) = Parse.assignments(list.data).map { Task(it, inMemory(it)) }

    /**
     * What the answers at hand say. Without the course's overview: where groups are separate, whoever may see only their own
     * is told nothing until Moodle is asked about one of them, so those answers are added up.
     */
    private inline fun state(a: Assignment, answer: (Query) -> Repo.Entry?): Submission? {
        val first = answer(Queries.submission(a.id))?.let { Parse.submission(it.data, a.team) } ?: return null
        if (first.simple) return first
        val overview = if (overviews) answer(Queries.overview(a.courseId))?.let { Parse.inOverview(it.data, a.cmid) } else null
        if (overview != null) return first.copy(grading = Parse.grading(overview)?.let { if (it.total > 0) it else it.copy(total = first.grading?.total ?: 0) })
        val groups = if (first.empty) answer(Queries.groups(a.cmid))?.let { Parse.groups(it.data) }.orEmpty() else emptyList()
        val grading = first.grading ?: groups.mapNotNull { group -> answer(Queries.submission(a.id, group))?.let { Parse.submission(it.data, a.team).grading } }.reduceOrNull { x, y -> x + y }
        // Without a grade to give, nothing waits for one. Moodle counts it all the same.
        return first.copy(grading = if (a.graded) grading else grading?.copy(waiting = 0))
    }

    private companion object {
        const val MINUTE = 60_000L
        const val SETTLED = 6 * 60 * MINUTE

        val Submission.empty get() = !own && grading == null

        /** The user hands it in and does not grade it: Moodle has told everything. */
        val Submission.simple get() = own && grading == null

        /** How long an answer can be used without asking again. */
        fun goodFor(t: Task, now: Long) = when {
            t.work.open || t.waiting > 0 -> MINUTE
            // The class can hand in at any time, also late.
            t.work == Work.Grading && (t.due == 0L || t.due > now - 14 * 86400) -> 10 * MINUTE
            // Finished work hardly changes, and there can be a year of it.
            else -> SETTLED
        }
    }
}
