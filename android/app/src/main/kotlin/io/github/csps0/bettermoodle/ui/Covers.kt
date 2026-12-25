package io.github.csps0.bettermoodle.ui

import android.content.Context
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.PaintingStyle
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import io.github.csps0.bettermoodle.R
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Shape
import org.json.JSONArray
import java.text.Normalizer
import java.util.concurrent.ConcurrentHashMap

/** Eight times five colours: paper, a darker paper, the main colour, a light and a dark one. */
class InkSet(val id: String, val name: String, vararg inks: List<Int>) {
    val inks = inks.asList()
}

/** A picture and the beginnings of the words that call for it; "=it" is a whole word. */
class CoverArt(val subject: String, val title: String, words: String, vararg shapes: Shape) {
    val shapes = shapes.asList()
    private val marks = words.split(' ').filter { it.isNotEmpty() }
    fun fits(name: List<String>) = marks.any { mark -> if (mark[0] == '=') mark.substring(1) in name else name.any { it.startsWith(mark) } }
}

/** Other pictures for the same subjects. */
class PictureSet(val id: String, val name: String, val art: Map<String, List<Shape>>)

internal fun rgb(colour: Int) = Color(0xFF000000.toInt() or colour)

/**
 * A course's textbook cover. What it shows comes from the subject in the course's name, its colours from the
 * course's id, so it is the same on every device until the user chooses something else. The pictures are drawn in
 * scripts/covers-art.mjs, and extension/content/covers.js is this same code for the extension and the web app.
 */
class Cover private constructor(val subject: String, private val shapes: List<Shape>, private val inks: List<Int>, private val style: CoverStyle, private val fromPack: Boolean) {
    private val layers by lazy { style.draw(inks, shapes) }

    /** The plate with the name on it, and the letters. */
    val plate: Pair<Color, Color> get() = style.plate(inks).let { (back, letters) -> rgb(back) to rgb(letters) }

    /** The plain ones are few shapes. The others have so many that they are better kept as a picture, and in a pack anything may be. */
    val plain get() = style.id == Settings.PLAIN && !fromPack

    fun picture(width: Int, height: Int, labelled: Boolean, density: Density): ImageBitmap = ImageBitmap(width, height).also { bitmap ->
        CanvasDrawScope().draw(density, LayoutDirection.Ltr, Canvas(bitmap), Size(width.toFloat(), height.toFloat())) { draw(labelled) }
    }

    /** Without a name printed on it, a cover shows its picture closer. */
    fun DrawScope.draw(labelled: Boolean) {
        val part = if (labelled) whole else bare
        val scale = maxOf(size.width / part.width, size.height / part.height)
        withTransform({
            translate(size.width / 2 - part.center.x * scale, size.height / 2 - part.center.y * scale)
            scale(scale, scale, Offset.Zero)
        }) {
            for (l in layers) withTransform({ translate(l.dx, l.dy) }) {
                drawPath(
                    pathOf(l.path), rgb(l.colour), l.alpha,
                    if (l.width > 0) Stroke(l.width, cap = StrokeCap.Round, join = StrokeJoin.Round, pathEffect = l.dash?.let(PathEffect::dashPathEffect)) else Fill,
                )
            }
            if (style.id == "pixel") drawImage(pixels(), IntOffset.Zero, IntSize(ACROSS, DOWN), IntOffset(-CELL, -CELL), IntSize(ACROSS * CELL, DOWN * CELL), filterQuality = FilterQuality.None)
        }
    }

    /** The picture so small that each point becomes a square. */
    private fun pixels() = ImageBitmap(ACROSS, DOWN).also { bitmap ->
        val canvas = Canvas(bitmap)
        canvas.scale(1f / CELL, 1f / CELL)
        canvas.translate(CELL.toFloat(), CELL.toFloat())
        val paint = Paint().apply { isAntiAlias = false; strokeCap = StrokeCap.Round; strokeJoin = StrokeJoin.Round }
        for (s in shapes) {
            paint.color = rgb(inks[s.ink])
            paint.style = if (s.width > 0) PaintingStyle.Stroke else PaintingStyle.Fill
            paint.strokeWidth = maxOf(s.width, 3.4f)
            canvas.drawPath(pathOf(s.path), paint)
        }
    }

    companion object {
        private const val CELL = 4
        private const val ACROSS = 27
        private const val DOWN = 41
        private val whole = Rect(0f, 0f, 100f, 132f)
        private val bare = Rect(6f, 32f, 96f, 150.8f)
        private val accents = Regex("\\p{Mn}+")
        private val gaps = Regex("[^a-z0-9]+")
        private val hyphenated = Regex("\\b(front|back)[ -]end")
        /** Gives res/raw/cover_sets.json, which scripts/covers.mjs writes; it is only read once another set is needed. */
        var readSets: () -> String = { "[]" }

        /** The sets of pictures: the first is the one in CoverArt.kt. */
        val sets by lazy {
            val list = JSONArray(readSets())
            listOf(PictureSet("tankonyv", "Tankönyv", emptyMap())) +
                (0 until list.length()).map { list.getJSONObject(it) }.map { PictureSet(it.getString("id"), it.getString("name"), Settings.ownPictures(it.getJSONObject("art"))) }
        }
        fun readFrom(context: Context) { readSets = { context.resources.openRawResource(R.raw.cover_sets).use { it.readBytes().decodeToString() } } }
        private fun setOf(id: String) = if (id == "tankonyv") emptyMap() else sets.firstOrNull { it.id == id }?.art.orEmpty()

        private val all by lazy { (coverSubjects + otherCovers + pageCovers).associateBy { it.subject } }

        private val paths = ConcurrentHashMap<String, Path>() // notifications draw covers in the background
        private fun pathOf(d: String): Path = paths.getOrPut(d) {
            if (paths.size > 3000) paths.clear()
            // Pictures in a pack from somebody else may have numbers no one can read.
            (runCatching { PathParser().parsePathString(d).toPath() }.getOrNull() ?: Path()).apply { fillType = PathFillType.EvenOdd }
        }

        private fun spread(courseId: Long) = courseId * 2654435761L ushr 8

        /** One of eight: also the course's colour where there is no room for a cover. */
        fun colourOf(courseId: Long) = (spread(courseId) % 8).toInt()

        /** The subject a course's name speaks of, or an empty text. */
        fun subjectOf(name: String): String {
            val words = Normalizer.normalize(name, Normalizer.Form.NFD).replace(accents, "").lowercase().replace(hyphenated, "$1end").split(gaps).filter { it.isNotEmpty() }
            return coverSubjects.firstOrNull { it.fits(words) }?.subject.orEmpty()
        }

        /** The eight times five colours chosen in the settings: one of ours, or of a pack. */
        fun inksOf(settings: Settings, id: String = settings.inks) =
            settings.packs.firstOrNull { it.id == id }?.inks ?: (inkSets.firstOrNull { it.id == id } ?: inkSets[0]).inks

        /** The picture that a course has: the one the user chose, the subject's, or a neutral one. */
        fun artOf(courseId: Long, name: String, settings: Settings) =
            settings.courses[courseId]?.art?.takeIf { it in all } ?: subjectOf(name).ifEmpty { otherCovers[(spread(courseId) / 8 % otherCovers.size).toInt()].subject }

        /** What can be seen of the picture [art]. In the smaller sets several subjects share one, so its name does not say that it is another. */
        fun shapesOf(art: String, settings: Settings) = settings.packs.firstOrNull { it.id == settings.cover }?.art?.get(art) ?: drawn(art, settings)
        private fun drawn(art: String, settings: Settings) = setOf(settings.pictures)[art] ?: (all[art] ?: otherCovers[0]).shapes

        /**
         * The courses with the same picture on their covers, in groups. The user has [accepted] some groups as they are:
         * such a one comes back only when another course joins it.
         */
        fun twins(courses: List<Course>, settings: Settings, accepted: List<Set<Long>> = emptyList()): List<List<Course>> =
            courses.groupBy { shapesOf(artOf(it.id, it.name, settings), settings) }.values
                .filter { group -> group.size > 1 && accepted.none { ids -> group.all { it.id in ids } } }

        fun of(courseId: Long, name: String, settings: Settings = Settings()) =
            of(artOf(courseId, name, settings), inksOf(settings)[settings.courses[courseId]?.ink ?: colourOf(courseId)], settings)

        /** The picture [art] in five [inks]; [style] is one of ours or the id of a pack. */
        fun of(art: String, inks: List<Int>, settings: Settings = Settings(), style: String = settings.cover): Cover {
            val pack = settings.packs.firstOrNull { it.id == style }
            val how = pack?.style ?: style
            val own = pack?.art?.get(art)
            return Cover(art, own ?: drawn(art, settings), inks, coverStyles.firstOrNull { it.id == how } ?: coverStyles[0], own != null)
        }
    }
}
