package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Task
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
class TaskLoader(private val repo: Repo) {
    /** What can be shown at once, or null when nothing is in memory yet. */
    fun inMemory(): List<Task>? = repo.inMemory(Queries.allAssignments())?.let { tasks(it) { q -> repo.inMemory(q) } }

    /** Calls [show] with the saved list if there is a whole one, then with the fresh one. */
    suspend fun load(force: Boolean, show: (List<Task>) -> Unit) = withContext(Dispatchers.Default) {
        val list = Queries.allAssignments()
        repo.saved(list)?.let { saved ->
            val states = Parse.assignments(saved.data).associate { it.id to repo.saved(Queries.submission(it.id)) }
            // With states missing, late and finished work would trade places a moment later.
            if (states.values.none { it == null }) tasks(saved) { q -> repo.inMemory(q) }.let { withContext(Dispatchers.Main) { show(it) } }
        }
        val fresh = repo.get(list, if (force) 0 else MINUTE)
        val lines = Semaphore(5)
        var failure: MoodleException? = null
        coroutineScope {
            Parse.assignments(fresh.data).map { a ->
                async {
                    lines.withPermit {
                        val query = Queries.submission(a.id)
                        val saved = repo.saved(query)
                        val open = saved == null || Task(a, Parse.submission(saved.data, a.team)).work.open
                        try {
                            // Finished work hardly changes, and there can be a year of it.
                            if (failure == null) repo.get(query, if (force) 0 else if (open) MINUTE else 6 * 60 * MINUTE)
                        } catch (e: MoodleException) {
                            if (e.auth) throw e
                            // Without a connection the rest would only wait for the same failure.
                            if (e.network) failure = e
                        }
                    }
                }
            }.awaitAll()
        }
        tasks(fresh) { q -> repo.inMemory(q) }.let { withContext(Dispatchers.Main) { show(it) } }
        failure?.let { throw it }
    }

    private fun tasks(list: Repo.Entry, state: (Query) -> Repo.Entry?) = Parse.assignments(list.data).map { a ->
        Task(a, state(Queries.submission(a.id))?.let { Parse.submission(it.data, a.team) })
    }

    private companion object {
        const val MINUTE = 60_000L
    }
}
