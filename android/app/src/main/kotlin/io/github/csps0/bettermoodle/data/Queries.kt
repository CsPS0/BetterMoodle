package io.github.csps0.bettermoodle.data

import io.github.csps0.bettermoodle.core.Discussions
import io.github.csps0.bettermoodle.core.Format
import java.time.YearMonth

/** Every read the app makes. */
object Queries {
    // returnusercount exists since Moodle 3.10; counting is slow on big sites and never shown here.
    fun courses(s: Session) = Query(
        "core_enrol_get_users_courses",
        if (s.version >= 2021051700) mapOf("userid" to s.userId, "returnusercount" to false) else mapOf("userid" to s.userId),
    )

    const val DEADLINES = 50
    /** Courses with their teachers. */
    fun people(courses: List<Long>) = Query("core_course_get_courses_by_field", mapOf("field" to "ids", "value" to courses.joinToString(",")))

    fun deadlines() = Query(
        "core_calendar_get_action_events_by_timesort",
        mapOf("timesortfrom" to Format.now() - 14 * 86400, "limitnum" to DEADLINES), key = "deadlines",
    )

    /**
     * What the user alone has in the calendar. Moodle 4.5 keeps the new day of whoever got more time for an assignment here, and leaves it out of
     * [deadlines]: it has no time to sort by.
     */
    fun ownEvents() = Query(
        OWN_EVENTS,
        mapOf("options" to mapOf("userevents" to true, "siteevents" to false, "timestart" to Format.now() - 14 * 86400)), key = "own-events",
    )
    const val OWN_EVENTS = "core_calendar_get_calendar_events"
    fun event(id: Long) = Query(EVENT, mapOf("eventid" to id))
    const val EVENT = "core_calendar_get_calendar_event_by_id"

    fun month(m: YearMonth) = Query("core_calendar_get_calendar_monthly_view", mapOf("year" to m.year, "month" to m.monthValue, "includenavigation" to false))
    fun contents(courseId: Long) = Query("core_course_get_contents", mapOf("courseid" to courseId))
    fun module(cmid: Long) = Query("core_course_get_course_module", mapOf("cmid" to cmid))
    /** Of one course, which the user may also look at without being enrolled in it. */
    fun assignments(courseId: Long) = Query("mod_assign_get_assignments", mapOf("courseids" to listOf(courseId), "includenotenrolledcourses" to true))
    /** Of every course the user is enrolled in. */
    fun allAssignments() = Query("mod_assign_get_assignments", key = "all-assignments")
    /** Of every course where the user grades. */
    fun gradable() = Query("mod_assign_get_assignments", mapOf("capabilities" to listOf("mod/assign:grade")))
    fun submission(assignId: Long) = Query("mod_assign_get_submission_status", mapOf("assignid" to assignId))
    /** The numbers of one group, for those who grade only their own. */
    fun submission(assignId: Long, group: Long) = Query("mod_assign_get_submission_status", mapOf("assignid" to assignId, "groupid" to group))
    /** How the works on a course's assignments stand, all in one answer (Moodle 5.1). */
    fun overview(courseId: Long) = Query(OVERVIEW, mapOf("courseid" to courseId, "modname" to "assign"))
    const val OVERVIEW = "core_courseformat_get_overview_information"
    fun groups(cmid: Long) = Query(GROUPS, mapOf("cmid" to cmid))
    const val GROUPS = "core_group_get_activity_allowed_groups"
    fun allGrades(s: Session) = Query("gradereport_overview_get_course_grades", mapOf("userid" to s.userId))
    fun grades(s: Session, courseId: Long) = Query("gradereport_user_get_grade_items", mapOf("courseid" to courseId, "userid" to s.userId))
    /** Fifty of them, and as many more as the user has taken off the list, [gone], of which there can be plenty. */
    fun notifications(s: Session, gone: Int = 0) = Query("message_popup_get_popup_notifications", mapOf("useridto" to s.userId, "newestfirst" to true, "limit" to 50 + gone / 50 * 50, "offset" to 0))
    /** The newest conversations with their last message. */
    fun talks(s: Session) = Query("core_message_get_conversations", mapOf("userid" to s.userId, "limitfrom" to 0, "limitnum" to 20))
    /** What a teacher has changed in a course: the activities themselves and their files, not what others did in them. */
    fun changes(courseId: Long, since: Long) = Query("core_course_get_updates_since", mapOf("courseid" to courseId, "since" to since, "filter" to listOf("configuration", "fileareas")))
    fun discussions(forumId: Long, page: Int) = Query("mod_forum_get_forum_discussions", mapOf("forumid" to forumId, "page" to page, "perpage" to Discussions.PAGE))
    fun posts(discussionId: Long) = Query("mod_forum_get_discussion_posts", mapOf("discussionid" to discussionId, "sortby" to "created", "sortdirection" to "ASC"))
    fun playback(cmid: Long) = Query("mod_supervideo_get_playback_data", mapOf("cmid" to cmid))
}
