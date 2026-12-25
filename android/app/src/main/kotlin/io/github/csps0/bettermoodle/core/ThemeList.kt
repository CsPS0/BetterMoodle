// Written by scripts/covers.mjs from extension/core/themes.js. Do not edit by hand.
package io.github.csps0.bettermoodle.core

val builtInThemes = listOf(
    ThemeSpec("midnight", "Éjfél", true, 0x09090B, 0x6CA8FF, surface = 0x121215, text = 0xF4F4F5, fill = 0x2563EB),
    ThemeSpec("light", "Világos", false, 0xF4F4F5, 0x2563EB, surface = 0xFFFFFF, text = 0x18181B, fill = 0x2563EB),
    ThemeSpec("oled", "Fekete (OLED)", true, 0x000000, 0x34C796, surface = 0x0A0A0C, text = 0xF8FAFC, fill = 0x10B981),
    ThemeSpec("catppuccin", "Catppuccin", true, 0x11111B, 0x89B4FA, surface = 0x181825, text = 0xCDD6F4, fill = 0x89B4FA),
    ThemeSpec("tabla", "Iskolai tábla", true, 0x0F1F1A, 0xF6C445, surface = 0x17302A, text = 0xEEF5F0, fill = 0xF6C445),
    ThemeSpec("tinta", "Tinta", true, 0x0A1020, 0x8FB4FF, surface = 0x121B33, text = 0xE8EEFC, fill = 0x3F6FE0),
    ThemeSpec("szilva", "Szilva", true, 0x160D1C, 0xE29BFF, surface = 0x22152B, text = 0xF6ECFB, fill = 0xB04BD8),
    ThemeSpec("kave", "Kávé", true, 0x17110D, 0xE6AB73, surface = 0x231A14, text = 0xF5EBE0, fill = 0xD98E4A),
    ThemeSpec("naplemente", "Naplemente", true, 0x1D0E17, 0xFF9D6C, surface = 0x2C1622, text = 0xFFEEE6, fill = 0xFF7A45),
    ThemeSpec("sarkfeny", "Sarkfény", true, 0x0C1518, 0x6FE3C4, surface = 0x142226, text = 0xE6F4F1, fill = 0x2FBF9B),
    ThemeSpec("neon", "Neon", true, 0x08060F, 0xFF6AD5, surface = 0x120E1F, text = 0xF4F0FF, fill = 0xFF3CC7),
    ThemeSpec("papir", "Papír", false, 0xEFE8DA, 0x9A4A17, surface = 0xFBF7EE, text = 0x2B241A, fill = 0xA8511B),
    ThemeSpec("fuzet", "Füzet", false, 0xE9EEF7, 0x1C48B8, surface = 0xFDFDFB, text = 0x16244A, fill = 0x1C48B8, danger = 0xC3263A),
    ThemeSpec("menta", "Menta", false, 0xE2F0EA, 0x0B6F56, surface = 0xFAFFFC, text = 0x12302A, fill = 0x0C7A5F),
    ThemeSpec("levendula", "Levendula", false, 0xEBE7F6, 0x6A45C4, surface = 0xFDFCFF, text = 0x29213F, fill = 0x7350CF),
    ThemeSpec("cseresznye", "Cseresznyevirág", false, 0xF9E7EC, 0xB8295A, surface = 0xFFFBFC, text = 0x3D1A26, fill = 0xC93468),
    ThemeSpec("barack", "Barack", false, 0xFBE9DD, 0xB04512, surface = 0xFFFCF9, text = 0x3A2115, fill = 0xC4501A),
    ThemeSpec("kontraszt", "Nagy kontraszt", true, 0x000000, 0xFFE14D, surface = 0x000000, text = 0xFFFFFF, fill = 0xFFE14D, tokens = mapOf("--bg-elevated" to 0x141414, "--bg-hover" to 0x2B2B2B, "--text-secondary" to 0xFFFFFF, "--text-muted" to 0xE2E2E2, "--border-subtle" to 0x8C8C8C, "--border-strong" to 0xFFFFFF)),
)
