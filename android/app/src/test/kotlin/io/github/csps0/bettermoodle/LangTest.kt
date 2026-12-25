package io.github.csps0.bettermoodle

import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.core.words
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale

/** The app in Hungarian, English and German. */
class LangTest {
    @After fun hungarian() = Lang.use("hu")

    private val source = File("src/main/kotlin").walk().filter { it.extension == "kt" && it.name !in setOf("Words.kt", "Html.kt") }.toList()
    private val comment = Regex("""//[^\n]*|/\*[\s\S]*?\*/""")

    /** Whoever writes a new text in the code has to give it to the table as well. */
    @Test fun everyTextIsTranslated() {
        val missing = source.flatMap { file ->
            val code = file.readText().replace(comment, "")
            val shown = Regex("""\btr\("((?:[^"\\]|\\.)*)"""").findAll(code).map { it.groupValues[1] }
            val hungarian = Regex(""""([^"\n$]*[áéíóöőúüűÁÉÍÓÖŐÚÜŰ][^"\n$]*)"""").findAll(code).map { it.groupValues[1] }
            (shown + hungarian).filter { it !in words }.map { "${file.name}: $it" }
        }
        assertEquals(emptyList<String>(), missing)
        assertTrue(source.size > 30)
    }

    @Test fun translationsFitTheirTexts() {
        val place = Regex("""\{\d\}""")
        for ((text, both) in words) {
            assertEquals(text, 2, both.size)
            for (one in both) {
                assertTrue(text, one.isNotBlank())
                for (form in one.split('|')) assertEquals(text, place.findAll(text).map { it.value }.toSet(), place.findAll(form).map { it.value }.toSet())
            }
        }
    }

    @Test fun formsForOneAndForMore() {
        assertEquals("1 fájl", tr("{1} fájl", 1))
        Lang.use("en")
        assertEquals(listOf("1 file", "2 files", "0 files"), listOf(1, 2, 0).map { tr("{1} fájl", it) })
        assertEquals("1 day 5 h", Format.span(86400 + 5 * 3600L))
        Lang.use("de")
        assertEquals(listOf("1 Datei", "2 Dateien"), listOf(1L, 2L).map { tr("{1} fájl", it) })
        assertEquals("Diskutálás", tr("Diskutálás")) // not in the table
        // The same Hungarian word in two meanings, and a text from outside that looks like a place.
        assertEquals(listOf("Design", "Thema"), listOf(tr("Téma"), tr("Téma|fórum")))
        assertEquals("Löschen: {2}.pdf", tr("Törlés: {1}", "{2}.pdf"))
        Lang.use("hu")
        assertEquals("Téma", tr("Téma|fórum"))
    }

    @Test fun languageOfThePhone() {
        fun of(setting: String, vararg phone: String) = Lang.use(setting, phone.map(Locale::forLanguageTag)).let { Lang.id }
        assertEquals("hu", of("auto", "hu-HU"))
        assertEquals("de", of("auto", "fr-FR", "de-AT", "en-US"))
        assertEquals("en", of("auto", "fr-FR"))
        assertEquals("en", of("auto"))
        assertEquals("hu", of("hu", "en-US"))
        assertEquals("en", of("xx", "pl"))
    }

    @Test fun dates() {
        val today = LocalDate.of(2026, 12, 24)
        fun at(day: LocalDate) = day.atTime(LocalTime.of(20, 5)).atZone(ZoneId.systemDefault()).toEpochSecond()
        val christmas = LocalDate.of(2026, 12, 25)
        fun all() = listOf(
            Format.longDay(christmas, today), Format.day(LocalDate.of(2026, 12, 27), today), Format.dateTime(at(christmas)), Format.month(christmas),
            Format.listDay(LocalDate.of(2025, 11, 3), today), Format.dueSide(at(today.minusDays(2)), at(today)).let { "${it.main}, ${it.small}" },
        )
        assertEquals(listOf("Holnap, december 25.", "Vasárnap", "2026. dec. 25., 20:05", "2026. december", "2025. nov. 3.", "2 napja lejárt, dec. 22."), all())
        Lang.use("en")
        assertEquals(listOf("Tomorrow, 25 December", "Sunday", "25 Dec 2026, 20:05", "December 2026", "3 Nov 2025", "2 days overdue, 22 Dec"), all())
        Lang.use("de")
        assertEquals(listOf("Morgen, 25. Dezember", "Sonntag", "25. Dez. 2026, 20:05", "Dezember 2026", "3. Nov. 2025", "2 Tage überfällig, 22. Dez."), all())
    }
}
