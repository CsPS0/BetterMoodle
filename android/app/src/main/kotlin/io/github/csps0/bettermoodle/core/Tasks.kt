package io.github.csps0.bettermoodle.core

/** Where the student stands with an assignment. */
enum class Work {
    /** Moodle did not say, for example because this is a course the user teaches. */
    Unknown,
    Todo, Draft, Reopened, HandedIn, Graded,

    /** Nothing can be handed in on Moodle, such as work done on paper. */
    Offline;

    val open get() = this == Todo || this == Draft || this == Reopened
}

/** One assignment with the user's own state, for the list of all courses. */
data class Task(val assignment: Assignment, val submission: Submission?) {
    val work = Tasks.work(assignment, submission)
    val due = Tasks.due(assignment, submission)

    fun closed(now: Long) = assignment.cutoff in 1 until now && (submission?.extensionDue ?: 0) < now
}

object Tasks {
    enum class Part(val title: String) {
        Late("Lejárt, még nincs kész"), Coming("Közelgő"), Undated("Határidő nélkül"), Later("Később nyílik meg"), Past("Kész és korábbi")
    }

    fun due(a: Assignment, s: Submission?) = s?.extensionDue?.takeIf { it > 0 } ?: a.due

    fun work(a: Assignment, s: Submission?): Work = when {
        s == null || s.status.isEmpty() -> Work.Unknown
        s.gradingStatus == "graded" || s.gradingStatus == "released" -> Work.Graded
        s.status == "submitted" -> Work.HandedIn
        a.offline -> Work.Offline
        s.status == "draft" -> Work.Draft
        s.status == "reopened" -> Work.Reopened
        else -> Work.Todo
    }

    fun part(t: Task, now: Long): Part = when {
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
                Part.Undated -> list.sortedWith(compareBy({ it.assignment.courseName }, { it.assignment.name }))
                else -> list.sortedBy { it.due }
            }
        }
    }
}
