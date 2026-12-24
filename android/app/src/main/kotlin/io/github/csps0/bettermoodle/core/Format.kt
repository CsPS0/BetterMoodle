package io.github.csps0.bettermoodle.core

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

object Format {
    private val hu: Locale = Locale.forLanguageTag("hu")
    private val clock = DateTimeFormatter.ofPattern("HH:mm", hu)
    private val dayName = DateTimeFormatter.ofPattern("EEEE", hu)
    private val monthDay = DateTimeFormatter.ofPattern("MMMM d.", hu)
    private val shortMonthDay = DateTimeFormatter.ofPattern("MMM d.", hu)
    private val full = DateTimeFormatter.ofPattern("yyyy. MMM d., HH:mm", hu)
    private val monthYear = DateTimeFormatter.ofPattern("yyyy. MMMM", hu)
    val weekdays = listOf("H", "K", "Sze", "Cs", "P", "Szo", "V")

    private fun at(seconds: Long) = Instant.ofEpochSecond(seconds).atZone(ZoneId.systemDefault())
    fun now() = System.currentTimeMillis() / 1000
    fun date(seconds: Long): LocalDate = at(seconds).toLocalDate()
    fun time(seconds: Long): String = at(seconds).format(clock)
    fun dateTime(seconds: Long): String = at(seconds).format(full)
    fun month(date: LocalDate): String = date.format(monthYear)

    fun day(date: LocalDate, today: LocalDate = LocalDate.now()): String = when (ChronoUnit.DAYS.between(today, date)) {
        0L -> "Ma"
        1L -> "Holnap"
        -1L -> "Tegnap"
        in 2..6 -> date.format(dayName).replaceFirstChar { it.titlecase(hu) }
        else -> if (date.year == today.year) date.format(monthDay).replaceFirstChar { it.titlecase(hu) } else date.format(DateTimeFormatter.ofPattern("yyyy. MMMM d.", hu))
    }

    /** The first letter or digit of a course's name, for its square and its blocks. */
    fun letter(name: String) = name.firstOrNull { it.isLetterOrDigit() }?.toString()?.uppercase(hu).orEmpty()

    /** Fits a narrow column: "Tegnap", "Dec. 22." */
    fun shortDay(date: LocalDate, today: LocalDate = LocalDate.now()): String =
        if (ChronoUnit.DAYS.between(today, date) in -1..1) day(date, today) else date.format(shortMonthDay).replaceFirstChar { it.titlecase(hu) }

    /** For lists that reach back: "Tegnap", "Szept. 22.", "2025. nov. 3." */
    fun listDay(date: LocalDate, today: LocalDate = LocalDate.now()): String =
        if (date.year == today.year || ChronoUnit.DAYS.between(today, date) in -1..1) shortDay(date, today) else "${date.year}. ${date.format(shortMonthDay)}"

    fun longDay(date: LocalDate, today: LocalDate = LocalDate.now()): String {
        val name = day(date, today)
        val plain = date.format(monthDay)
        return if (name.equals(plain, true) || date.year != today.year) name else "$name, $plain"
    }

    fun ago(seconds: Long, now: Long = now()): String = when (val d = now - seconds) {
        in Long.MIN_VALUE until 60 -> "most"
        in 60 until 3600 -> "${d / 60} perce"
        in 3600 until 86400 -> "${d / 3600} órája"
        else -> day(date(seconds))
    }

    /** "2 nap 3 óra" */
    fun span(seconds: Long): String {
        val s = kotlin.math.abs(seconds)
        val d = s / 86400
        val h = s % 86400 / 3600
        val m = s % 3600 / 60
        return when {
            d >= 7 || d > 0 && h == 0L -> "$d nap"
            d > 0 -> "$d nap $h óra"
            h > 0 -> if (m > 0) "$h óra $m perc" else "$h óra"
            else -> "$m perc"
        }
    }

    fun size(bytes: Long): String = when {
        bytes <= 0 -> ""
        bytes < 1024 -> "$bytes B"
        bytes < 1024 * 1024 -> "${bytes / 1024} KB"
        bytes < 1024L * 1024 * 1024 -> String.format(hu, "%.1f MB", bytes / 1048576.0)
        else -> String.format(hu, "%.2f GB", bytes / 1073741824.0)
    }
}
