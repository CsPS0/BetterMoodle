package io.github.csps0.bettermoodle.data

import android.app.DownloadManager
import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.os.Environment
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/**
 * Files go to Downloads/BetterMoodle through Android's own download service, so big ones finish
 * while the app is closed. This class only remembers which Moodle file each download was.
 */
class Downloads(private val context: Context, private val prefs: SharedPreferences, private val scope: CoroutineScope) {
    enum class State { Running, Done, Failed }

    data class Item(val key: String, val id: Long, val name: String, val mime: String, val state: State, val progress: Float?, val size: Long, val waiting: Boolean = false)

    var items by mutableStateOf<Map<String, Item>>(emptyMap())
        private set

    /** Downloads wait for a network that costs nothing. Those that do are let go when it is turned off. */
    var wifiOnly = false
        set(value) {
            val released = field && !value
            field = value
            if (released) release()
        }

    /** The headers of downloads that need the sign-in of the website. They are never written down. */
    private val headersOf = HashMap<String, Map<String, String>>()
    /** Since when a download has been standing, by its id. Another thread asks about them. */
    private val pendingSince = ConcurrentHashMap<Long, Long>()

    private val manager = context.getSystemService(DownloadManager::class.java)
    private var poll: Job? = null

    init {
        items = prefs.all.mapNotNull { (key, value) ->
            runCatching {
                val j = JSONObject(value as String)
                Item(key, j.getLong("id"), j.getString("name"), j.optString("mime"), State.Running, null, j.optLong("size"))
            }.getOrNull()
        }.associateBy { it.key }
        watch()
    }

    /** @param key stays the same for one version of a file, whatever its access token */
    fun start(key: String, url: String, name: String, mime: String, size: Long = 0, headers: Map<String, String> = emptyMap()) {
        if (items[key]?.state != State.Running) queue(key, url, name, mime, size, headers)
    }

    private fun queue(key: String, url: String, name: String, mime: String, size: Long, headers: Map<String, String>) {
        items[key]?.let { manager.remove(it.id) }
        headersOf[key] = headers
        val clean = cleanName(name)
        val request = DownloadManager.Request(Uri.parse(url))
            .setTitle(clean)
            .setAllowedOverMetered(!wifiOnly)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "BetterMoodle/$clean")
        headers.forEach { (k, v) -> request.addRequestHeader(k, v) }
        val id = manager.enqueue(request)
        prefs.edit { putString(key, JSONObject().put("id", id).put("name", clean).put("mime", mime).put("size", size).put("signed", headers.isNotEmpty()).toString()) }
        items = items + (key to Item(key, id, clean, mime, State.Running, null, size))
        watch()
    }

    private fun release() {
        for (item in items.values.filter { it.state == State.Running && pendingSince.containsKey(it.id) }) {
            val signed = runCatching { JSONObject(prefs.getString(item.key, null).orEmpty()).optBoolean("signed") }.getOrDefault(true)
            val headers = headersOf[item.key] ?: if (signed) continue else emptyMap() // it goes on when there is wifi
            val url = manager.query(DownloadManager.Query().setFilterById(item.id))?.use { c -> if (c.moveToFirst()) c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_URI)) else null } ?: continue
            queue(item.key, url, item.name, item.mime, item.size, headers)
        }
    }

    fun remove(key: String) {
        items[key]?.let { manager.remove(it.id) }
        forget(key)
    }

    /** Removes everything this account downloaded from the list; the files themselves stay. */
    fun forgetAll() {
        poll?.cancel()
        prefs.edit { clear() }
        items = emptyMap()
    }

    /** A content:// address other apps may open, or null when the file is gone. */
    fun uri(item: Item): Uri? = runCatching { manager.getUriForDownloadedFile(item.id) }.getOrNull()

    fun mime(item: Item): String =
        item.mime.ifEmpty { runCatching { manager.getMimeTypeForDownloadedFile(item.id) }.getOrNull() ?: "application/octet-stream" }

    private fun forget(key: String) {
        prefs.edit { remove(key) }
        items = items - key
    }

    private fun watch() {
        if (poll?.isActive == true) return
        poll = scope.launch {
            while (true) {
                val running = items.values.filter { it.state == State.Running }
                if (running.isEmpty()) break
                val updates = withContext(Dispatchers.IO) { running.associateWith(::query) }
                for ((old, new) in updates) {
                    if (items[old.key]?.id != old.id) continue // removed or restarted meanwhile
                    if (new == null) forget(old.key) else if (new != old) items = items + (old.key to new)
                }
                delay(if (items.values.any { it.state == State.Running && !it.waiting }) 500 else 4000)
            }
        }
    }

    /** The current state, or null when the user deleted the download. */
    private fun query(item: Item): Item? = manager.query(DownloadManager.Query().setFilterById(item.id))?.use { c ->
        if (!c.moveToFirst()) return null
        fun long(column: String) = c.getLong(c.getColumnIndexOrThrow(column))
        val total = long(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
        val soFar = long(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
        when (long(DownloadManager.COLUMN_STATUS).toInt()) {
            DownloadManager.STATUS_SUCCESSFUL -> {
                // Moodle reports a refused file as a JSON message with a normal status.
                val got = c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_MEDIA_TYPE)).orEmpty()
                val refused = "json" in got && "json" !in item.mime && !item.name.endsWith(".json", true)
                if (refused) item.copy(state = State.Failed) else item.copy(state = State.Done, size = soFar)
            }
            DownloadManager.STATUS_FAILED -> item.copy(state = State.Failed)
            else -> {
                // Every download is pending for a moment; one that stays so waits for wifi.
                val running = long(DownloadManager.COLUMN_STATUS).toInt() == DownloadManager.STATUS_RUNNING
                val now = System.currentTimeMillis()
                val since = if (running) now.also { pendingSince.remove(item.id) } else pendingSince.getOrPut(item.id) { now }
                item.copy(progress = if (total > 0) soFar.toFloat() / total else null, waiting = wifiOnly && now - since > 2500)
            }
        }
    }

    companion object {
        fun cleanName(name: String): String {
            val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().trimStart('.')
            if (clean.length <= 120) return clean.ifEmpty { "fajl" }
            val ext = clean.substringAfterLast('.', "").takeIf { it.length in 1..8 }?.let { ".$it" }.orEmpty()
            return clean.take(120 - ext.length) + ext
        }
    }
}
