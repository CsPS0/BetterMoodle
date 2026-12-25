package io.github.csps0.bettermoodle.core

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/** The same as travel() in scripts/covers-draw.js; CoreTest compares them. */
object PathTravel {
    private val part = Regex("([a-df-zA-DF-Z])([^a-df-zA-DF-Z]*)")
    private val number = Regex("[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?")
    private val takes = mapOf('M' to 2, 'L' to 2, 'H' to 1, 'V' to 1, 'C' to 6, 'S' to 4, 'Q' to 4, 'T' to 2, 'A' to 7, 'Z' to 0)

    /** The numbers after a letter, or null when something else is among them. */
    private fun numbers(rest: String, arc: Boolean): List<Double>? {
        val found = ArrayList<Double>()
        var at = 0
        while (true) {
            while (at < rest.length && (rest[at].isWhitespace() || rest[at] == ',')) at++
            if (at >= rest.length) return found
            // The two switches of an arc may stand together with what follows them.
            if (arc && found.size % 7 in 3..4) {
                found += when (rest[at++]) { '0' -> 0.0; '1' -> 1.0; else -> return null }
            } else {
                val match = number.find(rest, at)?.takeIf { it.range.first == at } ?: return null
                found += match.value.toDouble()
                at = match.range.last + 1
            }
        }
    }

    /** How far the pen goes along [path], by the corner points of its curves: never less than what is drawn. Infinite for a path with a mistake in it. */
    fun of(path: String): Double {
        var x = 0.0; var y = 0.0
        var startX = 0.0; var startY = 0.0
        var bendX = 0.0; var bendY = 0.0
        var total = 0.0
        fun go(toX: Double, toY: Double) { total += hypot(toX - x, toY - y); x = toX; y = toY }
        for (match in part.findAll(path)) {
            val letter = match.groupValues[1][0]
            val kind = letter.uppercaseChar()
            val count = takes[kind] ?: return Double.POSITIVE_INFINITY
            val all = numbers(match.groupValues[2], kind == 'A') ?: return Double.POSITIVE_INFINITY
            if (if (count == 0) all.isNotEmpty() else all.isEmpty() || all.size % count != 0) return Double.POSITIVE_INFINITY
            if (kind == 'Z') { go(startX, startY); bendX = x; bendY = y; continue }
            all.chunked(count).forEachIndexed { i, n ->
                // Small letters count from where the pen is.
                val fromX = if (letter == kind) 0.0 else x
                val fromY = if (letter == kind) 0.0 else y
                val endX = when (kind) { 'V' -> x; 'H' -> fromX + n[0]; else -> fromX + n[count - 2] }
                val endY = when (kind) { 'H' -> y; 'V' -> fromY + n[0]; else -> fromY + n[count - 1] }
                var nextX = endX
                var nextY = endY
                if (kind == 'A') {
                    val small = min(abs(n[0]), abs(n[1]))
                    // Radii too short to reach the end grow until they do.
                    if (small > 0) total += 2 * PI * max(abs(n[0]), abs(n[1])) * max(1.0, hypot(endX - x, endY - y) / 2 / small)
                } else if (kind == 'S' || kind == 'T') {
                    val mirrorX = 2 * x - bendX
                    val mirrorY = 2 * y - bendY
                    go(mirrorX, mirrorY)
                    if (kind == 'T') { nextX = mirrorX; nextY = mirrorY }
                }
                if (kind == 'C') go(fromX + n[0], fromY + n[1])
                if (kind == 'C' || kind == 'S' || kind == 'Q') { nextX = fromX + n[count - 4]; nextY = fromY + n[count - 3]; go(nextX, nextY) }
                go(endX, endY)
                bendX = nextX; bendY = nextY
                if (kind == 'M' && i == 0) { startX = x; startY = y }
            }
        }
        return if (total.isNaN()) Double.POSITIVE_INFINITY else total
    }
}
