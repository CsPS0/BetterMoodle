package io.github.csps0.bettermoodle.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** The extension's line icons (svgIcon() in content.js) as one stroke width on a 24-unit grid. */
object Icons {
    private fun icon(name: String, vararg paths: String, stroke: Float = 1.6f, mirror: Boolean = false) =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f, autoMirror = mirror).apply {
            for (d in paths) addPath(
                addPathNodes(d), stroke = SolidColor(Color.Black), strokeLineWidth = stroke,
                strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
        }.build()

    private fun circle(cx: Number, cy: Number, r: Number) =
        "M${cx.toFloat() - r.toFloat()} ${cy}a$r $r 0 1 0 ${2 * r.toFloat()} 0a$r $r 0 1 0 ${-2 * r.toFloat()} 0z"

    val Home = icon("home", "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z")
    val Calendar = icon("calendar", "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M16 2v4M8 2v4M3 10h18")
    val Book = icon("book", "M4 19.5A2.5 2.5 0 0 1 6.500 17H20V2H6.500A2.5 2.5 0 0 0 4 4.500z", "M4 19.500A2.500 2.500 0 0 0 6.500 22H20v-5")
    val Bell = icon("bell", "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9", "M13.700 21a2 2 0 0 1-3.400 0")
    val User = icon("user", "M20 21a8 8 0 0 0-16 0", circle(12, 8, 4))
    val File = icon("file", "M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M13 2v7h7")
    val Page = icon("page", "M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M13 2v7h7M8 13h8M8 17h5")
    val Folder = icon("folder", "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z")
    val Video = icon("video", "M23 7l-7 5 7 5z", "M3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z")
    val Assign = icon("assign", "M9 3h6v4H9z", "M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3", "M8.500 14.500l2.500 2.500 4.500-5")
    val Forum = icon("forum", "M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z")
    val Quiz = icon("quiz", circle(12, 12, 10), "M9.200 9a3 3 0 0 1 5.800 1c0 2-3 2.500-3 4.300M12 17.500h.01")
    val Link = icon("link", "M10 13a5 5 0 0 0 7.500.500l3-3a5 5 0 0 0-7-7l-1.700 1.700", "M14 11a5 5 0 0 0-7.500-.500l-3 3a5 5 0 0 0 7 7l1.700-1.700")
    val Box = icon("box", "M21 8l-9-5-9 5v8l9 5 9-5z", "M3 8l9 5 9-5M12 13v8")
    val Download = icon("download", "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5M12 15V3")
    val Upload = icon("upload", "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5M12 3v12")
    val Camera = icon("camera", "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z", circle(12, 13, 4))
    val External = icon("external", "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", "M15 3h6v6M10 14L21 3", mirror = true)
    val Back = icon("back", "M19 12H5M12 19l-7-7 7-7", mirror = true)
    val Left = icon("left", "M15 18l-6-6 6-6", mirror = true)
    val Right = icon("right", "M9 18l6-6-6-6", mirror = true)
    val Down = icon("down", "M6 9l6 6 6-6")
    val Close = icon("close", "M18 6L6 18M6 6l12 12")
    val Check = icon("check", "M20 6L9 17l-5-5", stroke = 2f)
    val CheckEmpty = icon("todo", circle(12, 12, 8))
    val Search = icon("search", circle(11, 11, 7), "M21 21l-5-5")
    val Star = icon("star", "M12 3l2.800 5.700 6.200.900-4.500 4.400 1.100 6.200L12 17.300 6.400 20.200l1.100-6.200L3 9.600l6.200-.900z")
    val Chart = icon("chart", "M4 20h16M7 16v-5M12 16V6M17 16v-8")
    val SignOut = icon("signout", "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "M16 17l5-5-5-5M21 12H9", mirror = true)
    val Sliders = icon("sliders", "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6")
    val Theme = icon("theme", circle(12, 12, 9), "M12 3v18M12 7.500h7.500M12 12h9M12 16.500h7.500")
    val Globe = icon("globe", circle(12, 12, 10), "M2 12h20M12 2c3 3 4 6.500 4 10s-1 7-4 10c-3-3-4-6.500-4-10s1-7 4-10z")
    val Alert = icon("alert", circle(12, 12, 10), "M12 7.500v5M12 16.500h.01")
    val Lock = icon("lock", "M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z", "M8 11V7a4 4 0 0 1 8 0v4")
    val Trash = icon("trash", "M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13")
    val Pencil = icon("pencil", "M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19z", "M14.500 6.500l3 3")
    val Undo = icon("undo", "M4 9h10a6 6 0 0 1 0 12H9", "M8 5L4 9l4 4")
    val Fullscreen = icon("fullscreen", "M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3")
    val Reply = icon("reply", "M9 17l-5-5 5-5M4 12h11a5 5 0 0 1 5 5v2", mirror = true)
    val Eye = icon("eye", "M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12z", circle(12, 12, 3))

    fun module(type: String): ImageVector = when (type) {
        "assign", "workshop" -> Assign
        "resource" -> File
        "folder" -> Folder
        "page", "book", "lesson" -> Page
        "url" -> Link
        "supervideo", "bigbluebuttonbn" -> Video
        "forum", "chat" -> Forum
        "quiz", "choice", "feedback", "survey", "hvp", "h5pactivity" -> Quiz
        else -> Box
    }
}
