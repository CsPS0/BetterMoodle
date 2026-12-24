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
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.R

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
        return courseColours[if (id <= 0) 0 else ((id * 2654435761L ushr 8) % courseColours.size).toInt()]
    }

    companion object {
        /** Ink on any of these reads at 8:1 or better, so they are the same in every theme. */
        private val courseColours = listOf(0xFF52C3F0, 0xFF8FD660, 0xFFFFC21F, 0xFFFF8FB8, 0xFFB9A2FF, 0xFF3FD0B6, 0xFFFF9F5A, 0xFFC6D23A).map { Color(it) }
        val onCourse = Color(0xFF12151F)
    }
}

private val Midnight = Palette(
    true, Color(0xFF171A26), Color(0xFF171A26), Color(0xFF212536), Color(0xFF2C3145),
    Color(0xFFF3F5FA), Color(0xFFB4BBCF), Color(0xFF959DB5), Color(0xFF383E54), Color(0xFF6E7692),
    Color(0xFFF3F5FA), Color(0xFFF3F5FA), Color(0xFF171A26), Color(0xFF6FD9A4), Color(0xFFFFC04D), Color(0xFFFF8C96),
)
private val Oled = Palette(
    true, Color(0xFF000000), Color(0xFF000000), Color(0xFF12141C), Color(0xFF1E2230),
    Color(0xFFF8FAFC), Color(0xFFB0B7C9), Color(0xFF8D95AB), Color(0xFF2A2F40), Color(0xFF646C86),
    Color(0xFFF8FAFC), Color(0xFFF8FAFC), Color(0xFF000000), Color(0xFF6FD9A4), Color(0xFFFFC04D), Color(0xFFFF8C96),
)
private val Catppuccin = Palette(
    true, Color(0xFF11111B), Color(0xFF181825), Color(0xFF1E1E2E), Color(0xFF313244),
    Color(0xFFCDD6F4), Color(0xFFA6ADC8), Color(0xFF8E94AE), Color(0xFF313244), Color(0xFF6C7086),
    Color(0xFF89B4FA), Color(0xFF89B4FA), Color(0xFF11111B), Color(0xFFA6E3A1), Color(0xFFF9E2AF), Color(0xFFF38BA8),
)
private val Light = Palette(
    false, Color(0xFFFFFFFF), Color(0xFFFFFFFF), Color(0xFFEEF0F4), Color(0xFFE4E7EE),
    Color(0xFF12151F), Color(0xFF4A5266), Color(0xFF5F677A), Color(0xFFD3D8E2), Color(0xFF8A92A6),
    Color(0xFF12151F), Color(0xFF12151F), Color(0xFFFFFFFF), Color(0xFF0B7A4B), Color(0xFF9A5B00), Color(0xFFC4182E),
)

private val LocalPalette = staticCompositionLocalOf { Midnight }

object Bm {
    val colors: Palette @Composable get() = LocalPalette.current
    val type: Typography @Composable get() = MaterialTheme.typography
    val shape: Shape @Composable get() = MaterialTheme.shapes.small
}

/** Archivo from the app itself, so that the letters are the same on every phone. [width] is per cent of the normal width. */
@OptIn(ExperimentalTextApi::class)
private fun archivo(width: Float, vararg weights: Int) = FontFamily(weights.map {
    Font(R.font.archivo, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it), FontVariation.width(width)))
})

private val text = TextStyle(fontFamily = archivo(100f, 400, 500, 600, 700, 800), fontFeatureSettings = "tnum")
private val heading = TextStyle(fontFamily = archivo(88f, 800), fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.015).em, fontFeatureSettings = "tnum")
private val narrow = TextStyle(fontFamily = archivo(75f, 800), fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.01).em, fontFeatureSettings = "tnum")
private val type = Typography(
    // Narrow figures: times, day numbers, grades and what is left until a deadline.
    displayMedium = narrow.copy(fontSize = 34.sp, lineHeight = 37.sp),
    displaySmall = narrow.copy(fontSize = 25.sp, lineHeight = 27.sp),
    headlineLarge = heading.copy(fontSize = 34.sp, lineHeight = 37.sp),
    headlineMedium = heading.copy(fontSize = 30.sp, lineHeight = 33.sp),
    headlineSmall = heading.copy(fontSize = 24.sp, lineHeight = 28.sp),
    titleLarge = heading.copy(fontSize = 20.sp, lineHeight = 24.sp),
    titleMedium = heading.copy(fontSize = 18.sp, lineHeight = 22.sp),
    titleSmall = text.copy(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = text.copy(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = text.copy(fontSize = 15.sp, lineHeight = 21.sp),
    bodySmall = text.copy(fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = text.copy(fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.Bold),
    labelMedium = text.copy(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
    labelSmall = text.copy(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium),
)
private val corner = RoundedCornerShape(3.dp)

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
            shapes = Shapes(corner, corner, corner, corner, corner),
            content = content,
        )
    }
}
