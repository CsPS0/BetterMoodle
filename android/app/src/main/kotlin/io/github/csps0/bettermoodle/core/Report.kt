package io.github.csps0.bettermoodle.core

import java.net.URLEncoder

/**
 * What somebody who found a mistake sends, as in the extension's report.js: two questions, and what is needed to find
 * it. The user's name, the school's address and the courses are never in it, nor the name of a theme of their own.
 */
object Report {
    private const val NEW = "https://github.com/CsPS0/BetterMoodle/issues/new"

    /** @param phone "Android 14, Samsung SM-S911B" */
    fun text(version: String, phone: String, theme: ThemeSpec, original: Boolean): String {
        val look = if (builtInThemes.any { it.id == theme.id }) theme.shown else tr("saját téma")
        return listOf(
            tr("Mi történt?"), "", "",
            tr("Mit csináltál előtte?"), "", "",
            "BetterMoodle $version (Android)",
            phone,
            tr("Nyelv: {1}", Lang.locale.toLanguageTag()),
            tr("Kinézet: {1}", if (original) look + ", " + tr("eredeti") else look),
        ).joinToString("\n")
    }

    /** GitHub's page for a new report with the text in it. */
    fun address(report: String) = "$NEW?body=" + URLEncoder.encode(report, "UTF-8").replace("+", "%20")
}
