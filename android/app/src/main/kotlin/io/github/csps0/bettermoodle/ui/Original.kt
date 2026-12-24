package io.github.csps0.bettermoodle.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * The app's first look, which can be chosen in the developer settings: its colours, letters and rows.
 * It has no dark band, so the band's colours are those of the page. Its home, calendar and task rows
 * are in screens/Original.kt; everything else asks Bm.original where the two looks differ.
 */
internal val OriginalMidnight = Palette(
    true, Color(0xFF09090B), Color(0xFF121215), Color(0xFF18181C), Color(0xFF222228),
    Color(0xFFF4F4F5), Color(0xFFA1A1AA), Color(0xFF85858F), Color(0x14FFFFFF), Color(0x29FFFFFF),
    Color(0xFF6CA8FF), Color(0xFF2563EB), Color(0xFFFFFFFF), Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
    Color(0xFF09090B), Color(0xFFF4F4F5),
)
internal val OriginalOled = Palette(
    true, Color(0xFF000000), Color(0xFF0A0A0C), Color(0xFF131317), Color(0xFF1C1C22),
    Color(0xFFF8FAFC), Color(0xFF94A3B8), Color(0xFF7A889C), Color(0x17FFFFFF), Color(0x2EFFFFFF),
    Color(0xFF34C796), Color(0xFF10B981), Color(0xFF03140D), Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
    Color(0xFF000000), Color(0xFFF8FAFC),
)
internal val OriginalCatppuccin = Palette(
    true, Color(0xFF11111B), Color(0xFF181825), Color(0xFF1E1E2E), Color(0xFF313244),
    Color(0xFFCDD6F4), Color(0xFFA6ADC8), Color(0xFF8E94AE), Color(0xFF313244), Color(0xFF45475A),
    Color(0xFF89B4FA), Color(0xFF89B4FA), Color(0xFF11111B), Color(0xFFA6E3A1), Color(0xFFF9E2AF), Color(0xFFF38BA8),
    Color(0xFF11111B), Color(0xFFCDD6F4),
)
internal val OriginalLight = Palette(
    false, Color(0xFFF4F4F5), Color(0xFFFFFFFF), Color(0xFFF8F8FA), Color(0xFFEFEFF2),
    Color(0xFF18181B), Color(0xFF52525B), Color(0xFF6B6B75), Color(0xFFE4E4E7), Color(0xFFD4D4D8),
    Color(0xFF2563EB), Color(0xFF2563EB), Color(0xFFFFFFFF), Color(0xFF047857), Color(0xFFB45309), Color(0xFFDC2626),
    Color(0xFFF4F4F5), Color(0xFF18181B),
)

private val barsOnDark = listOf(0xFF6CA8FF, 0xFF4FCB9C, 0xFFF0B24B, 0xFFF58A8A, 0xFFB79BFF, 0xFF4CC7DB, 0xFFF08FC4, 0xFFA5CC5A).map { Color(it) }
private val barsOnLight = listOf(0xFF2563EB, 0xFF07805A, 0xFFB26A00, 0xFFCF3F3F, 0xFF7446D8, 0xFF0B7D94, 0xFFBD3480, 0xFF567D10).map { Color(it) }

private val base = TextStyle(fontFeatureSettings = "tnum")
internal val originalType = Typography(
    displayMedium = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    displaySmall = base.copy(fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.3).sp),
    headlineLarge = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    headlineMedium = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    headlineSmall = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    titleLarge = base.copy(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.2).sp),
    titleMedium = base.copy(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
    titleSmall = base.copy(fontSize = 15.sp, lineHeight = 21.sp),
    bodyLarge = base.copy(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = base.copy(fontSize = 15.sp, lineHeight = 21.sp),
    bodySmall = base.copy(fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = base.copy(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = base.copy(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
    labelSmall = base.copy(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium),
)
internal val originalShapes = Shapes(
    RoundedCornerShape(4.dp), RoundedCornerShape(8.dp), RoundedCornerShape(14.dp), RoundedCornerShape(20.dp), RoundedCornerShape(28.dp),
)

/** Each course keeps one colour everywhere: in the two-week strip, the lists and the calendar. */
@Composable
fun barColour(courseId: Long): Color =
    if (courseId <= 0) Bm.colors.muted else (if (Bm.colors.dark) barsOnDark else barsOnLight)[Cover.colourOf(courseId)]

/** The course's colour as an upright bar: the mark that ties lists, strip and calendar together. */
@Composable
fun CourseBar(courseId: Long, modifier: Modifier = Modifier) =
    Box(modifier.width(4.dp).fillMaxHeight().clip(CircleShape).background(barColour(courseId)))

/** A row that begins with a course's bar. [before] stands in front of the bar. */
@Composable
fun BarRow(courseId: Long, title: String, subtitle: String, onClick: () -> Unit, before: @Composable () -> Unit = {}, trailing: @Composable RowScope.() -> Unit = {}) = Row(
    Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 60.dp).padding(start = 20.dp, end = 18.dp, top = 9.dp, bottom = 9.dp).height(IntrinsicSize.Min),
    verticalAlignment = Alignment.CenterVertically,
) {
    before()
    CourseBar(courseId)
    Spacer(Modifier.width(13.dp))
    Column(Modifier.weight(1f).padding(vertical = 2.dp)) {
        Text(title, style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (subtitle.isNotEmpty()) Text(subtitle, style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
    trailing()
}
