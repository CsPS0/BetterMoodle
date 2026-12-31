package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

/**
 * One read from Moodle. [key] names its saved answer; give one when a parameter changes on its own
 * (such as "from two weeks ago"), so yesterday's answer is still found without a connection.
 */
class Query(
    val function: String,
    val params: Map<String, Any?> = emptyMap(),
    val key: String = "$function?${MoodleApi.encode(params)}",
) {
    override fun equals(other: Any?) = other is Query && other.key == key
    override fun hashCode() = key.hashCode()
}

/**
 * Reads go through here so every screen can show the last known answer at once, also without a
 * connection, and then replace it with a fresh one.
 */
class Repo(private val api: MoodleApi, private val dir: File) {
    class Entry(val data: Any, val time: Long)

    private val memory = ConcurrentHashMap<Query, Entry>()

    /** What Moodle did not want to tell, and when. Kept only while the app runs: the user can get other rights. */
    private val refusals = ConcurrentHashMap<Query, Long>()

    /** The lists of assignments that Moodle was asked about one by one since the app started: waiting for those without a state would bring nothing. */
    val askedThrough: MutableSet<Query> = ConcurrentHashMap.newKeySet()

    fun inMemory(query: Query): Entry? = memory[query]

    suspend fun saved(query: Query): Entry? = memory[query] ?: withContext(Dispatchers.IO) {
        val file = file(query)
        runCatching { Entry(JSONTokener(file.readText()).nextValue(), file.lastModified()) }.getOrNull()
            ?.also { memory.putIfAbsent(query, it) }
    }

    /** The saved answer while it is younger than [maxAge] milliseconds, otherwise a fresh one. */
    suspend fun get(query: Query, maxAge: Long): Entry =
        saved(query)?.takeIf { System.currentTimeMillis() - it.time <= maxAge } ?: fetch(query)

    /** Moodle refused this, not longer than [maxAge] milliseconds ago. */
    fun refused(query: Query, maxAge: Long = Long.MAX_VALUE) = refusals[query]?.let { System.currentTimeMillis() - it <= maxAge } == true

    suspend fun fetch(query: Query): Entry {
        val data = try {
            api.call(query.function, query.params)
        } catch (e: MoodleException) {
            if (e.refused) refusals[query] = System.currentTimeMillis()
            throw e
        }
        refusals.remove(query)
        val entry = Entry(data, System.currentTimeMillis())
        memory[query] = entry
        withContext(Dispatchers.IO) {
            runCatching {
                dir.mkdirs()
                val tmp = File.createTempFile("answer", null, dir)
                tmp.writeText(if (entry.data is String) JSONObject.quote(entry.data) else entry.data.toString())
                Files.move(tmp.toPath(), file(query).toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            }
        }
        return entry
    }

    /** Marks matching answers as old: they still show, but the next look fetches again. */
    fun expire(vararg functions: String) {
        memory.keys.filter { it.function in functions }.forEach { q -> memory.computeIfPresent(q) { _, e -> Entry(e.data, 0) } }
    }

    /** As if Moodle had never told it. */
    suspend fun forget(query: Query) {
        memory.remove(query)
        withContext(Dispatchers.IO) { file(query).delete() }
    }

    private fun file(query: Query): File {
        val hash = MessageDigest.getInstance("SHA-256").digest(query.key.toByteArray())
        return File(dir, hash.take(16).joinToString("") { "%02x".format(it) } + ".json")
    }
}

/** Null when Moodle does not want to tell. */
inline fun <T> unlessRefused(ask: () -> T): T? = try {
    ask()
} catch (e: MoodleException) {
    if (e.refused) null else throw e
}
