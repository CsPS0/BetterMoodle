package io.github.csps0.bettermoodle.core

import org.json.JSONObject
import kotlin.math.pow
import kotlin.random.Random

/** A theme needs only a few colours (0xRRGGBB). [Themes.derive] works out the rest, and [tokens] are those its maker set by hand. */
data class ThemeSpec(
    val id: String, val name: String, val dark: Boolean, val bg: Int, val accent: Int,
    val surface: Int? = null, val text: Int? = null, val fill: Int? = null,
    val success: Int? = null, val warning: Int? = null, val danger: Int? = null,
    val tokens: Map<String, Int> = emptyMap(), val author: String = "",
) {
    val own get() = id.startsWith("sajat-")
}

/** The same arithmetic as extension/core/themes.js, so a theme has the same colours everywhere. CoreTest compares the two. */
/** A theme of ours has its name in the app's language; one of the user's own is called what they called it. */
val ThemeSpec.shown get() = if (builtInThemes.any { it.id == id }) tr(name) else name

object Themes {
    val TOKENS = listOf(
        "--bg-canvas", "--bg-surface", "--bg-elevated", "--bg-hover", "--text-primary", "--text-secondary", "--text-muted",
        "--border-subtle", "--border-strong", "--accent", "--accent-fill", "--accent-fg", "--success", "--warning", "--danger",
    )
    private const val WHITE = 0xFFFFFF
    private const val BLACK = 0x09090B

    private fun channel(colour: Int, i: Int) = colour shr (16 - 8 * i) and 0xFF
    fun mix(a: Int, b: Int, part: Double): Int = (0..2).fold(0) { sum, i ->
        sum shl 8 or Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * part).toInt().coerceIn(0, 255)
    }

    /** WCAG relative luminance. */
    fun luminance(colour: Int): Double {
        val (r, g, b) = (0..2).map { channel(colour, it) / 255.0 }.map { if (it <= 0.03928) it / 12.92 else ((it + 0.055) / 1.055).pow(2.4) }
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    fun contrast(a: Int, b: Int): Double {
        val x = luminance(a)
        val y = luminance(b)
        return (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05)
    }

    /** Near-black or white, whichever is easier to read on the colour. */
    fun readableOn(colour: Int) = if (contrast(WHITE, colour) >= contrast(BLACK, colour)) WHITE else BLACK

    /** Moves a colour towards another one until it can be read on every one of the backgrounds. */
    fun legible(colour: Int, backgrounds: List<Int>, towards: Int, ratio: Double): Int {
        var result = colour
        var part = 0.05
        while (part <= 1 && backgrounds.any { contrast(result, it) < ratio }) {
            result = mix(colour, towards, part)
            part += 0.05
        }
        return result
    }

    /** All the colours of a theme from the few its maker chose, in the order of [TOKENS]. */
    fun derive(theme: ThemeSpec): List<Int> {
        val dark = theme.dark
        val bg = theme.bg
        val surface = theme.surface ?: mix(bg, WHITE, if (dark) 0.045 else 0.7)
        val strongest = if (contrast(WHITE, surface) >= contrast(0, surface)) WHITE else 0
        val text = legible(theme.text ?: if (dark) 0xF4F4F5 else 0x18181B, listOf(bg, surface), strongest, 7.0)
        val elevated = mix(surface, text, if (dark) 0.035 else 0.03)
        val hover = mix(surface, text, if (dark) 0.09 else 0.075)
        val under = listOf(bg, surface, elevated, hover)
        fun status(chosen: Int?, onDark: Int, onLight: Int) = legible(chosen ?: if (dark) onDark else onLight, under, strongest, 4.5)
        val fill = theme.fill ?: theme.accent
        return listOf(
            bg, surface, elevated, hover,
            text, legible(mix(text, surface, 0.28), under, strongest, 5.0), legible(mix(text, surface, 0.42), under, strongest, 4.5),
            mix(surface, text, 0.12), mix(surface, text, if (dark) 0.25 else 0.24),
            legible(theme.accent, under, strongest, 4.5), fill, readableOn(fill),
            status(theme.success, 0x34C796, 0x047857), status(theme.warning, 0xF5AE3D, 0x9A4708), status(theme.danger, 0xF87171, 0xC81E1E),
        ).mapIndexed { i, colour -> theme.tokens[TOKENS[i]] ?: colour }
    }

    /** False when some text of the theme could not be told from what is behind it. Only hand-set tokens can do that. */
    private fun visible(theme: ThemeSpec): Boolean {
        val c = TOKENS.zip(derive(theme)).toMap()
        fun apart(front: String, back: String) = contrast(c.getValue(front), c.getValue(back)) >= 2
        return listOf("--text-primary", "--text-secondary", "--text-muted", "--accent").all { apart(it, "--bg-canvas") && apart(it, "--bg-surface") } && apart("--accent-fg", "--accent-fill")
    }

    /** A page colour of the user's own, moved away from the [text] on it only as far as it takes to see that. */
    fun pageColour(chosen: Int, text: Int) = legible(chosen, listOf(text), if (contrast(WHITE, text) >= contrast(0, text)) WHITE else 0, 3.0)

    // ---- What others made ----------------------------------------------------------------------

    private val hexColour = Regex("#[0-9a-fA-F]{6}")
    fun hex(colour: Int) = "#%06x".format(colour and WHITE)
    fun colour(value: Any?): Int? = (value as? String)?.trim()?.takeIf(hexColour::matches)?.substring(1)?.toInt(16)

    private val odd = Regex("[\\u0000-\\u001f\\u007f\\u202a-\\u202e\\u2066-\\u2069]")
    private val spaces = Regex("\\s+")
    fun plain(value: Any?, max: Int) = (value as? String).orEmpty().replace(odd, " ").replace(spaces, " ").trim().take(max)
    fun newId(kind: String) = "$kind-${System.currentTimeMillis().toString(36)}${Random.nextInt(36 * 36, 36 * 36 * 36).toString(36)}"

    private val ownId = Regex("sajat-[a-z0-9]{4,24}")

    /** A theme from someone else's code with only what a theme may have in it, or null. */
    fun clean(raw: JSONObject?): ThemeSpec? {
        fun of(key: String) = colour(raw?.opt(key))
        val bg = of("bg") ?: return null
        val accent = of("accent") ?: return null
        val tokens = raw!!.optJSONObject("tokens")
        return ThemeSpec(
            raw.optString("id").takeIf(ownId::matches) ?: newId("sajat"), plain(raw.opt("name"), 40).ifEmpty { tr("Névtelen téma") },
            raw.opt("dark") as? Boolean ?: (luminance(bg) < 0.25), bg, accent,
            of("surface"), of("text"), of("fill"), of("success"), of("warning"), of("danger"),
            TOKENS.mapNotNull { token -> colour(tokens?.opt(token))?.let { token to it } }.toMap(), plain(raw.opt("author"), 40),
        ).let { if (it.tokens.isEmpty() || visible(it)) it else it.copy(tokens = emptyMap()) }
    }

    fun json(theme: ThemeSpec): JSONObject = JSONObject().apply {
        put("id", theme.id)
        put("name", theme.name)
        put("author", theme.author)
        put("dark", theme.dark)
        for ((key, value) in listOf(
            "bg" to theme.bg, "surface" to theme.surface, "text" to theme.text, "accent" to theme.accent, "fill" to theme.fill,
            "success" to theme.success, "warning" to theme.warning, "danger" to theme.danger,
        )) if (value != null) put(key, hex(value))
        if (theme.tokens.isNotEmpty()) put("tokens", JSONObject(theme.tokens.mapValues { hex(it.value) }))
    }
}
