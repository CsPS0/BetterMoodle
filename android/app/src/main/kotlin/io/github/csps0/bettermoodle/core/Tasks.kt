package io.github.csps0.bettermoodle.core

/** Where the user stands with an assignment. */
enum class Work {
    /** Moodle did not answer. */
    Unknown,

    /** Others hand it in, and the user grades it. */
    Grading,

    /** Neither to hand in nor to grade: the user only looks at the course, or is in none of its separate groups. */
    None,
    Todo, Draft, Reopened, HandedIn, Graded,

    /** Nothing can be handed in on Moodle, such as work done on paper. */
    Offline;

    val open get() = this == Todo || this == Draft || this == Reopened
}

/** One assignment with the user's own state, for the list of all courses. */
data class Task(val assignment: Assignment, val submission: Submission?) {
    val work = Tasks.work(assignment, submission)
    val due = Tasks.due(assignment, submission)

    /** The works that have no grade yet, for those who grade. */
    val waiting get() = submission?.grading?.waiting ?: 0

    fun closed(now: Long) = assignment.cutoff in 1 until now && (submission?.extensionDue ?: 0) < now
}

object Tasks {
    enum class Part(val title: String) {
        Grading("Javításra vár"), Late("Lejárt, még nincs kész"), Coming("Közelgő"), Undated("Határidő nélkül"), Later("Később nyílik meg"), Past("Kész és korábbi")
    }

    /** With more time it is the later of the two days: the teacher can have put it off for everybody after that. */
    fun due(a: Assignment, s: Submission?) = maxOf(a.due, s?.extensionDue ?: 0)

    fun work(a: Assignment, s: Submission?): Work = when {
        s == null -> Work.Unknown
        s.grading != null -> Work.Grading
        !s.own -> Work.None
        s.gradingStatus == "graded" || s.gradingStatus == "released" -> Work.Graded
        s.status == "submitted" -> Work.HandedIn
        a.offline -> Work.Offline
        s.status == "draft" -> Work.Draft
        s.status == "reopened" -> Work.Reopened
        else -> Work.Todo
    }

    /** What came in, for those who grade: "20 / 22 beadva". The extension has the same rules and words for them (tasks.js). */
    fun handedIn(a: Assignment, g: Grading) = when {
        a.offline -> tr("Nem itt kell beadni")
        g.total > 0 -> tr("{1} / {2} beadva", g.submitted, g.total)
        else -> tr("{1} beadva", g.submitted)
    }

    /** Whether the user has something to do with it: hand it in, or grade it. Whoever grades waits for the rest. */
    fun open(t: Task, now: Long) = when (t.work) {
        Work.Grading -> t.waiting > 0
        Work.None -> false
        else -> part(t, now) != Part.Past
    }

    fun part(t: Task, now: Long): Part = when {
        t.waiting > 0 -> Part.Grading
        t.work == Work.HandedIn || t.work == Work.Graded -> Part.Past
        t.closed(now) -> Part.Past
        t.assignment.opens > now -> Part.Later
        t.due == 0L -> Part.Undated
        t.due >= now -> Part.Coming
        // With nothing to hand in, or an unknown state, nothing can be said to be missing.
        else -> if (t.work.open) Part.Late else Part.Past
    }

    /** What still needs doing comes first, soonest first; what is over follows, newest first. */
    fun parts(tasks: List<Task>, now: Long): List<Pair<Part, List<Task>>> {
        val by = tasks.groupBy { part(it, now) }
        return Part.entries.mapNotNull { part ->
            val list = by[part] ?: return@mapNotNull null
            part to when (part) {
                Part.Past -> list.sortedByDescending { if (it.due > 0) it.due else it.assignment.opens }
                Part.Later -> list.sortedBy { it.assignment.opens }
                Part.Grading -> list.sortedBy { if (it.due > 0) it.due else Long.MAX_VALUE }
                Part.Undated -> list.sortedWith(compareBy({ it.assignment.courseName }, { it.assignment.name }))
                else -> list.sortedBy { it.due }
            }
        }
    }
}
