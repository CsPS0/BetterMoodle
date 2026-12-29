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
 */
class TaskLoader(private val repo: Repo, private val session: Session) {
    /** What can be shown at once, or null when the whole list is not in memory yet. */
    fun inMemory(): List<Task>? = repo.inMemory(Queries.allAssignments())?.let(::tasks)?.takeIf(::whole)

    /** With states missing, late and finished work would trade places a moment later. */
    private fun whole(tasks: List<Task>) = repo.everyTaskAsked || tasks.none { it.submission == null }

    /** How the user stands with one assignment, for its own screen. */
    fun inMemory(a: Assignment): Submission? = state(a) { repo.inMemory(it) }
    suspend fun saved(a: Assignment): Submission? = withContext(Dispatchers.Default) { state(a) { repo.saved(it) } }

    suspend fun load(a: Assignment, force: Boolean): Submission? = withContext(Dispatchers.Default) {
        // Whoever grades may be coming back from the website, where the numbers have just changed.
        ask(a, if (force || saved(a)?.grading != null) 0 else MINUTE)
        inMemory(a)
    }

    /**
     * Calls [show] with the saved list if there is a whole one, then with the fresh one. With [toGrade] only those who grade
     * get a fresh one: for everybody else it would be a read for each assignment, and nothing to show for it.
     */
    suspend fun load(force: Boolean, toGrade: Boolean = false, show: (List<Task>) -> Unit): Unit = withContext(Dispatchers.Default) {
        val list = Queries.allAssignments()
        repo.saved(list)?.let { saved ->
            val tasks = Parse.assignments(saved.data).map { a -> Task(a, state(a) { repo.saved(it) }) }
            if (whole(tasks)) withContext(Dispatchers.Main) { show(tasks) }
            if (toGrade && tasks.any { it.submission != null } && tasks.none { it.work == Work.Grading }) return@withContext
        }
        val fresh = repo.get(list, if (force) 0 else MINUTE)
        val lines = Semaphore(5)
        val now = Format.now()
        var failure: MoodleException? = null
        coroutineScope {
            Parse.assignments(fresh.data).map { a ->
                async {
                    lines.withPermit {
                        val age = if (force) 0 else state(a) { repo.saved(it) }?.let { goodFor(Task(a, it), now) } ?: MINUTE
                        try {
                            if (failure == null) ask(a, age)
                        } catch (e: MoodleException) {
                            if (e.auth) throw e
                            // Without a connection the rest would only wait for the same failure.
                            if (e.network) failure = e
                        }
                    }
                }
            }.awaitAll()
        }
        if (failure == null) repo.everyTaskAsked = true
        tasks(fresh).let { withContext(Dispatchers.Main) { show(it) } }
        failure?.let { throw it }
    }

    private suspend fun ask(a: Assignment, age: Long) {
        val first = Parse.submission(repo.get(Queries.submission(a.id), age).data, a.team)
        if (!first.empty || !session.has("core_group_get_activity_allowed_groups")) return
        try {
            val groups = Parse.groups(repo.get(Queries.groups(a.cmid), if (age == 0L) 0 else SETTLED).data)
            for (group in groups) repo.get(Queries.submission(a.id, group), age)
        } catch (e: MoodleException) {
            // When Moodle will not tell about the groups, its first answer stands.
            if (e.auth || e.network) throw e
        }
    }

    private fun tasks(list: Repo.Entry) = Parse.assignments(list.data).map { Task(it, inMemory(it)) }

    /**
     * What the answers at hand say. Where groups are separate, whoever may see only their own is told nothing
     * until Moodle is asked about one of them, so those answers are added up.
     */
    private inline fun state(a: Assignment, answer: (Query) -> Repo.Entry?): Submission? {
        val first = answer(Queries.submission(a.id))?.let { Parse.submission(it.data, a.team) } ?: return null
        if (!first.empty) return first
        val groups = answer(Queries.groups(a.cmid))?.let { Parse.groups(it.data) }.orEmpty()
        return first.copy(grading = groups.mapNotNull { group -> answer(Queries.submission(a.id, group))?.let { Parse.submission(it.data, a.team).grading } }.reduceOrNull { x, y -> x + y })
    }

    private companion object {
        const val MINUTE = 60_000L
        const val SETTLED = 6 * 60 * MINUTE

        val Submission.empty get() = !own && grading == null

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
