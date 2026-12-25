// Written by scripts/covers.mjs from extension/core/ui.js. Do not edit by hand.
package io.github.csps0.bettermoodle.ui

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.Color
import io.github.csps0.bettermoodle.R

/** An icon the app can have in the launcher. Each is an activity-alias in the manifest, and one of them is on. */
enum class AppIcon(val label: String, val alias: String, @param:DrawableRes val drawing: Int, val back: Color) {
    Klasszikus("Klasszikus", "MainActivity", R.drawable.ic_launcher_foreground, Color(0xFF09090B)),
    Vilagos("Világos", "IconVilagos", R.drawable.icon_vilagos, Color(0xFFFFFFFF)),
    Kek("Kék", "IconKek", R.drawable.icon_kek, Color(0xFF2563EB)),
    Konyv("Piros tankönyv", "IconKonyv", R.drawable.icon_konyv, Color(0xFFFFE2A8)),
    Sarga("Sárga tankönyv", "IconSarga", R.drawable.icon_sarga, Color(0xFF2746A6)),
    Zold("Zöld tankönyv", "IconZold", R.drawable.icon_zold, Color(0xFF0F4452)),
    Tabla("Iskolai tábla", "IconTabla", R.drawable.icon_tabla, Color(0xFF1F4A3C)),
    Fuzet("Füzetlap", "IconFuzet", R.drawable.icon_fuzet, Color(0xFFFDFDF9)),
    Tervrajz("Tervrajz", "IconTervrajz", R.drawable.icon_tervrajz, Color(0xFF1C4A8F)),
    Neon("Neonfény", "IconNeon", R.drawable.icon_neon, Color(0xFF12081F)),
    Pixel("Pixel", "IconPixel", R.drawable.icon_pixel, Color(0xFF1B2A49)),
    Polc("Könyvespolc", "IconPolc", R.drawable.icon_polc, Color(0xFF23262F)),
    Ceruza("Ceruza", "IconCeruza", R.drawable.icon_ceruza, Color(0xFF7CC7EA)),
    Bagoly("Bagoly", "IconBagoly", R.drawable.icon_bagoly, Color(0xFF8D6BD8)),
    Matrica("Matrica", "IconMatrica", R.drawable.icon_matrica, Color(0xFFE8326F)),
}
