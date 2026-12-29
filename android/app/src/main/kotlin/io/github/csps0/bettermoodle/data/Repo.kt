package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.MoodleApi
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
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

    /** Moodle was asked about every assignment since the app started: one without a state is one it does not tell about. */
    @Volatile var everyTaskAsked = false

    fun inMemory(query: Query): Entry? = memory[query]

    suspend fun saved(query: Query): Entry? = memory[query] ?: withContext(Dispatchers.IO) {
        val file = file(query)
        runCatching { Entry(JSONTokener(file.readText()).nextValue(), file.lastModified()) }.getOrNull()
            ?.also { memory.putIfAbsent(query, it) }
    }

    /** The saved answer while it is younger than [maxAge] milliseconds, otherwise a fresh one. */
    suspend fun get(query: Query, maxAge: Long): Entry =
        saved(query)?.takeIf { System.currentTimeMillis() - it.time <= maxAge } ?: fetch(query)

    suspend fun fetch(query: Query): Entry {
        val entry = Entry(api.call(query.function, query.params), System.currentTimeMillis())
        memory[query] = entry
        withContext(Dispatchers.IO) {
            runCatching {
                dir.mkdirs()
                val tmp = File.createTempFile("answer", null, dir)
                tmp.writeText(if (entry.data is String) JSONObject.quote(entry.data) else entry.data.toString())
                tmp.renameTo(file(query))
            }
        }
        return entry
    }

    /** Marks matching answers as old: they still show, but the next look fetches again. */
    fun expire(vararg functions: String) {
        memory.keys.filter { it.function in functions }.forEach { q -> memory.computeIfPresent(q) { _, e -> Entry(e.data, 0) } }
    }

    private fun file(query: Query): File {
        val hash = MessageDigest.getInstance("SHA-256").digest(query.key.toByteArray())
        return File(dir, hash.take(16).joinToString("") { "%02x".format(it) } + ".json")
    }
}
