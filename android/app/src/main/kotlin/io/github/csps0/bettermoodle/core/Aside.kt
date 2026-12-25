package io.github.csps0.bettermoodle.core

import org.json.JSONArray
import org.json.JSONObject

/**
 * What an account does not want to see any more. Moodle has no function that deletes a notification: it clears them away
 * itself, those that were read sooner. So one that is deleted here is marked as read in Moodle, and that it is gone is
 * remembered on the phone: every one up to [goneTo], and the ones in [gone]. The extension does the same in content/notices.js.
 * [same] has groups of courses that may have the same picture on their covers.
 */
data class Aside(val goneTo: Long = 0, val gone: List<Long> = emptyList(), val same: List<Set<Long>> = emptyList()) {
    fun isGone(notification: Long) = notification <= goneTo || notification in gone
    fun without(notification: Long) = copy(gone = (gone - notification + notification).takeLast(KEPT))
    fun withoutAllTo(newest: Long) = maxOf(goneTo, newest).let { to -> copy(goneTo = to, gone = gone.filter { it > to }) }
    fun withGoneOf(before: Aside) = copy(goneTo = before.goneTo, gone = before.gone)

    fun json(): JSONObject = JSONObject().put("goneTo", goneTo).put("gone", JSONArray(gone)).put("same", JSONArray(same.map { JSONArray(it) }))

    companion object {
        /** By the time there are more, Moodle has cleared the first ones away. */
        private const val KEPT = 500

        fun from(json: JSONObject) = Aside(json.optLong("goneTo"), numbers(json.optJSONArray("gone")), json.optJSONArray("same").let { all -> List(all?.length() ?: 0) { numbers(all!!.optJSONArray(it)).toSet() } })
        private fun numbers(all: JSONArray?) = List(all?.length() ?: 0) { all!!.optLong(it) }
    }
}
