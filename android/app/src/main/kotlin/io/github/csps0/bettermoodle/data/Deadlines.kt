package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.data.TaskLoader.Companion.MINUTE
import io.github.csps0.bettermoodle.data.TaskLoader.Companion.SETTLED
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * What is due: Moodle's list of deadlines, and what that does not tell about the user's own assignments.
 *
 * Whoever got more time still has the old day in it. The new one comes from [moreTime] or, before Moodle 4.5, from the state of
 * the assignment. An assignment that has its grade although nothing was handed in stays in the list too, and only its state tells.
 * So the app asks about the state of what is late. Nothing is missing without these answers: trouble with them is not told.
 */
class Deadlines(private val repo: Repo, private val session: Session) {
    private val tasks = TaskLoader(repo, session)

    /** What can be shown at once, or null when the list is not in memory yet. */
    fun inMemory(): List<Event>? = listed()?.let { events ->
        val own = tasks.inMemory(late(events)).associateBy { it.assignment.cmid }
        events.map { e -> own[e.cmid]?.takeIf { e.own }?.let(e::with) ?: e }.sortedBy { it.time }
    }

    /** Calls [show] with what was told earlier if there is a list, then with the fresh one, and once more when the rest is known. */
    suspend fun load(force: Boolean, show: (List<Event>) -> Unit): Unit = withContext(Dispatchers.Default) {
        suspend fun tell() = inMemory()?.let { withContext(Dispatchers.Main) { show(it) } }
        val age = TaskLoader.ages(force)
        if (repo.saved(Queries.deadlines()) != null) {
            moreTime(session) { repo.saved(it)?.data }
            tasks.recall(late(listed()))
            tell()
        }
        repo.get(Queries.deadlines(), age(MINUTE))
        tell()
        moreTime(session) { q ->
            // Such a day has to be as fresh as those in the list. Which ones there are seldom changes.
            val old = if (q.function == Queries.EVENT) MINUTE else 10 * MINUTE
            if (repo.refused(q, SETTLED)) null else try { repo.get(q, age(old)).data } catch (e: MoodleException) { if (e.auth) throw e else null }
        }
        tasks.ask(late(listed()), age(10 * MINUTE))
        tell()
    }

    /** Without the states, so what is asked about does not depend on what they answer. */
    private fun listed() = repo.inMemory(Queries.deadlines())?.let { list -> Event.valid(Parse.events(list.data) + moreTime(session) { repo.inMemory(it)?.data }) }
    private fun late(events: List<Event>?) = Format.now().let { now -> events.orEmpty().filter { it.own && it.time < now && !it.done }.mapNotNull { it.cmid }.toSet() }
}

/** Where the teacher has put it off for everybody since then, that day counts. */
private fun Event.with(task: Task) = copy(time = maxOf(time, task.submission?.extensionDue ?: 0), done = done || task.work == Work.Graded)

/** The new days of whoever got more time for an assignment, as far as there is an [answer] to the questions about them. Moodle has them since 4.5. */
inline fun moreTime(session: Session, answer: (Query) -> Any?): List<Event> {
    if (session.version in 1 until 2024100700 || !session.has(Queries.OWN_EVENTS) || !session.has(Queries.EVENT)) return emptyList()
    return answer(Queries.ownEvents())?.let(Parse::moreTime).orEmpty().mapNotNull { id -> answer(Queries.event(id))?.let(Parse::newDay) }
}
