package io.github.csps0.bettermoodle.core

/** Moodle sends names and descriptions as teacher-written HTML. */
object Html {
    private val dropped = Regex("<(script|style|head)\\b[^>]*>.*?</\\1\\s*>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val item = Regex("<li\\b[^>]*>", RegexOption.IGNORE_CASE)
    private val breaks = Regex("<br\\s*/?>|</(p|div|li|h[1-6]|tr|ul|ol|blockquote|pre)\\s*>", RegexOption.IGNORE_CASE)
    private val tag = Regex("<[^>]*>")
    private val entity = Regex("&(#x[0-9a-f]+|#\\d+|[a-z]+\\d*);", RegexOption.IGNORE_CASE)
    private val iframe = Regex("<iframe\\b[^>]*?\\bsrc\\s*=\\s*[\"']([^\"']+)[\"'][^>]*>(.*?</iframe\\s*>)?", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val media = Regex("<(img|iframe|video|audio|table|object|embed)\\b", RegexOption.IGNORE_CASE)

    private val named = mapOf(
        "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to " ",
        "ndash" to "\u2013", "mdash" to "\u2014", "hellip" to "\u2026", "bdquo" to "\u201E", "ldquo" to "\u201C", "rdquo" to "\u201D",
        "lsquo" to "\u2018", "rsquo" to "\u2019", "laquo" to "\u00AB", "raquo" to "\u00BB", "bull" to "\u2022", "middot" to "\u00B7",
        "aacute" to "á", "eacute" to "é", "iacute" to "í", "oacute" to "ó", "ouml" to "ö", "uacute" to "ú", "uuml" to "ü",
        "Aacute" to "Á", "Eacute" to "É", "Iacute" to "Í", "Oacute" to "Ó", "Ouml" to "Ö", "Uacute" to "Ú", "Uuml" to "Ü",
        "deg" to "°", "times" to "×", "euro" to "€", "sect" to "§",
    )

    fun toText(html: String?): String {
        if (html.isNullOrEmpty()) return ""
        val plain = html.replace(dropped, "")
            .replace(Regex("\\s+"), " ")
            .replace(item, "\u2022 ")
            .replace(breaks, "\n")
            .replace(tag, "")
        return entity.replace(plain) { decode(it.groupValues[1]) ?: it.value }
            .replace('\u00A0', ' ')
            .lines().joinToString("\n") { it.trim() }
            .replace(Regex("\n{3,}"), "\n\n")
            .trim()
    }

    private fun decode(e: String): String? = when {
        e.startsWith("#x", true) -> e.drop(2).toIntOrNull(16)?.let(::codePoint)
        e.startsWith("#") -> e.drop(1).toIntOrNull()?.let(::codePoint)
        else -> named[e]
    }

    private fun codePoint(c: Int) = if (Character.isValidCodePoint(c)) String(Character.toChars(c)) else null

    /** True when the text version would lose something: pictures, tables, embedded players. */
    fun hasMedia(html: String?) = html != null && media.containsMatchIn(html)

    /** Embedded frames need scripts, which the page view keeps off: turn each into a link. */
    fun framesToLinks(html: String) = iframe.replace(html) {
        "<p><a href=\"${it.groupValues[1]}\">${tr("Beágyazott tartalom megnyitása")}</a></p>"
    }

    fun escape(text: String) = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private val spaces = Regex("^ +| {2,}")

    /**
     * Typed text as the HTML Moodle's editor would have saved. HTML makes one space of several, and none of those in front of a
     * line. In a program they mean something, so they are written as ones that stay.
     */
    fun fromPlain(text: String): String {
        val lines = text.replace("\t", "    ").lines().map { line ->
            spaces.replace(escape(line.trimEnd())) { "&nbsp;".repeat(it.value.length - 1) + if (it.range.first == 0) "&nbsp;" else " " }
        }
        return lines.joinToString("\n").trim('\n').split(Regex("\n{2,}")).filter { it.isNotEmpty() }.joinToString("") { "<p>${it.replace("\n", "<br>")}</p>" }
    }
}
