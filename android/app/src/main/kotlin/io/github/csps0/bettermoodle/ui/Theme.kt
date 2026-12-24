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
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.R

enum class ThemeChoice(val label: String) {
    Auto("Rendszer szerint"), Light("Világos"), Midnight("Éjfél"), Oled("Fekete (OLED)"), Catppuccin("Catppuccin")
}

/** Textbook covers, or the app's first look, which the developer settings offer. */
enum class Look(val label: String) { Tankonyv("Tankönyv"), Eredeti("Eredeti") }

/** The extension's design tokens (extension/content/content.css, section 1). */
class Palette(
    val dark: Boolean,
    val canvas: Color, val surface: Color, val elevated: Color, val hover: Color,
    val text: Color, val secondary: Color, val muted: Color,
    val line: Color, val lineStrong: Color,
    val accent: Color, val accentFill: Color, val onAccent: Color,
    val success: Color, val warning: Color, val danger: Color,
    /** The dark band with the covers on it: the top of the main screens, the side menu of the extension. */
    val shell: Color, val onShell: Color,
) {
    /** The same colours for what stands on the shell. */
    val onBand: Palette by lazy {
        fun mix(part: Float) = lerp(shell, onShell, part)
        // The band is dark in the light theme too, where the status colours are made for white.
        val status = if (dark) this else Midnight
        Palette(
            true, shell, shell, mix(0.13f), mix(0.13f), onShell, onShell, mix(0.78f), mix(0.2f), mix(0.5f),
            onShell, accentFill, onAccent, status.success, status.warning, status.danger, shell, onShell,
        )
    }
}

private val Midnight = Palette(
    true, Color(0xFF0C2B29), Color(0xFF133B38), Color(0xFF194440), Color(0xFF1F514C),
    Color(0xFFEDF6F4), Color(0xFFAAC8C3), Color(0xFFA3C2BD), Color(0xFF23524D), Color(0xFF6B9A93),
    Color(0xFFF6C445), Color(0xFFF6C445), Color(0xFF0F2A28), Color(0xFF7FE0AE), Color(0xFFFFB86B), Color(0xFFFFAFA6),
    Color(0xFF082120), Color(0xFFEAF5F2),
)
private val Oled = Palette(
    true, Color(0xFF000000), Color(0xFF0A1B19), Color(0xFF122826), Color(0xFF1D3E3A),
    Color(0xFFF4FAF9), Color(0xFFA6C1BD), Color(0xFF93B0AB), Color(0xFF1C3835), Color(0xFF5F8A84),
    Color(0xFFF6C445), Color(0xFFF6C445), Color(0xFF0F2A28), Color(0xFF7FE0AE), Color(0xFFFFB86B), Color(0xFFFFA79E),
    Color(0xFF051614), Color(0xFFEAF5F2),
)
private val Catppuccin = Palette(
    true, Color(0xFF11111B), Color(0xFF1E1E2E), Color(0xFF292A3C), Color(0xFF393B50),
    Color(0xFFCDD6F4), Color(0xFFA9B0CB), Color(0xFFA3AAC6), Color(0xFF33354A), Color(0xFF747A93),
    Color(0xFF89B4FA), Color(0xFF89B4FA), Color(0xFF11111B), Color(0xFFA6E3A1), Color(0xFFF9E2AF), Color(0xFFF38BA8),
    Color(0xFF181825), Color(0xFFCDD6F4),
)
private val Light = Palette(
    false, Color(0xFFF1F4F3), Color(0xFFFFFFFF), Color(0xFFE8EEEC), Color(0xFFCFE6DF),
    Color(0xFF0F2A28), Color(0xFF47625E), Color(0xFF4E6A66), Color(0xFFD2DDDA), Color(0xFF748F8A),
    Color(0xFF0E4A44), Color(0xFF0E4A44), Color(0xFFFFFFFF), Color(0xFF0B7048), Color(0xFF8A5300), Color(0xFFB3261E),
    Color(0xFF0E4A44), Color(0xFFEAF5F2),
)

private val LocalPalette = staticCompositionLocalOf { Midnight }
private val LocalLook = staticCompositionLocalOf { Look.Tankonyv }

object Bm {
    val colors: Palette @Composable get() = LocalPalette.current
    val type: Typography @Composable get() = MaterialTheme.typography
    /** Buttons, fields and boxes inside a card. */
    val shape: Shape @Composable get() = if (original) RoundedCornerShape(12.dp) else MaterialTheme.shapes.small
    val original: Boolean @Composable get() = LocalLook.current == Look.Eredeti

    /** From the side of the screen to a card or a field, and from the side of a card to its text. The original look has no cards. */
    val edge: Dp @Composable get() = if (original) 20.dp else 12.dp
    val inset: Dp @Composable get() = if (original) 20.dp else 14.dp
}

/** Gabarito from the app itself, so that the letters are the same on every phone. */
@OptIn(ExperimentalTextApi::class)
private val gabarito = FontFamily(listOf(400, 500, 600, 700, 800).map {
    Font(R.font.gabarito, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it)))
})

private val text = TextStyle(fontFamily = gabarito, fontFeatureSettings = "tnum")
private val heading = text.copy(fontWeight = FontWeight.Bold, letterSpacing = (-0.01).em)
private val type = Typography(
    displayMedium = heading.copy(fontSize = 32.sp, lineHeight = 36.sp),
    displaySmall = heading.copy(fontSize = 25.sp, lineHeight = 28.sp),
    headlineLarge = heading.copy(fontSize = 34.sp, lineHeight = 37.sp),
    headlineMedium = heading.copy(fontSize = 30.sp, lineHeight = 33.sp),
    headlineSmall = heading.copy(fontSize = 24.sp, lineHeight = 27.sp),
    titleLarge = heading.copy(fontSize = 20.sp, lineHeight = 24.sp),
    titleMedium = heading.copy(fontSize = 19.sp, lineHeight = 23.sp),
    titleSmall = text.copy(fontSize = 16.5.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = text.copy(fontSize = 16.5.sp, lineHeight = 24.sp),
    bodyMedium = text.copy(fontSize = 15.5.sp, lineHeight = 22.sp),
    bodySmall = text.copy(fontSize = 14.sp, lineHeight = 18.sp),
    labelLarge = text.copy(fontSize = 15.5.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = text.copy(fontSize = 13.sp, lineHeight = 17.sp, fontWeight = FontWeight.Medium),
    labelSmall = text.copy(fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.Medium),
)
private val small = RoundedCornerShape(8.dp)
private val large = RoundedCornerShape(12.dp)

@Composable
fun palette(choice: ThemeChoice, look: Look): Palette {
    val original = look == Look.Eredeti
    val chosen = if (choice != ThemeChoice.Auto) choice else if (isSystemInDarkTheme()) ThemeChoice.Midnight else ThemeChoice.Light
    return when (chosen) {
        ThemeChoice.Light -> if (original) OriginalLight else Light
        ThemeChoice.Oled -> if (original) OriginalOled else Oled
        ThemeChoice.Catppuccin -> if (original) OriginalCatppuccin else Catppuccin
        else -> if (original) OriginalMidnight else Midnight
    }
}

@Composable
fun BmTheme(choice: ThemeChoice, look: Look, content: @Composable () -> Unit) {
    val p = palette(choice, look)
    val original = look == Look.Eredeti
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
    CompositionLocalProvider(LocalPalette provides p, LocalLook provides look) {
        MaterialTheme(
            colorScheme = scheme, typography = if (original) originalType else type,
            shapes = if (original) originalShapes else Shapes(small, small, large, large, large),
            content = content,
        )
    }
}

/** The dark band at the top of every screen, and what stands on it. The original look has none. */
@Composable
fun OnShell(content: @Composable () -> Unit) = if (Bm.original) content() else CompositionLocalProvider(LocalPalette provides Bm.colors.onBand, content = content)
