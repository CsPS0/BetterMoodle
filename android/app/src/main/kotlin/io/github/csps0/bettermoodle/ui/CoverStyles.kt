package io.github.csps0.bettermoodle.ui

import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Shape
import io.github.csps0.bettermoodle.core.Themes.mix

/** One area or, with a [width], one line of a finished cover. */
internal class Layer(val path: String, val colour: Int, val width: Float = 0f, val alpha: Float = 1f, val dx: Float = 0f, val dy: Float = 0f, val dash: FloatArray? = null)

/**
 * A way of drawing the pictures: takes the five inks and the shapes, and gives what to paint from back to front.
 * The same as in scripts/covers-draw.js, which CoreTest compares them with.
 */
class CoverStyle internal constructor(
    val id: String, val name: String,
    internal val plate: (List<Int>) -> Pair<Int, Int> = { WHITE to 0x12201F },
    internal val draw: (List<Int>, List<Shape>) -> List<Layer>,
)

private const val WHITE = 0xFFFFFF
private const val PAPER = "M-20 -20h140v200h-140z"

/** The numbers of the inks: paper, a darker paper, the main colour, a light and a dark one. */
private const val GROUND = 0
private const val SHADE = 1
private const val MAIN = 2
private const val LIGHT = 3
private const val DARK = 4

private fun grid(step: Double, from: Double = 0.0) = buildString {
    var v = -16 + from
    while (v < 160) {
        append("M-20 ${v}h140")
        if (v < 120) append("M$v -20v200")
        v += step
    }
}

private fun dots(step: Double, r: Double) = buildString {
    var row = 0
    var y = -16.0
    while (y < 160) {
        var x = -16 + row % 2 * (step / 2)
        while (x < 116) {
            append("M${x - r} ${y}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0z")
            x += step
        }
        y += step / 2
        row++
    }
}

private fun Shape.painted(colour: Int, alpha: Float = 1f, dx: Float = 0f, dy: Float = 0f) = Layer(path, colour, width, alpha, dx, dy)
private fun Shape.area(colour: Int, alpha: Float = 1f, dx: Float = 0f, dy: Float = 0f) = Layer(path, colour, 0f, alpha, dx, dy)
private fun Shape.line(colour: Int, width: Float, alpha: Float = 1f, dx: Float = 0f, dy: Float = 0f, dash: FloatArray? = null) = Layer(path, colour, width, alpha, dx, dy, dash)
private val Shape.isLine get() = width > 0

private fun slate(ink: List<Int>) = mix(mix(ink[DARK], 0x26332F, 0.62), ink[GROUND], 0.12)
private fun blueprint(ink: List<Int>) = mix(ink[DARK], ink[GROUND], 0.3)
private fun night(ink: List<Int>) = mix(ink[DARK], 0x07040F, 0.5)

private fun flat(ink: List<Int>, shapes: List<Shape>) = listOf(Layer(PAPER, ink[GROUND])) + shapes.map { it.painted(ink[it.ink]) }

private val halftone by lazy { dots(7.0, 1.25) }
private val risoDots by lazy { dots(6.0, 1.5) }
private val squares by lazy { grid(7.5) }
private val fineSquares by lazy { grid(5.0) }
private val wideSquares by lazy { grid(20.0, 5.0) }
private val grain = floatArrayOf(9f, 0.7f, 4f, 0.5f, 13f, 0.9f, 2.5f, 0.6f)
private val broken = floatArrayOf(3f, 2.4f)

val coverStyles = listOf(
    CoverStyle(Settings.PLAIN, "Tankönyv", draw = ::flat),

    CoverStyle("papir", "Papírkivágás") { ink, shapes ->
        listOf(Layer(PAPER, ink[GROUND])) + shapes.flatMap { s ->
            val shadow = s.painted(ink[DARK], if (s.ink == SHADE) 0.16f else 0.26f, 1.3f, 2.1f)
            if (s.isLine) listOf(shadow, s.painted(ink[s.ink])) else listOf(shadow, s.painted(ink[s.ink]), s.line(WHITE, 0.7f, 0.28f))
        }
    },

    CoverStyle("kontur", "Képregény") { ink, shapes ->
        listOf(Layer(PAPER, ink[GROUND]), Layer(halftone, ink[SHADE])) + shapes.flatMap { s ->
            when {
                s.ink == SHADE -> listOf(s.painted(ink[SHADE]))
                s.isLine -> if (s.ink == DARK) listOf(s.painted(ink[DARK])) else listOf(s.line(ink[DARK], s.width + 4), s.painted(ink[s.ink]))
                else -> listOf(s.area(ink[s.ink]), s.line(ink[DARK], 2.6f))
            }
        }
    },

    CoverStyle("tus", "Tusrajz") { ink, shapes ->
        val paper = mix(ink[LIGHT], WHITE, 0.4)
        listOf(Layer(PAPER, paper)) + shapes.flatMap { s ->
            when {
                s.ink == SHADE -> listOf(if (s.isLine) s.line(ink[GROUND], s.width * 0.6f) else s.area(ink[GROUND], 0.42f))
                s.isLine -> if (s.ink == DARK) listOf(s.line(ink[DARK], minOf(s.width, 2.6f)))
                else listOf(s.line(ink[DARK], s.width + 1.6f), s.line(if (s.ink == MAIN) ink[GROUND] else paper, maxOf(s.width - 1.4f, 0.8f)))
                else -> listOf(s.area(if (s.ink == DARK) ink[DARK] else if (s.ink == MAIN) ink[GROUND] else paper), s.line(ink[DARK], 1.7f))
            }
        }
    },

    CoverStyle("fuzet", "Füzetlap", { 0xFDFDF9 to 0x1B2A5E }) { ink, shapes ->
        val pen = mix(ink[DARK], 0x2A45B8, 0.55)
        listOf(Layer(PAPER, 0xFDFDF9), Layer(squares, 0xC5D8EE, 0.7f), Layer("M15 -20v200", 0xEF8F97, 1f)) + shapes.flatMap { s ->
            val marker = if (s.ink == MAIN) ink[GROUND] else if (s.ink == DARK) mix(ink[GROUND], pen, 0.6) else null
            when {
                s.ink == SHADE -> listOf(if (s.isLine) s.line(ink[GROUND], s.width * 0.6f, 0.8f) else s.area(ink[GROUND], 0.3f))
                s.isLine -> listOf(s.line(if (s.ink == DARK) pen else marker ?: pen, if (s.ink == LIGHT) 1.8f else maxOf(s.width * 0.7f, 1.6f)))
                else -> listOfNotNull(s.area(0xFDFDF9), marker?.let { s.area(it, 0.85f, 1.6f, 1.4f) }, s.line(pen, 1.6f))
            }
        }
    },

    CoverStyle("kreta", "Krétarajz", { slate(it) to 0xF6F3EA }) { ink, shapes ->
        val board = slate(ink)
        val chalk = listOf(mix(ink[GROUND], WHITE, 0.15), mix(ink[GROUND], WHITE, 0.15), mix(ink[MAIN], WHITE, 0.35), 0xF6F3EA, mix(ink[GROUND], WHITE, 0.45))
        listOf(Layer(PAPER, board)) + shapes.flatMap { s ->
            val colour = chalk[s.ink]
            when {
                s.ink == SHADE -> listOf(s.line(colour, 1.1f, 0.32f, dash = grain))
                s.isLine -> listOf(s.line(colour, minOf(s.width * 0.75f, 3.4f), 0.92f, dash = grain))
                else -> listOf(s.area(board), s.area(colour, if (s.ink == LIGHT) 0.2f else 0.45f), s.line(colour, 1f, 0.4f, 1f, 0.8f), s.line(colour, 2.2f, 0.95f, dash = grain))
            }
        }
    },

    CoverStyle("tervrajz", "Tervrajz", { blueprint(it) to 0xF2F7FF }) { ink, shapes ->
        val paper = blueprint(ink)
        val white = 0xF2F7FF
        listOf(Layer(PAPER, paper), Layer(fineSquares, white, 0.3f, 0.16f), Layer(wideSquares, white, 0.5f, 0.26f)) + shapes.flatMap { s ->
            when {
                s.ink == SHADE -> listOf(s.line(white, 0.8f, 0.5f, dash = broken))
                s.isLine -> listOf(s.line(white, s.width + 1.4f), s.line(paper, maxOf(s.width - 1, 0.4f)))
                else -> listOf(s.area(paper), s.area(white, if (s.ink == DARK) 0.42f else if (s.ink == MAIN) 0.2f else 0.06f), s.line(white, 1.7f))
            }
        }
    },

    CoverStyle("rizo", "Nyomat", { 0xF8F2E4 to 0x1D1A16 }) { ink, shapes ->
        val paper = 0xF8F2E4
        val second = mix(ink[DARK], ink[MAIN], 0.18)
        listOf(Layer(PAPER, paper), Layer(PAPER, ink[GROUND], alpha = 0.3f), Layer(risoDots, ink[GROUND])) + shapes.flatMap { s ->
            when (s.ink) {
                SHADE -> listOf(s.painted(ink[GROUND], 0.8f))
                LIGHT -> listOf(s.painted(paper), s.painted(second, 0.1f, 1.6f, -1.1f))
                MAIN -> listOf(s.painted(paper), s.painted(ink[MAIN], 0.92f, -1.1f, 0.9f))
                else -> listOf(s.painted(second, 0.9f, 1.3f, -0.9f))
            }
        }
    },

    CoverStyle("neon", "Neonfény", { night(it) to WHITE }) { ink, shapes ->
        val dark = night(ink)
        val glow = listOf(ink[GROUND], ink[GROUND], ink[MAIN], WHITE, ink[GROUND])
        listOf(Layer(PAPER, dark)) + shapes.flatMap { s ->
            val colour = glow[s.ink]
            if (s.ink == SHADE) return@flatMap listOf(if (s.isLine) s.line(colour, 1f, 0.35f) else s.area(colour, 0.12f))
            val width = if (s.isLine) minOf(s.width * 0.6f, 3f) else 2.2f
            (if (s.isLine) emptyList() else listOf(s.area(dark), s.area(colour, 0.2f))) +
                listOf(s.line(colour, width + 6, 0.14f), s.line(colour, width + 2.6f, 0.28f), s.line(mix(colour, WHITE, 0.35), width))
        }
    },

    // Cover paints the squares itself.
    CoverStyle("pixel", "Pixel") { ink, _ -> listOf(Layer(PAPER, ink[GROUND])) },

    CoverStyle("ketszin", "Kétszínű") { ink, shapes ->
        flat(listOf(ink[GROUND], mix(ink[GROUND], ink[DARK], 0.12), mix(ink[GROUND], ink[DARK], 0.62), mix(ink[GROUND], WHITE, 0.62), ink[DARK]), shapes)
    },
)
