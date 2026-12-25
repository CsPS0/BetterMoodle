package io.github.csps0.bettermoodle.core

import org.json.JSONObject

/**
 * Shorter names for courses, teachers and anything else, which only the user sees. What Moodle calls them stays in the data:
 * pictures, searching and file names go by that. The rules are those of the extension (extension/core/names.js), and
 * CoreTest checks both against the same list.
 *
 * [texts]: what stands in Moodle → what to show. [courses]: the short names by the course's number. [titles]: what Moodle calls the courses.
 */
class Names(private val texts: Map<String, String> = emptyMap(), private val courses: Map<Long, String> = emptyMap(), titles: Map<Long, String> = emptyMap()) {
    // A title may be an ordinary word, so it only changes where nothing else stands beside it; and two courses with the same title
    // can only be told apart where their number is known.
    private val whole = titles.entries.filter { it.value.isNotBlank() }.groupBy { tidy(it.value, 1000) }.filter { it.value.size == 1 }
        .mapNotNull { (title, one) -> courses[one[0].key]?.takeIf { it != title }?.let { title to it } }.toMap()
        // "Kémia 11" is "Kémia" for the user, and another course is really called that: it would be taken for the other one.
        .let { all -> all - all.values.toSet() }

    // The longest first: "Kiss Anna Mária" before "Kiss Anna".
    private val pattern = texts.keys.sortedByDescending { it.length }.takeIf { it.isNotEmpty() }
        ?.joinToString("|", "(?<![\\p{L}\\p{N}])(?:", ")(?![\\p{L}\\p{N}])") { text -> text.split(' ').joinToString("[\\s\\u00a0]+") { Regex.escape(it) } }?.toRegex()

    /** A text as the user wants to see it. */
    fun say(text: String): String {
        whole[if (whole.isEmpty()) "" else tidy(text, 1000)]?.let { short -> return text.takeWhile(::isGap) + short + text.takeLastWhile(::isGap) }
        return pattern?.replace(text) { texts[tidy(it.value)] ?: it.value } ?: text
    }

    /** The same in a teacher's HTML, where only the texts between the tags change. */
    fun inHtml(html: String): String {
        val names = pattern ?: return html
        fun part(text: String) = names.replace(text.replace("&nbsp;", "\u00a0")) { found -> texts[tidy(found.value)]?.replace("&", "&amp;")?.replace("<", "&lt;") ?: found.value }
        var at = 0
        return buildString {
            for (tag in tags.findAll(html)) {
                append(part(html.substring(at, tag.range.first))).append(tag.value)
                at = tag.range.last + 1
            }
            append(part(html.substring(at)))
        }
    }

    fun course(id: Long, name: String) = courses[id] ?: name

    /** Whether something is called so, by its long name or by its short one. */
    fun fits(query: String, name: String, course: Long = 0) = name.contains(query, true) || say(name).contains(query, true) || courses[course]?.contains(query, true) == true

    companion object {
        const val SHORT = 80 // characters of a short name
        const val LONGEST = 200 // and of what it stands for
        private const val MOST = 300 // names
        private val tags = Regex("<[^>]*>")
        private fun isGap(c: Char) = c.isWhitespace() || c == '\u00a0'
        private fun tidy(text: String, max: Int = LONGEST) = Themes.plain(text.replace('\u00a0', ' '), max)

        /** Only what may be there. A single letter would change every screen. */
        fun clean(raw: Map<String, Any?>): Map<String, String> = raw.entries.take(MOST).mapNotNull { (from, to) ->
            val long = tidy(from)
            val short = Themes.plain(to, SHORT)
            (long to short).takeIf { long.length >= 3 && short.isNotEmpty() && short != long }
        }.toMap()

        fun clean(raw: JSONObject?): Map<String, String> = clean(raw?.keys()?.asSequence()?.associateWith { raw.opt(it) }.orEmpty())
    }
}
