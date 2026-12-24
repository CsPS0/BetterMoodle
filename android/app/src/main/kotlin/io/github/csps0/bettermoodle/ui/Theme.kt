package io.github.csps0.bettermoodle.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class ThemeChoice(val label: String) {
    Auto("Rendszer szerint"), Light("Világos"), Midnight("Éjfél"), Oled("Fekete (OLED)"), Catppuccin("Catppuccin")
}

/** The extension's design tokens (extension/content/content.css, section 1). */
class Palette(
    val dark: Boolean,
    val canvas: Color, val surface: Color, val elevated: Color, val hover: Color,
    val text: Color, val secondary: Color, val muted: Color,
    val line: Color, val lineStrong: Color,
    val accent: Color, val accentFill: Color, val onAccent: Color,
    val success: Color, val warning: Color, val danger: Color,
) {
    /**
     * Each course keeps one colour everywhere: in the two-week strip, the deadline list, the
     * calendar and the course list. That is how a deadline is recognised before it is read.
     */
    fun course(id: Long): Color {
        val set = if (dark) courseDark else courseLight
        return if (id <= 0) muted else set[((id * 2654435761L ushr 8) % set.size).toInt()]
    }

    private companion object {
        val courseDark = listOf(0xFF6CA8FF, 0xFF4FCB9C, 0xFFF0B24B, 0xFFF58A8A, 0xFFB79BFF, 0xFF4CC7DB, 0xFFF08FC4, 0xFFA5CC5A).map { Color(it) }
        val courseLight = listOf(0xFF2563EB, 0xFF07805A, 0xFFB26A00, 0xFFCF3F3F, 0xFF7446D8, 0xFF0B7D94, 0xFFBD3480, 0xFF567D10).map { Color(it) }
    }
}

private val Midnight = Palette(
    true, Color(0xFF09090B), Color(0xFF121215), Color(0xFF18181C), Color(0xFF222228),
    Color(0xFFF4F4F5), Color(0xFFA1A1AA), Color(0xFF85858F), Color(0x14FFFFFF), Color(0x29FFFFFF),
    Color(0xFF6CA8FF), Color(0xFF2563EB), Color.White, Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
)
private val Oled = Palette(
    true, Color.Black, Color(0xFF0A0A0C), Color(0xFF131317), Color(0xFF1C1C22),
    Color(0xFFF8FAFC), Color(0xFF94A3B8), Color(0xFF7A889C), Color(0x17FFFFFF), Color(0x2EFFFFFF),
    Color(0xFF34C796), Color(0xFF10B981), Color(0xFF03140D), Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
)
private val Catppuccin = Palette(
    true, Color(0xFF11111B), Color(0xFF181825), Color(0xFF1E1E2E), Color(0xFF313244),
    Color(0xFFCDD6F4), Color(0xFFA6ADC8), Color(0xFF8E94AE), Color(0xFF313244), Color(0xFF45475A),
    Color(0xFF89B4FA), Color(0xFF89B4FA), Color(0xFF11111B), Color(0xFFA6E3A1), Color(0xFFF9E2AF), Color(0xFFF38BA8),
)
private val Light = Palette(
    false, Color(0xFFF4F4F5), Color.White, Color(0xFFF8F8FA), Color(0xFFEFEFF2),
    Color(0xFF18181B), Color(0xFF52525B), Color(0xFF6B6B75), Color(0xFFE4E4E7), Color(0xFFD4D4D8),
    Color(0xFF2563EB), Color(0xFF2563EB), Color.White, Color(0xFF047857), Color(0xFFB45309), Color(0xFFDC2626),
)

private val LocalPalette = staticCompositionLocalOf { Midnight }

object Bm {
    val colors: Palette @Composable get() = LocalPalette.current
    val type: Typography @Composable get() = MaterialTheme.typography
}

private const val TABULAR = "tnum"
private val base = TextStyle(fontFeatureSettings = TABULAR)
private val type = Typography(
    headlineMedium = base.copy(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    titleLarge = base.copy(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.2).sp),
    titleMedium = base.copy(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = base.copy(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = base.copy(fontSize = 15.sp, lineHeight = 21.sp),
    bodySmall = base.copy(fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = base.copy(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = base.copy(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
    labelSmall = base.copy(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium),
)

@Composable
fun palette(choice: ThemeChoice): Palette = when (choice) {
    ThemeChoice.Auto -> if (isSystemInDarkTheme()) Midnight else Light
    ThemeChoice.Light -> Light
    ThemeChoice.Midnight -> Midnight
    ThemeChoice.Oled -> Oled
    ThemeChoice.Catppuccin -> Catppuccin
}

@Composable
fun BmTheme(choice: ThemeChoice, content: @Composable () -> Unit) {
    val p = palette(choice)
    val scheme = (if (p.dark) darkColorScheme() else lightColorScheme()).copy(
        primary = p.accentFill, onPrimary = p.onAccent, primaryContainer = p.hover, onPrimaryContainer = p.text,
        secondary = p.accent, onSecondary = p.canvas, secondaryContainer = p.hover, onSecondaryContainer = p.text,
        background = p.canvas, onBackground = p.text, surface = p.canvas, onSurface = p.text,
        surfaceVariant = p.elevated, onSurfaceVariant = p.secondary, surfaceTint = Color.Transparent,
        surfaceContainerLowest = p.canvas, surfaceContainerLow = p.surface, surfaceContainer = p.surface,
        surfaceContainerHigh = p.elevated, surfaceContainerHighest = p.elevated,
        outline = p.lineStrong, outlineVariant = p.line, error = p.danger, onError = p.canvas,
        inverseSurface = p.text, inverseOnSurface = p.canvas, inversePrimary = p.accentFill,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(
            colorScheme = scheme, typography = type,
            shapes = Shapes(small = RoundedCornerShape(8.dp), medium = RoundedCornerShape(14.dp), large = RoundedCornerShape(20.dp)),
            content = content,
        )
    }
}
