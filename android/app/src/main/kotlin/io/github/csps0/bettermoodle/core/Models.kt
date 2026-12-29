package io.github.csps0.bettermoodle.core

import org.json.JSONArray
import org.json.JSONObject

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
)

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
) {
    /** Only something to read on the course's page: there is nothing to open. */
    val isText get() = type == "label" || type == "subsection" && !locked
}

/** A locked one has no [modules], and [lockedReason] says what opens it. */
data class Section(val id: Long, val name: String, val summary: String, val modules: List<Module>, val locked: Boolean = false, val lockedReason: String = "")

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

data class Post(
    val id: Long, val parent: Long, val subject: String, val replySubject: String, val author: String,
    val message: String, val time: Long, val canReply: Boolean, val attachments: List<RemoteFile>,
)

data class Assignment(
    val id: Long, val cmid: Long, val name: String, val intro: String, val introFiles: List<RemoteFile>,
    val opens: Long, val due: Long, val cutoff: Long, val draftsEnabled: Boolean, val team: Boolean,
    val fileEnabled: Boolean, val textEnabled: Boolean, val maxFiles: Int, val maxBytes: Long, val types: List<String>,
    val offline: Boolean = false, val courseId: Long = 0, val courseName: String = "",
    /** Whether its works get a grade at all. */
    val graded: Boolean = true,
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

    private fun event(e: JSONObject): Event {
        val course = e.optJSONObject("course")
        val url = e.text("url") ?: e.text("viewurl")
        val module = e.text("modulename").orEmpty()
        val type = e.text("eventtype").orEmpty()
        // "<activity> is due": the date says that already. The rest Moodle says best: it opens, it is due to be graded.
        // Of an online lesson it has only half a sentence, "<activity> is scheduled for".
        val plain = type.isEmpty() || type == "due" || type == "close" || type == LESSON_BEGINS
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
            opens = type.startsWith("open") || type == LESSON_BEGINS,
        )
    }

    /** Of BigBlueButton. Moodle tells about it while the lesson is on. */
    private const val LESSON_BEGINS = "meeting_start"

    fun events(data: Any): List<Event> = data.obj().optJSONArray("events").objects().map(::event).sortedBy { it.time }

    /** Day of month to that day's events. */
    fun month(data: Any): Map<Int, List<Event>> = data.obj().optJSONArray("weeks").objects()
        .flatMap { it.optJSONArray("days").objects() }
        .associate { day -> day.optInt("mday") to day.optJSONArray("events").objects().map(::event) }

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
        }.filter { it.modules.isNotEmpty() || it.locked || Html.toText(it.summary).isNotEmpty() }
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

    fun discussions(data: Any): List<Discussion> = data.obj().optJSONArray("discussions").objects().map {
        Discussion(
            id = it.optLong("discussion"), name = it.plain("name"), author = it.plain("userfullname"),
            message = it.plain("message"), modified = it.optLong("timemodified"), replies = it.optInt("numreplies"),
            unread = it.optInt("numunread"), pinned = it.flag("pinned"), locked = it.flag("locked"),
        )
    }

    /** Oldest first, each reply after the post it answers. */
    fun posts(data: Any): List<Pair<Int, Post>> {
        val all = data.obj().optJSONArray("posts").objects().filterNot { it.flag("isdeleted") }.map {
            Post(
                id = it.optLong("id"), parent = it.optLong("parentid"), subject = it.plain("subject"),
                replySubject = it.plain("replysubject"), author = Html.toText(it.optJSONObject("author")?.text("fullname")),
                message = it.text("message").orEmpty(), time = it.optLong("timecreated"),
                canReply = it.optJSONObject("capabilities")?.flag("reply") ?: false,
                attachments = it.optJSONArray("attachments").objects().map(::attachment),
            )
        }.sortedBy { it.time }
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
            )
        }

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
            grade = Html.toText(feedback?.text("gradefordisplay")),
            feedback = feedbackPlugins.flatMap { it.optJSONArray("editorfields").objects() }
                .map { Html.toText(it.text("text")) }.filter { it.isNotEmpty() }.joinToString("\n\n"),
            feedbackFiles = files(areas(feedbackPlugins)),
            grading = root.optJSONObject("gradingsummary")?.let {
                Grading(it.optInt("participantcount"), it.optInt("submissionssubmittedcount"), it.optInt("submissionsneedgradingcount"))
            },
        )
    }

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
