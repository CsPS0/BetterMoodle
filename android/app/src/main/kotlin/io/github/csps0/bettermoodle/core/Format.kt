package io.github.csps0.bettermoodle.core

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

object Format {
    /** How each language of the app writes a date. */
    private class Dates(locale: Locale, monthDay: String, shortMonthDay: String, monthYear: String, shortDate: String, longDate: String, val weekdays: List<String>) {
        private fun of(pattern: String, locale: Locale) = DateTimeFormatter.ofPattern(pattern, locale)
        val dayName = of("EEEE", locale)
        val monthDay = of(monthDay, locale)
        val shortMonthDay = of(shortMonthDay, locale)
        val monthYear = of(monthYear, locale)
        val shortDate = of(shortDate, locale)
        val longDate = of(longDate, locale)
        val full = of("$shortDate, HH:mm", locale)
    }

    // In the order of Lang.ALL.
    private val dates = listOf(
        Dates(Locale.forLanguageTag("hu-HU"), "MMMM d.", "MMM d.", "yyyy. MMMM", "yyyy. MMM d.", "yyyy. MMMM d.", listOf("H", "K", "Sze", "Cs", "P", "Szo", "V")),
        Dates(Locale.forLanguageTag("en-GB"), "d MMMM", "d MMM", "MMMM yyyy", "d MMM yyyy", "d MMMM yyyy", listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")),
        Dates(Locale.forLanguageTag("de-DE"), "d. MMMM", "d. MMM", "MMMM yyyy", "d. MMM yyyy", "d. MMMM yyyy", listOf("Mo", "Di", "Mi", "Do", "Fr", "Sa", "So")),
    )
    private val own get() = dates[Lang.at]
    private val clock = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
    val weekdays get() = own.weekdays

    private fun at(seconds: Long) = Instant.ofEpochSecond(seconds).atZone(ZoneId.systemDefault())
    fun now() = System.currentTimeMillis() / 1000
    fun date(seconds: Long): LocalDate = at(seconds).toLocalDate()
    fun time(seconds: Long): String = at(seconds).format(clock)
    fun dateTime(seconds: Long): String = at(seconds).format(own.full)
    fun month(date: LocalDate): String = date.format(own.monthYear)

    fun day(date: LocalDate, today: LocalDate = LocalDate.now()): String = when (ChronoUnit.DAYS.between(today, date)) {
        0L -> tr("Ma")
        1L -> tr("Holnap")
        -1L -> tr("Tegnap")
        in 2..6 -> date.format(own.dayName).replaceFirstChar { it.titlecase(Lang.locale) }
        else -> if (date.year == today.year) date.format(own.monthDay).replaceFirstChar { it.titlecase(Lang.locale) } else date.format(own.longDate)
    }

    /** Fits a narrow column: "Tegnap", "Dec. 22." */
    fun shortDay(date: LocalDate, today: LocalDate = LocalDate.now()): String =
        if (ChronoUnit.DAYS.between(today, date) in -1..1) day(date, today) else date.format(own.shortMonthDay).replaceFirstChar { it.titlecase(Lang.locale) }

    /** For lists that reach back: "Tegnap", "Szept. 22.", "2025. nov. 3." */
    fun listDay(date: LocalDate, today: LocalDate = LocalDate.now()): String =
        if (date.year == today.year || ChronoUnit.DAYS.between(today, date) in -1..1) shortDay(date, today) else date.format(own.shortDate)

    /** The date itself, where the day's name stands beside it: "december 25." */
    fun plainDay(date: LocalDate): String = date.format(own.monthDay)

    fun longDay(date: LocalDate, today: LocalDate = LocalDate.now()): String {
        val name = day(date, today)
        val plain = date.format(own.monthDay)
        return if (name.equals(plain, true) || date.year != today.year) name else "$name, $plain"
    }

    /** The end of a deadline's row, in two lines: "Holnap" and "20:00", or "2 napja lejárt" and "dec. 22." */
    class DueSide(val main: String, val small: String, val late: Boolean = false, val soon: Boolean = false)

    /** The same words as dueSide() in the extension's tasks.js. */
    fun dueSide(due: Long, now: Long): DueSide {
        val date = date(due)
        val today = date(now)
        val days = ChronoUnit.DAYS.between(today, date)
        return when {
            due < now && days >= -1 -> DueSide(if (days == 0L) tr("Ma lejárt") else tr("Tegnap lejárt"), time(due), late = true)
            due < now -> DueSide(tr("{1} napja lejárt", -days), Lang.lower(listDay(date, today)), late = true)
            else -> DueSide(if (days in 2..6) day(date, today) else listDay(date, today), time(due), soon = due - now < 86400)
        }
    }

    fun ago(seconds: Long, now: Long = now()): String = when (val d = now - seconds) {
        in Long.MIN_VALUE until 60 -> tr("most")
        in 60 until 3600 -> tr("{1} perce", d / 60)
        in 3600 until 86400 -> tr("{1} órája", d / 3600)
        else -> day(date(seconds))
    }

    /** "2 nap 3 óra" */
    fun span(seconds: Long): String {
        val s = kotlin.math.abs(seconds)
        val d = s / 86400
        val h = s % 86400 / 3600
        val m = s % 3600 / 60
        return when {
            d >= 7 || d > 0 && h == 0L -> tr("{1} nap", d)
            d > 0 -> tr("{1} nap {2} óra", d, h)
            h > 0 -> if (m > 0) tr("{1} óra {2} perc", h, m) else tr("{1} óra", h)
            else -> tr("{1} perc", m)
        }
    }

    fun size(bytes: Long): String = when {
        bytes <= 0 -> ""
        bytes < 1024 -> "$bytes B"
        bytes < 1024 * 1024 -> "${bytes / 1024} KB"
        bytes < 1024L * 1024 * 1024 -> String.format(Lang.locale, "%.1f MB", bytes / 1048576.0)
        else -> String.format(Lang.locale, "%.2f GB", bytes / 1073741824.0)
    }
}
