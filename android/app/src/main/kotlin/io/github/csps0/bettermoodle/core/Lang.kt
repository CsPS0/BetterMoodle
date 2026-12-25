package io.github.csps0.bettermoodle.core

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import java.util.Locale

/** The app's language. The texts in the code are Hungarian; the others are in Words.kt. */
object Lang {
    /** What the setting may be, with the names of the languages as their speakers write them. */
    val ALL = listOf("hu" to "Magyar", "en" to "English", "de" to "Deutsch")
    const val AUTO = "auto"

    private val locales = listOf(Locale.forLanguageTag("hu-HU"), Locale.forLanguageTag("en-GB"), Locale.forLanguageTag("de-DE"))

    /** Which of [ALL]. The screens read it through tr(), so they change with it at once. */
    internal var at by mutableIntStateOf(0)
        private set
    val id get() = ALL[at].first
    val locale get() = locales[at]

    /** [setting] as in the settings; "auto" is the first language of the [phone] that the app speaks, or else English. */
    fun use(setting: String, phone: List<Locale> = emptyList()) {
        val ids = ALL.map { it.first }
        at = ids.indexOf(if (setting in ids) setting else phone.map { it.language }.firstOrNull { it in ids } ?: "en")
    }

    /** A date in the middle of a line. Only Hungarian writes its months and days with small letters there. */
    fun lower(text: String) = if (id == "hu") text.lowercase(locale) else text
}

/** The text in the app's language: tr("{1} fájl", 3). The first number decides between the forms for one and for more. */
fun tr(text: String, vararg values: Any?): String {
    val at = Lang.at
    val found = if (at == 0) text.substringBefore('|') else words[text]?.get(at - 1)?.let { forms ->
        if ('|' !in forms) forms else if ((values.firstOrNull { it is Number } as Number?)?.toLong() == 1L) forms.substringBefore('|') else forms.substringAfter('|')
    } ?: text.substringBefore('|')
    return if (values.isEmpty()) found else place.replace(found) { m -> values.getOrNull(m.groupValues[1].toInt() - 1)?.toString() ?: m.value }
}

private val place = Regex("\\{(\\d)\\}")
