package io.github.csps0.bettermoodle.core

object Version {
    private val number = Regex("\\D*(\\d{1,6}(?:\\.\\d{1,6}){0,3}).*")
    private fun parts(text: String?) = number.matchEntire(text.orEmpty().trim())?.let { it.groupValues[1].split('.').map(String::toInt) }

    /** The number in the name of a release, or null when there is none. */
    fun of(tag: String?): String? = parts(tag)?.joinToString(".")

    /** 1.10 is newer than 1.9, and 1.4 is as old as 1.4.0. */
    fun isNewer(one: String?, than: String?): Boolean {
        val a = parts(one) ?: return false
        val b = parts(than) ?: return false
        for (i in 0 until maxOf(a.size, b.size)) {
            val step = a.getOrElse(i) { 0 }.compareTo(b.getOrElse(i) { 0 })
            if (step != 0) return step > 0
        }
        return false
    }
}
