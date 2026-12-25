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
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.toArgb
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
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.ThemeSpec
import io.github.csps0.bettermoodle.core.Themes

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
) {
    /** The same colours for what stands on the band at the top of the main screens, which is a surface itself. */
    val onBand: Palette by lazy {
        Palette(dark, surface, surface, hover, hover, text, secondary, muted, line, lineStrong, accent, accentFill, onAccent, success, warning, danger)
    }
}

private val Midnight = Palette(
    true, Color(0xFF09090B), Color(0xFF121215), Color(0xFF18181C), Color(0xFF222228),
    Color(0xFFF4F4F5), Color(0xFFA1A1AA), Color(0xFF85858F), Color(0x14FFFFFF), Color(0x29FFFFFF),
    Color(0xFF6CA8FF), Color(0xFF2563EB), Color(0xFFFFFFFF), Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
)
private val Oled = Palette(
    true, Color(0xFF000000), Color(0xFF0A0A0C), Color(0xFF131317), Color(0xFF1C1C22),
    Color(0xFFF8FAFC), Color(0xFF94A3B8), Color(0xFF7A889C), Color(0x17FFFFFF), Color(0x2EFFFFFF),
    Color(0xFF34C796), Color(0xFF10B981), Color(0xFF03140D), Color(0xFF34C796), Color(0xFFF5AE3D), Color(0xFFF87171),
)
private val Catppuccin = Palette(
    true, Color(0xFF11111B), Color(0xFF181825), Color(0xFF1E1E2E), Color(0xFF313244),
    Color(0xFFCDD6F4), Color(0xFFA6ADC8), Color(0xFF8E94AE), Color(0xFF313244), Color(0xFF45475A),
    Color(0xFF89B4FA), Color(0xFF89B4FA), Color(0xFF11111B), Color(0xFFA6E3A1), Color(0xFFF9E2AF), Color(0xFFF38BA8),
)
private val Light = Palette(
    false, Color(0xFFF4F4F5), Color(0xFFFFFFFF), Color(0xFFF8F8FA), Color(0xFFEFEFF2),
    Color(0xFF18181B), Color(0xFF52525B), Color(0xFF6B6B75), Color(0xFFE4E4E7), Color(0xFFD4D4D8),
    Color(0xFF2563EB), Color(0xFF2563EB), Color(0xFFFFFFFF), Color(0xFF047857), Color(0xFFB45309), Color(0xFFC81E1E),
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

private val written = mapOf("midnight" to Midnight, "oled" to Oled, "catppuccin" to Catppuccin, "light" to Light)

/** The colours of a theme. Those of the first four are written out above, the others are worked out. */
fun paletteOf(theme: ThemeSpec): Palette = written[theme.id] ?: Themes.derive(theme).map(::rgb).let { c ->
    Palette(theme.dark, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10], c[11], c[12], c[13], c[14])
}

/** The theme that the settings ask for, with the single colours the user changed on top of it. */
fun palette(settings: Settings, systemDark: Boolean): Palette = with(paletteOf(settings.themeNow(systemDark))) {
    val own = settings.accent
    fun between(from: Color, to: Color, part: Double) = rgb(Themes.mix(from.toArgb() and 0xFFFFFF, to.toArgb() and 0xFFFFFF, part))
    if (own == null && settings.background == null && !settings.contrast) return this
    Palette(
        dark, settings.background?.let { rgb(Themes.pageColour(it, text.toArgb() and 0xFFFFFF)) } ?: canvas, surface, elevated, hover,
        text, if (settings.contrast) between(text, surface, 0.08) else secondary, if (settings.contrast) between(text, surface, 0.16) else muted,
        if (settings.contrast) between(surface, text, 0.42) else line, if (settings.contrast) between(surface, text, 0.66) else lineStrong,
        own?.let(::rgb) ?: accent, own?.let(::rgb) ?: accentFill, own?.let { rgb(Themes.readableOn(it)) } ?: onAccent, success, warning, danger,
    )
}

@Composable
fun BmTheme(settings: Settings, look: Look, content: @Composable () -> Unit) {
    val systemDark = isSystemInDarkTheme()
    val p = remember(settings, systemDark) { palette(settings, systemDark) }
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

/** The band at the top of every screen, and what stands on it. The original look has none. */
@Composable
fun OnShell(content: @Composable () -> Unit) = if (Bm.original) content() else CompositionLocalProvider(LocalPalette provides Bm.colors.onBand, content = content)
