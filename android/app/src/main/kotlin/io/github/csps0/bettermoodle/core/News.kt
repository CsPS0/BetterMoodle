package io.github.csps0.bettermoodle.core

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs

/** What the phone may notify about. [id] is the name of the channel in Android and in the settings. */
enum class Topic(val id: String, val label: String, val about: String) {
    Soon("soon", "Közelgő határidők", "Emlékeztető, mielőtt valami lejár."),
    Dates("dates", "Új és módosult határidők", "Ha kapsz egy feladatot, vagy áttették máskorra."),
    Grades("grades", "Jegyek", "Ha változik az eredményed egy kurzusban."),
    Material("material", "Új tananyag", "Ha egy kurzusba felkerült valami, vagy átírták."),
    Messages("messages", "Üzenetek", "Amit a Moodle-ban írnak neked."),
    Bell("bell", "A Moodle értesítései", "Amit a Moodle a harangnál mutat."),
    Update("update", "Új változat", "Ha megjelent egy újabb BetterMoodle."),
}

/**
 * One notification. [id] is the same for the same thing, so a newer one takes its place. [to] is a page of the app or an
 * address on the Moodle site. It has no use after [until].
 */
data class Notice(
    val topic: Topic, val id: String, val title: String, val text: String, val to: String,
    val courseId: Long = 0, val course: String = "", val time: Long = 0, val until: Long = 0,
)

/** A deadline as it was last seen. [told]: how many hours before it the last reminder came. [longer]: it is the new day of whoever got more time. */
data class Due(
    val name: String, val courseId: Long, val course: String, val time: Long, val to: String, val cmid: Long,
    val open: Boolean = true, val told: Int = NEVER, val longer: Boolean = false,
) {
    companion object { const val NEVER = Int.MAX_VALUE }
}

/**
 * What the app knew when it last looked at Moodle, and from that what is new. A part that is null has not been looked at
 * yet: the first look only learns, or everything there is would come at once. data/Watch.kt does the looking.
 */
class News(val whose: String) {
    private var bell: Long? = null
    private var message: Long? = null
    private var grades: Map<Long, String>? = null
    private var dues: Map<Long, Due>? = null
    /** The list of deadlines is only so long. What comes after its end was never seen, so it is not new when it moves up. */
    private var end = Long.MAX_VALUE
    /** When the courses were last asked for changes, and what they answered. */
    var material: Long? = null
        private set
    private var changes = emptySet<String>()
    private val looked = mutableMapOf<String, Long>()
    /** The sign-in that Moodle refused. */
    var refused = 0

    /** Notifications about these are out of date. */
    val over = mutableListOf<Pair<Topic, String>>()

    fun isTime(part: String, now: Long, every: Long) = now - (looked[part] ?: 0) >= every || (looked[part] ?: 0) > now
    fun lookedAt(part: String, now: Long) { looked[part] = now }

    /** It is off now. When it is on again, it learns first. */
    fun forget(topic: Topic) {
        when (topic) {
            Topic.Bell -> bell = null
            Topic.Messages -> message = null
            Topic.Grades -> grades = null
            Topic.Material -> { material = null; changes = emptySet() }
            else -> return
        }
        looked.remove(topic.id)
    }
    fun forgetDates() { dues = null; end = Long.MAX_VALUE; looked.remove("dates") }

    /** [reminds]: the app has its own reminders, so Moodle's would say the same again. */
    fun bell(list: List<Notification>, gone: (Long) -> Boolean, reminds: Boolean): List<Notice> {
        val last = bell
        bell = maxOf(last ?: 0, list.maxOfOrNull { it.id } ?: 0)
        list.filter { it.read || gone(it.id) }.forEach { over += Topic.Bell to "${it.id}" }
        if (last == null) return emptyList()
        return list.filter { it.id > last && !it.read && !gone(it.id) && !(reminds && it.type in REMINDERS) }
            .map { Notice(Topic.Bell, "${it.id}", it.subject, it.text, it.url ?: "notifications", time = it.time) }
    }

    /** The user has seen the list in the app. */
    fun sawBell(newest: Long) { bell = maxOf(bell ?: 0, newest) }

    fun messages(list: List<Talk>, me: Long, site: String): List<Notice> {
        val last = message
        message = maxOf(last ?: 0, list.maxOfOrNull { it.last } ?: 0)
        list.filter { it.unread == 0 }.forEach { over += Topic.Messages to "${it.id}" }
        if (last == null) return emptyList()
        return list.filter { it.last > last && it.unread > 0 && !it.muted && it.from != me }
            .map { Notice(Topic.Messages, "${it.id}", it.name.ifEmpty { tr("Új üzenet") }, it.text, "$site/message/index.php?convid=${it.id}", time = it.time) }
    }

    /** The courses with another total than before. One that the user has just joined is not among them. */
    fun changed(totals: Map<Long, String>): List<Long> {
        val before = grades ?: return emptyList()
        return totals.filter { (id, grade) -> grade.any(Char::isDigit) && before[id].let { it != null && it != grade } }.keys.toList()
    }
    fun sawGrades(totals: Map<Long, String>) { grades = totals }

    /**
     * [cut]: there is more than Moodle has [sent]. [longer]: the new days of whoever got more time, all of them. They are not in that list. Null
     * when Moodle could not tell them now: then those that are known stay.
     */
    fun dates(sent: List<Event>, cut: Boolean, now: Long, longer: List<Event>? = emptyList()): List<Notice> {
        val before = dues
        val reach = if (cut) sent.maxOf { it.time } else Long.MAX_VALUE
        val own = longer ?: before.orEmpty().filterValues { it.longer && it.open }.map { (id, due) -> due.event(id) }
        val events = Event.valid(sent + own).filterNot { it.opens }
        val notices = mutableListOf<Notice>()
        val next = before.orEmpty().filter { (_, due) -> due.time > now - KEPT }
            .mapValues { (id, due) -> if (due.time > reach && !due.longer) due else due.copy(open = events.any { it.id == id }) }.toMutableMap()
        for (e in events) {
            val old = before?.get(e.id)
            val moved = old != null && abs(old.time - e.time) >= 60
            val to = if (e.cmid != null) "module/${e.courseId}/${e.cmid}" else e.url.orEmpty()
            val due = Due(e.name, e.courseId, e.courseName, e.time, to, e.cmid ?: 0, told = if (old == null || moved) Due.NEVER else old.told, longer = e.type == Event.EXTENSION)
            next[e.id] = due
            if (before == null || due.time <= now) continue
            if (old == null && (due.time < end || due.longer)) notices += due.notice(Topic.Dates, e.id, tr("Új határidő: {1}", due.name))
            if (moved) notices += due.notice(Topic.Dates, e.id, tr("Módosult a határidő: {1}", due.name))
        }
        next.forEach { (id, due) -> if (!due.open) over += Topic.Soon to "$id" }
        dues = next
        end = reach
        return notices
    }

    /** The deadlines that are now one of [hours] away and still open. Each such time comes once. */
    fun reminders(hours: List<Int>, now: Long): List<Notice> {
        val notices = mutableListOf<Notice>()
        dues = dues?.mapValues { (id, due) ->
            val reached = hours.filter { due.waits(it, now) && due.time - it * 3600L <= now }.minOrNull() ?: return@mapValues due
            notices += due.notice(Topic.Soon, id, due.name).copy(until = due.time)
            due.copy(told = reached)
        }
        return notices.sortedBy { it.until }
    }

    /** When the next reminder is to come. */
    fun nextReminder(hours: List<Int>, now: Long): Long? =
        dues.orEmpty().values.flatMap { due -> hours.filter { due.waits(it, now) }.map { due.time - it * 3600L } }.minOrNull()

    private fun Due.event(id: Long) = Event(id, name, "assign", courseId, course, time, false, null, cmid, type = Event.EXTENSION)
    private fun Due.waits(hours: Int, now: Long) = open && time > now && hours < told
    private fun Due.notice(topic: Topic, id: Long, title: String) =
        Notice(topic, "$id", title, tr("Határidő: {1}", "${Format.plainDay(Format.date(time))}, ${Format.time(time)}"), to, courseId, course)

    /** The activities that changed, by course. One with a deadline is not among them: that is told by itself. */
    fun changedMaterial(answers: Map<Long, List<Change>>): Map<Long, Set<Long>> {
        val told = dues.orEmpty().values.map { it.cmid }.toSet()
        return answers.mapValues { (_, list) -> list.filter { it.key !in changes && it.cmid !in told }.map { it.cmid }.toSet() }.filterValues { it.isNotEmpty() }
    }
    fun sawMaterial(answers: Map<Long, List<Change>>, asked: Long) {
        material = asked
        changes = answers.values.flatten().map { it.key }.toSet()
    }

    fun json(): JSONObject = JSONObject().put("whose", whose).put("bell", bell).put("message", message).put("end", end).put("material", material).put("refused", refused).apply {
        grades?.let { put("grades", JSONObject().apply { for ((id, grade) in it) put("$id", grade) }) }
        dues?.let { all ->
            put("dues", JSONArray(all.map { (id, d) ->
                JSONObject().put("id", id).put("name", d.name).put("courseId", d.courseId).put("course", d.course).put("time", d.time).put("to", d.to).put("cmid", d.cmid).put("open", d.open).put("told", d.told).put("longer", d.longer)
            }))
        }
        put("changes", JSONArray(changes))
        put("looked", JSONObject().apply { for ((part, time) in looked) put(part, time) })
    }

    companion object {
        /** A deadline that has passed is remembered this long: it may come back when a teacher opens it again. */
        private const val KEPT = 60 * 86400L
        /** Moodle's own reminders, by the name of the kind (db/messages.php of mod_assign). */
        private val REMINDERS = setOf("assign_due_soon", "assign_due_digest")

        fun from(json: JSONObject) = News(json.optString("whose")).apply {
            fun time(key: String) = if (json.has(key) && !json.isNull(key)) json.optLong(key) else null
            bell = time("bell")
            message = time("message")
            material = time("material")
            end = json.optLong("end", Long.MAX_VALUE)
            refused = json.optInt("refused")
            grades = json.optJSONObject("grades")?.let { all -> all.keys().asSequence().associate { it.toLong() to all.optString(it) } }
            dues = json.optJSONArray("dues")?.objects()?.associate { d ->
                d.optLong("id") to Due(d.optString("name"), d.optLong("courseId"), d.optString("course"), d.optLong("time"), d.optString("to"), d.optLong("cmid"), d.optBoolean("open"), d.optInt("told", Due.NEVER), d.optBoolean("longer"))
            }
            changes = json.optJSONArray("changes").let { all -> List(all?.length() ?: 0) { all!!.optString(it) } }.toSet()
            json.optJSONObject("looked")?.let { all -> all.keys().forEach { looked[it] = all.optLong(it) } }
        }
    }
}
