package io.github.csps0.bettermoodle.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import java.text.Normalizer

/** Paper, a darker paper, the main colour, a light and a dark one. */
internal enum class Ink { Ground, Shade, Main, Light, Dark }

/** One flat shape of a picture, or with a [width] a line. */
internal class Piece(val ink: Ink, path: String, width: Float = 0f) {
    val path: Path by lazy { PathParser().parsePathString(path).toPath().apply { fillType = PathFillType.EvenOdd } }
    val style = if (width > 0) Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round) else Fill
}

/** A picture and the beginnings of the words that call for it; "=it" is a whole word. */
internal class CoverArt(val subject: String, words: String, vararg val pieces: Piece) {
    private val marks = words.split(' ').filter { it.isNotEmpty() }
    fun fits(name: List<String>) = marks.any { mark -> if (mark[0] == '=') mark.substring(1) in name else name.any { it.startsWith(mark) } }
}

internal fun inks(vararg colours: Long) = colours.map { Color(it) }

/**
 * A course's textbook cover. What it shows comes from the subject in the course's name, its colours from the
 * course's id, so it is the same on every device. The pictures are drawn in scripts/covers-art.mjs, and
 * extension/content/covers.js is this same code for the extension and the web app.
 */
class Cover private constructor(private val art: CoverArt, private val inks: List<Color>) {
    val subject get() = art.subject

    /** Without a name printed on it, a cover shows its picture closer. */
    fun DrawScope.draw(labelled: Boolean) {
        val part = if (labelled) whole else bare
        val scale = maxOf(size.width / part.width, size.height / part.height)
        drawRect(inks[0])
        withTransform({
            translate(size.width / 2 - part.center.x * scale, size.height / 2 - part.center.y * scale)
            scale(scale, scale, Offset.Zero)
        }) { for (p in art.pieces) drawPath(p.path, inks[p.ink.ordinal], style = p.style) }
    }

    companion object {
        private val whole = Rect(0f, 0f, 100f, 132f)
        private val bare = Rect(6f, 32f, 96f, 150.8f)
        private val accents = Regex("\\p{Mn}+")
        private val gaps = Regex("[^a-z0-9]+")

        private fun spread(courseId: Long) = courseId * 2654435761L ushr 8

        /** One of eight: also the course's colour where there is no room for a cover. */
        fun colourOf(courseId: Long) = (spread(courseId) % coverInks.size).toInt()

        /** The subject a course's name speaks of, or an empty text. */
        fun subjectOf(name: String) = artOf(name)?.subject.orEmpty()

        private fun artOf(name: String): CoverArt? {
            val words = Normalizer.normalize(name, Normalizer.Form.NFD).replace(accents, "").lowercase().split(gaps).filter { it.isNotEmpty() }
            return coverSubjects.firstOrNull { it.fits(words) }
        }

        fun of(courseId: Long, name: String) =
            Cover(artOf(name) ?: otherCovers[(spread(courseId) / coverInks.size % otherCovers.size).toInt()], coverInks[colourOf(courseId)])
    }
}
