package io.github.csps0.bettermoodle.core

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId

data class Course(
    val id: Long, val name: String, val shortName: String, val progress: Int?, val endDate: Long,
    val lastAccess: Long, val favourite: Boolean,
) {
    fun isPast(now: Long) = endDate in 1 until now
}

data class Event(
    val id: Long, val name: String, val module: String, val courseId: Long, val courseName: String,
    val time: Long, val overdue: Boolean, val url: String?, val cmid: Long?,
    /** Something can be done from then on: a quiz opens, a lesson begins. That is no deadline. */
    val opens: Boolean = false,
    /** Moodle's name for what the day is for, such as "due" or "close". */
    val type: String = "",
    /** Once its time is over, there is nothing to do: it has opened, Moodle takes nothing for it, or it has its grade. Before its time this can also mean "not yet". */
    val done: Boolean = opens,
) {
    /** The user is to hand it in. Its grading has a day of its own. */
    val own get() = cmid != null && module == "assign" && (type == DUE || type == EXTENSION)

    companion object {
        const val DUE = "due"
        /** More time for one student. */
        const val EXTENSION = "extension"

        /** Whoever got more time has two days for the same assignment. The later one counts, as on the website: the teacher can still put it off for everybody. */
        fun valid(all: List<Event>): List<Event> {
            val last = all.filter { it.own }.groupBy { it.cmid }.mapValues { (_, days) -> days.maxBy { it.time } }
            return all.filter { !it.own || it === last[it.cmid] }
        }

        /** What is still to come and, for whoever wants to see it, what is [late] and can still be done. */
        fun open(all: List<Event>, now: Long, late: Boolean): List<Event> = all.filter { it.time >= now || late && !it.done }
    }
}

/** A month as Moodle tells it: its events, each with the time that it takes. Its days are [shifted] where they begin at another time than the phone's. */
class CalendarMonth(val events: List<Pair<LongRange, Event>>, val shifted: Boolean) {
    companion object {
        /**
         * Day of the [month] to that day's events, the earliest first. Moodle has sorted them into days too, but into those of the time zone
         * in the user's profile: elsewhere midnight is a time of the day before. Of a shifted month [parts] holds the ones beside it too.
         */
        fun days(month: YearMonth, parts: List<CalendarMonth>, zone: ZoneId): Map<Int, List<Event>> {
            val all = parts.flatMap { it.events }.distinctBy { (_, event) -> event.id }.sortedBy { (_, event) -> event.time }
            return (1..month.lengthOfMonth()).associateWith { d ->
                val (from, to) = (0L..1L).map { month.atDay(d).plusDays(it).atStartOfDay(zone).toEpochSecond() }
                all.filter { (taken) -> taken.first < to && taken.last >= from }.map { it.second }
            }
        }
    }
}

data class RemoteFile(val name: String, val url: String, val size: Long, val mime: String, val modified: Long, val folder: String = "/") {
    val isVideo get() = mime.startsWith("video/") || name.substringAfterLast('.').lowercase() in videoExt
    val isAudio get() = mime.startsWith("audio/") || name.substringAfterLast('.').lowercase() in audioExt
    val isPlayable get() = isVideo || isAudio

    private companion object {
        val videoExt = setOf("mp4", "m4v", "webm", "mkv", "mov", "ogv")
        val audioExt = setOf("mp3", "m4a", "aac", "ogg", "wav")
    }
}

enum class Completion { None, ManualTodo, ManualDone, AutoTodo, AutoDone }

/** [inner]: it belongs to the section inside the section, whose name is a [Module] too, of the type "subsection". */
data class Module(
    val id: Long, val name: String, val type: String, val instance: Long, val url: String?,
    val description: String, val files: List<RemoteFile>, val linkUrl: String?,
    val dates: List<Pair<String, Long>>, val completion: Completion, val locked: Boolean, val lockedReason: String,
    val inner: Boolean = false,
    /** Whether it stands on the course's page. What the teacher left out there still opens from a link. */
    val listed: Boolean = true,
) {
    /** Only something to read on the course's page: there is nothing to open. */
    val isText get() = type == "label" || type == "subsection" && !locked
}

/** A locked one has no [modules], and [lockedReason] says what opens it. */
data class Section(val id: Long, val name: String, val summary: String, val modules: List<Module>, val locked: Boolean = false, val lockedReason: String = "") {
    val isEmpty get() = modules.isEmpty() && !locked && Html.toText(summary).isEmpty()
    /** As it stands on the course's page. */
    fun onPage() = copy(modules = modules.filter { it.listed })
}

data class GradeItem(val name: String, val grade: String, val range: String, val percentage: String, val feedback: String, val isTotal: Boolean)

/** [type] is Moodle's name for the kind, such as "assign_due_soon". */
data class Notification(val id: Long, val subject: String, val text: String, val time: Long, val read: Boolean, val url: String?, val type: String = "")

/** A conversation in Moodle's messages, with the number and the text of its [last] message. */
data class Talk(val id: Long, val name: String, val unread: Int, val muted: Boolean, val last: Long, val from: Long, val text: String, val time: Long)

/** An activity that was changed. The [key] is another one after every change. */
data class Change(val cmid: Long, val key: String)

data class Discussion(
    val id: Long, val name: String, val author: String, val message: String, val modified: Long,
    val replies: Int, val unread: Int, val pinned: Boolean, val locked: Boolean,
)

/** So many of a forum's topics that they fit in one answer, and whether [more] can follow. */
class Discussions(val list: List<Discussion>, val more: Boolean) {
    companion object {
        const val PAGE = 50
    }
}

data class Post(
    val id: Long, val parent: Long, val subject: String, val replySubject: String, val author: String,
    val message: String, val time: Long, val canReply: Boolean, val attachments: List<RemoteFile>,
    val authorId: Long = 0,
    /** Only its author, those who teach and the one who is answered can see it. */
    val private: Boolean = false,
) {
    companion object {
        /** The number of the last answer that the [user] has given to the post [to], or 0. A later one has a higher number. */
        fun lastAnswer(posts: List<Post>, to: Long, user: Long): Long = posts.filter { it.parent == to && it.authorId == user }.maxOfOrNull { it.id } ?: 0
    }
}

data class Assignment(
    val id: Long, val cmid: Long, val name: String, val intro: String, val introFiles: List<RemoteFile>,
    val opens: Long, val due: Long, val cutoff: Long, val draftsEnabled: Boolean, val team: Boolean,
    val fileEnabled: Boolean, val textEnabled: Boolean, val maxFiles: Int, val maxBytes: Long, val types: List<String>,
    val offline: Boolean = false, val courseId: Long = 0, val courseName: String = "",
    /** Whether its works get a grade at all. */
    val graded: Boolean = true,
    /** There is more to it than the app can do. Of a time limit only the website lets the clock run. */
    val onSiteOnly: Boolean = false,
    /** What the user agrees to by handing in. */
    val statement: String = "",
)

/** What Moodle tells those who grade an assignment. Where groups hand in together, it counts groups. */
data class Grading(val total: Int, val submitted: Int, val waiting: Int) {
    operator fun plus(other: Grading) = Grading(total + other.total, submitted + other.submitted, waiting + other.waiting)
}

/** How the user stands with an assignment: a [status] if they can hand it in, and [grading] if they grade it. */
data class Submission(
    val status: String, val gradingStatus: String, val extensionDue: Long, val canEdit: Boolean, val locked: Boolean,
    val files: List<RemoteFile>, val text: String, val grade: String, val feedback: String, val feedbackFiles: List<RemoteFile>,
    val grading: Grading? = null,
) {
    /** Whether the user hands in here. Somebody can teach one course and learn in another, so each assignment says it for itself. */
    val own get() = status.isNotEmpty()
}

/** [type]: file, link, drive, youtube, vimeo, or something only the website can play. */
data class Playback(val type: String, val url: String, val providerId: String, val file: RemoteFile?, val audio: Boolean, val hls: Boolean = false)

object Parse {
    private fun Any?.obj() = this as? JSONObject ?: JSONObject()
    private fun JSONObject.plain(key: String) = Html.toText(text(key))

    fun courses(data: Any): List<Course> = (data as? JSONArray).objects().map {
        Course(
            id = it.optLong("id"), name = it.plain("fullname"), shortName = it.plain("shortname"),
            progress = if (it.isNull("progress")) null else it.optDouble("progress").toInt(),
            endDate = it.optLong("enddate"), lastAccess = it.optLong("lastaccess"), favourite = it.flag("isfavourite"),
        )
    }.sortedWith(compareByDescending<Course> { it.favourite }.thenByDescending { it.lastAccess })

    /** The teachers by name, each with the numbers of their courses. */
    fun people(data: Any): Map<String, List<Long>> = data.obj().optJSONArray("courses").objects()
        .flatMap { course -> course.optJSONArray("contacts").objects().map { it.plain("fullname") to course.optLong("id") } }
        .filter { it.first.isNotEmpty() }.groupBy({ it.first }, { it.second })

    private fun event(e: JSONObject): Event = event(e, false)

    /** [short]: only the name of the activity. */
    private fun event(e: JSONObject, short: Boolean): Event {
        val course = e.optJSONObject("course")
        val url = e.text("url") ?: e.text("viewurl")
        val module = e.text("modulename").orEmpty()
        val type = e.text("eventtype").orEmpty()
        // "<activity> is due": the date says that already. The rest Moodle says best: it opens, it is due to be graded.
        // Of an online lesson it has only half a sentence, "<activity> is scheduled for".
        val plain = short || type.isEmpty() || type == Event.DUE || type == "close" || type == LESSON_BEGINS
        val opens = type.startsWith("open") || type == LESSON_BEGINS
        val action = e.optJSONObject("action")
        return Event(
            id = e.optLong("id"),
            name = Html.toText(e.text("activityname").takeIf { plain } ?: e.text("name")),
            module = module,
            courseId = course?.optLong("id") ?: 0,
            courseName = Html.toText(course?.text("fullname")),
            time = e.optLong("timesort").takeIf { it > 0 } ?: e.optLong("timestart"),
            overdue = e.flag("overdue"),
            url = url,
            cmid = if (module.isEmpty()) null else Site.query(url, "id")?.toLongOrNull(),
            opens = opens,
            type = type,
            done = opens || action?.flag("actionable", true) == false || type == "gradingdue" && action?.optInt("itemcount", 1) == 0,
        )
    }

    /** The new day of whoever got more time, asked for by its number. It stays when the work is handed in: then Moodle has nothing to do for it. */
    fun newDay(data: Any): Event? = data.obj().optJSONObject("event")?.takeIf { it.optJSONObject("action") != null }?.let { event(it, short = true) }

    /** The numbers of those among the user's own events that give them more time. The rest about them is not here. */
    fun moreTime(data: Any): List<Long> = data.obj().optJSONArray("events").objects().filter { it.text("eventtype") == Event.EXTENSION }.map { it.optLong("id") }

    /** Of BigBlueButton. Moodle tells about it while the lesson is on. */
    private const val LESSON_BEGINS = "meeting_start"

    fun events(data: Any): List<Event> = data.obj().optJSONArray("events").objects().map(::event).sortedBy { it.time }

    fun month(data: Any, zone: ZoneId): CalendarMonth {
        val days = data.obj().optJSONArray("weeks").objects().flatMap { it.optJSONArray("days").objects() }
        val events = days.flatMap { it.optJSONArray("events").objects() }.map { e ->
            val start = e.optLong("timestart")
            start..start + e.optLong("timeduration") to event(e)
        }
        return CalendarMonth(events, shifted = days.any { !beginsHere(it, zone) })
    }

    private fun beginsHere(day: JSONObject, zone: ZoneId): Boolean {
        val time = day.optLong("timestamp").takeIf { it > 0 } ?: return true
        val date = Instant.ofEpochSecond(time).atZone(zone).toLocalDate()
        return date.dayOfMonth == day.optInt("mday") && date.atStartOfDay(zone).toEpochSecond() == time
    }

    fun file(f: JSONObject) = RemoteFile(
        name = f.optString("filename"), url = f.optString("fileurl"), size = f.optLong("filesize"),
        mime = f.text("mimetype").orEmpty(), modified = f.optLong("timemodified"), folder = f.text("filepath") ?: "/",
    )

    /**
     * A section inside a section comes at the end of Moodle's answer, and where it belongs there is a row that leads nowhere: here its
     * description and activities follow that row. Of a locked one Moodle sends no activities, and the row says what opens it.
     */
    fun sections(data: Any): List<Section> {
        val all = (data as? JSONArray).objects().map { s -> s to s.optJSONArray("modules").objects().mapNotNull(::module) }
        val rows = all.flatMap { it.second }.filter { it.type == "subsection" }.map { it.instance }
        val (inside, own) = all.partition { (s) -> s.text("component") == "mod_subsection" && s.optLong("itemid") in rows }
        fun withInside(m: Module): List<Module> {
            val (section, modules) = inside.firstOrNull { (s) -> m.type == "subsection" && s.optLong("itemid") == m.instance } ?: return listOf(m)
            return listOf(m.copy(description = section.text("summary").orEmpty())) + modules.map { it.copy(inner = true) }
        }
        return own.map { (s, modules) ->
            Section(s.optLong("id"), s.plain("name"), s.text("summary").orEmpty(), modules.flatMap(::withInside), !s.flag("uservisible", true), s.plain("availabilityinfo"))
        }.filterNot { it.isEmpty }
    }

    private fun module(m: JSONObject): Module? {
        val userVisible = m.flag("uservisible", true)
        if (m.optInt("visible", 1) == 0 && !userVisible) return null
        val contents = m.optJSONArray("contents").objects()
        val state = m.optJSONObject("completiondata")?.optInt("state") ?: 0
        val done = state == 1 || state == 2
        return Module(
            id = m.optLong("id"), name = m.plain("name"), type = m.optString("modname"), instance = m.optLong("instance"),
            url = m.text("url"), description = m.text("description").orEmpty(),
            files = contents.filter { it.optString("type") == "file" }.map(::file),
            linkUrl = contents.firstOrNull { it.optString("type") == "url" }?.text("fileurl"),
            dates = m.optJSONArray("dates").objects().map { it.plain("label") to it.optLong("timestamp") },
            completion = when (m.optInt("completion")) {
                1 -> if (done) Completion.ManualDone else Completion.ManualTodo
                2 -> if (done) Completion.AutoDone else Completion.AutoTodo
                else -> Completion.None
            },
            locked = !userVisible, lockedReason = m.plain("availabilityinfo"),
            // Moodle tells the conditions only to those who may change the course, and shows them everything on its page.
            listed = m.optInt("visibleoncoursepage", 1) != 0 || m.has("availability"),
        )
    }

    fun courseGrades(data: Any): Map<Long, String> = data.obj().optJSONArray("grades").objects()
        .associate { it.optLong("courseid") to it.plain("grade") }

    fun gradeItems(data: Any): List<GradeItem> =
        data.obj().optJSONArray("usergrades").objects().firstOrNull()?.optJSONArray("gradeitems").objects().map {
            val type = it.optString("itemtype")
            val total = type == "course" || type == "category"
            GradeItem(
                name = it.plain("itemname").ifEmpty { if (type == "course") tr("Kurzus összesen") else tr("Kategória összesen") },
                grade = it.plain("gradeformatted"), range = it.plain("rangeformatted"),
                percentage = it.plain("percentageformatted"), feedback = it.plain("feedback"), isTotal = total,
            )
        }

    fun notifications(data: Any): List<Notification> = data.obj().optJSONArray("notifications").objects().map {
        Notification(
            id = it.optLong("id"), subject = it.plain("subject"),
            text = Html.toText(it.text("fullmessagehtml") ?: it.text("text") ?: it.text("smallmessage")),
            time = it.optLong("timecreated"), read = it.flag("read"), url = it.text("contexturl"), type = it.text("eventtype").orEmpty(),
        )
    }

    fun talks(data: Any): List<Talk> = data.obj().optJSONArray("conversations").objects().mapNotNull { c ->
        val last = c.optJSONArray("messages").objects().maxByOrNull { it.optLong("id") } ?: return@mapNotNull null
        Talk(
            id = c.optLong("id"), name = c.plain("name").ifEmpty { Html.toText(c.optJSONArray("members").objects().firstOrNull()?.text("fullname")) },
            unread = c.optInt("unreadcount"), muted = c.flag("ismuted"), last = last.optLong("id"), from = last.optLong("useridfrom"), text = last.plain("text"), time = last.optLong("timecreated"),
        )
    }

    fun changes(data: Any): List<Change> = data.obj().optJSONArray("instances").objects().filter { it.optString("contextlevel") == "module" }
        .map { Change(it.optLong("id"), "${it.optLong("id")} ${it.opt("updates").toString().hashCode()}") }

    fun discussions(data: Any): Discussions {
        val list = data.obj().optJSONArray("discussions").objects().map {
            Discussion(
                id = it.optLong("discussion"), name = it.plain("name"), author = it.plain("userfullname"),
                message = it.plain("message"), modified = it.optLong("timemodified"), replies = it.optInt("numreplies"),
                unread = it.optInt("numunread"), pinned = it.flag("pinned"), locked = it.flag("locked"),
            )
        }
        // Those that the user must not see are missing, and there is a warning about each.
        return Discussions(list, list.size + (data.obj().optJSONArray("warnings")?.length() ?: 0) >= Discussions.PAGE)
    }

    /**
     * Oldest first, each reply after the post it answers. Of one that the user may not read, Moodle does not say when it was
     * written, only when it was last changed.
     */
    fun posts(data: Any): List<Pair<Int, Post>> {
        fun time(p: JSONObject) = p.optLong("timecreated").takeIf { it > 0 } ?: p.optLong("timemodified")
        val all = data.obj().optJSONArray("posts").objects().filterNot { it.flag("isdeleted") }.sortedWith(compareBy(::time, { it.optLong("id") })).map {
            Post(
                id = it.optLong("id"), parent = it.optLong("parentid"), subject = it.plain("subject"),
                replySubject = it.plain("replysubject"), author = Html.toText(it.optJSONObject("author")?.text("fullname")),
                message = it.text("message").orEmpty(), time = it.optLong("timecreated"),
                canReply = it.optJSONObject("capabilities")?.flag("reply") ?: false,
                attachments = it.optJSONArray("attachments").objects().map(::attachment),
                authorId = it.optJSONObject("author")?.optLong("id") ?: 0, private = it.flag("isprivatereply"),
            )
        }
        val ids = all.map { it.id }.toSet()
        val children = all.groupBy { if (it.parent in ids) it.parent else 0L }
        val out = mutableListOf<Pair<Int, Post>>()
        fun walk(parent: Long, depth: Int) {
            for (p in children[parent].orEmpty()) {
                out += depth to p
                walk(p.id, depth + 1)
            }
        }
        walk(0, 0)
        return out
    }

    // Forum attachments use a different exporter: url instead of fileurl.
    private fun attachment(f: JSONObject) = file(f).let { if (it.url.isEmpty()) it.copy(url = f.optString("url")) else it }

    fun assignments(data: Any): List<Assignment> = data.obj().optJSONArray("courses").objects()
        .flatMap { course -> course.optJSONArray("assignments").objects().map { course to it } }.map { (course, a) ->
            val configs = a.optJSONArray("configs").objects()
            fun config(plugin: String, name: String) = configs.firstOrNull {
                it.optString("plugin") == plugin && it.optString("subtype") == "assignsubmission" && it.optString("name") == name
            }?.text("value")
            Assignment(
                id = a.optLong("id"), cmid = a.optLong("cmid"), name = a.plain("name"), intro = a.text("intro").orEmpty(),
                introFiles = a.optJSONArray("introattachments").objects().map(::file),
                opens = a.optLong("allowsubmissionsfromdate"), due = a.optLong("duedate"), cutoff = a.optLong("cutoffdate"),
                draftsEnabled = a.flag("submissiondrafts"), team = a.flag("teamsubmission"),
                fileEnabled = config("file", "enabled") == "1", textEnabled = config("onlinetext", "enabled") == "1",
                maxFiles = config("file", "maxfilesubmissions")?.toIntOrNull() ?: 0,
                maxBytes = config("file", "maxsubmissionsizebytes")?.toLongOrNull() ?: 0,
                types = config("file", "filetypeslist").orEmpty().split(Regex("[,;\\s]+")).filter { it.isNotEmpty() },
                offline = a.flag("nosubmissions"), courseId = course.optLong("id"), courseName = course.plain("fullname"),
                graded = a.optDouble("grade", 100.0) != 0.0, // points, or a scale's number below zero
                onSiteOnly = a.optLong("timelimit") > 0 || configs.map { it.optString("plugin") }.any { it !in ANSWERS && config(it, "enabled") == "1" },
                statement = if (a.flag("requiresubmissionstatement")) a.plain("submissionstatement") else "",
            )
        }

    /** The kinds of answers that the app knows. Comments are only written about one. */
    private val ANSWERS = setOf("file", "onlinetext", "comments")

    fun submission(data: Any, team: Boolean): Submission {
        val root = data.obj()
        val last = root.optJSONObject("lastattempt") ?: JSONObject()
        val own = last.optJSONObject("submission")
        val group = last.optJSONObject("teamsubmission")
        val sub = (if (team) group ?: own else own ?: group) ?: JSONObject()
        val plugins = sub.optJSONArray("plugins").objects()
        val feedback = root.optJSONObject("feedback")
        val feedbackPlugins = feedback?.optJSONArray("plugins").objects()
        fun areas(p: List<JSONObject>) = p.flatMap { it.optJSONArray("fileareas").objects() }
        fun files(areas: List<JSONObject>) = areas.flatMap { it.optJSONArray("files").objects() }.map(::file)
        return Submission(
            // Without an attempt to report on, the user is not a student here.
            status = sub.text("status") ?: if (root.has("lastattempt")) "new" else "", gradingStatus = last.text("gradingstatus").orEmpty(),
            extensionDue = last.optLong("extensionduedate"), canEdit = last.flag("canedit"), locked = last.flag("locked"),
            files = files(areas(plugins.filter { it.optString("type") == "file" }).filter { it.optString("area") == "submission_files" }),
            text = plugins.firstOrNull { it.optString("type") == "onlinetext" }
                ?.optJSONArray("editorfields").objects().firstOrNull()?.text("text").orEmpty(),
            grade = Html.toText(feedback?.text("gradefordisplay")?.let(::withoutRubric)),
            feedback = feedbackPlugins.flatMap { it.optJSONArray("editorfields").objects() }
                .map { Html.toText(it.text("text")) }.filter { it.isNotEmpty() }.joinToString("\n\n"),
            feedbackFiles = files(areas(feedbackPlugins)),
            grading = root.optJSONObject("gradingsummary")?.let {
                Grading(it.optInt("participantcount"), it.optInt("submissionssubmittedcount"), it.optInt("submissionsneedgradingcount"))
            },
        )
    }

    /** Up to Moodle 3.11 the whole table of a rubric or a marking guide stands before the grade. */
    private fun withoutRubric(grade: String) = if (rubric.containsMatchIn(grade)) grade.substringAfterLast("</div>") else grade
    private val rubric = Regex("class=\"[^\"]*\\badvancedgrade\\b")

    /** What a course's overview says about one of its activities, or null when it does not know it. */
    fun inOverview(data: Any, cmid: Long): JSONObject? = data.obj().optJSONArray("activities").objects().firstOrNull { it.optLong("cmid") == cmid }

    /**
     * The numbers of an assignment in a course's overview, or null when the user does not grade it. They are right where those of
     * the assignment's own answer are not: everybody counts once, groups that hand in together count too, and whoever may only
     * look gets none. The extension reads the same (taught() in tasks.js).
     */
    fun grading(overview: JSONObject): Grading? {
        val items = overview.optJSONArray("items").objects().associateBy { it.optString("key") }
        val works = items["submissions"]?.text("contentjson")?.let { runCatching { JSONObject(it) }.getOrNull() }
        if (works == null || works.isNull("value") || overview.flag("haserror")) return null
        val submitted = works.optInt("value")
        // All of them stand only in Moodle's sentence: "20, összesen 22" or "20 of 22".
        val numbers = Regex("\\d+").findAll(works.plain("content")).mapNotNull { it.value.toIntOrNull() }.toMutableList()
        val total = if (numbers.remove(submitted)) numbers.singleOrNull()?.takeIf { it >= submitted } else null
        return Grading(total ?: 0, submitted, items["actions"]?.optInt("alertcount") ?: 0)
    }

    /** The numbers of the groups that the user may see in one activity. */
    fun groups(data: Any): List<Long> = data.obj().optJSONArray("groups").objects().map { it.optLong("id") }

    fun playback(data: Any): Playback {
        val c = data.obj().optJSONObject("content") ?: JSONObject()
        val url = c.text("fileurl").orEmpty()
        val type = c.optString("type")
        val id = c.text("providerid") ?: Regex("/file/d/([\\w-]+)").find(url)?.groupValues?.get(1).orEmpty()
        return Playback(
            type, url, id,
            file = if (type == "file") file(c).let { if (it.name.isEmpty()) it.copy(name = "video.mp4") else it } else null,
            audio = c.flag("isaudio"), hls = c.flag("ishls"),
        )
    }
}
