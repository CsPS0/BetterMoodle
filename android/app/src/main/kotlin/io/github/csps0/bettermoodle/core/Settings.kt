package io.github.csps0.bettermoodle.core

import org.json.JSONArray
import org.json.JSONObject

/** One shape of a cover's picture: which of the five inks, its path, and with a [width] it is a line. */
data class Shape(val ink: Int, val path: String, val width: Float = 0f)

/** Covers somebody made: five colours for each of the eight inks, a way of drawing, pictures for subjects. Any of them may be missing. */
data class CoverPack(val id: String, val name: String, val author: String, val style: String, val inks: List<List<Int>>?, val art: Map<String, List<Shape>>) {
    /** Without these it only has colours. */
    val draws get() = art.isNotEmpty() || style != Settings.PLAIN
}

/** What the user chose for one course: a picture by its name, one of the eight inks, and a shorter [name]. */
data class CourseCovers(val art: String? = null, val ink: Int? = null, val name: String? = null) {
    /** Whether its cover is another one than it would be by itself. */
    val changed get() = art != null || ink != null
}

/**
 * Everything on the settings screens. The names in the JSON are those of the extension (extension/core/state.js),
 * so one code works in both. What only the app has begins with "app".
 */
data class Settings(
    val theme: String = "midnight", val auto: Boolean = true, val light: String = "light", val dark: String = "midnight",
    val accent: Int? = null, val background: Int? = null, val contrast: Boolean = false,
    val pictures: String = "tankonyv", val cover: String = PLAIN, val inks: String = "tankonyv", val coverNames: Boolean = true,
    val themes: List<ThemeSpec> = emptyList(), val packs: List<CoverPack> = emptyList(), val courses: Map<Long, CourseCovers> = emptyMap(),
    val names: Map<String, String> = emptyMap(), // what stands in Moodle to what to show, see Names
    val start: String = "home", val shelf: Boolean = true, val late: Boolean = true, val counts: Boolean = true,
    val progress: Boolean = true, val tabNames: Boolean = true, val wifiOnly: Boolean = false,
    val language: String = Lang.AUTO,
    val notify: Boolean = false, val topics: Set<Topic> = Topic.entries.toSet(), val remind: String = "1d", val offered: Boolean = false, val updates: Boolean = true,
) {
    val remindHours get() = REMIND[remind].orEmpty()

    /** The theme for a phone that is [systemDark] now. */
    fun themeNow(systemDark: Boolean) = find(if (!auto) theme else if (systemDark) dark else light)
    fun find(id: String) = builtInThemes.firstOrNull { it.id == id } ?: themes.firstOrNull { it.id == id } ?: builtInThemes[0]

    /** All of it, for the phone's own storage. */
    fun json(): JSONObject = look().apply {
        put("highContrast", contrast)
        put("customThemes", JSONArray(themes.map(Themes::json)))
        put("coverPacks", JSONArray(packs.map(::json)))
        put("courseStyles", coursesJson())
        put("names", JSONObject(names))
        put("appStart", start)
        put("dashShelf", shelf)
        put("appLate", late)
        put("appCounts", counts)
        put("appProgress", progress)
        put("appTabNames", tabNames)
        put("appWifiOnly", wifiOnly)
        put("appNotify", notify)
        put("appTopicsOff", JSONArray(Topic.entries.filter { it !in topics }.map { it.id })) // so that one from a later version is on
        put("appRemind", remind)
        put("appNotifyOffered", offered)
        put("appUpdates", updates)
        put("language", language)
    }

    /** What was chosen for single courses. */
    fun coursesJson() = JSONObject().apply {
        for ((id, c) in courses) put("$id", JSONObject().apply { c.art?.let { put("art", it) }; c.ink?.let { put("colour", it) }; c.name?.let { put("name", it) } })
    }
    fun withCourses(raw: JSONObject?) = copy(courses = courses(raw))

    private fun look() = JSONObject().apply {
        put("theme", theme)
        put("themeAuto", auto)
        put("themeLight", light)
        put("themeDark", dark)
        put("customAccent", accent?.let(Themes::hex).orEmpty())
        put("customBg", background?.let(Themes::hex).orEmpty())
        put("coverSet", pictures)
        put("coverStyle", cover)
        put("coverInks", inks)
        put("coverLabels", coverNames)
    }

    /** These settings with what [raw] changes in them. Anyone can write a code, so only what may be there counts. */
    fun with(raw: JSONObject): Settings {
        fun id(key: String, now: String) = (raw.opt(key) as? String)?.takeIf(plainId::matches) ?: now
        fun on(key: String, now: Boolean) = raw.opt(key) as? Boolean ?: now
        fun colour(key: String, now: Int?) = if (raw.opt(key) == "") null else Themes.colour(raw.opt(key)) ?: now
        return copy(
            theme = id("theme", theme), auto = on("themeAuto", auto), light = id("themeLight", light), dark = id("themeDark", dark),
            accent = colour("customAccent", accent), background = colour("customBg", background), contrast = on("highContrast", contrast),
            pictures = id("coverSet", pictures), cover = id("coverStyle", cover), inks = id("coverInks", inks), coverNames = on("coverLabels", coverNames),
            start = (raw.opt("appStart") as? String)?.takeIf { it in STARTS } ?: start, shelf = on("dashShelf", shelf), late = on("appLate", late),
            counts = on("appCounts", counts), progress = on("appProgress", progress), tabNames = on("appTabNames", tabNames), wifiOnly = on("appWifiOnly", wifiOnly),
            language = (raw.opt("language") as? String)?.takeIf { given -> given == Lang.AUTO || Lang.ALL.any { it.first == given } } ?: language,
            notify = on("appNotify", notify), topics = raw.optJSONArray("appTopicsOff")?.let { off -> Topic.entries.filter { t -> (0 until off.length()).none { off.opt(it) == t.id } }.toSet() } ?: topics,
            remind = (raw.opt("appRemind") as? String)?.takeIf { it in REMIND } ?: remind, offered = on("appNotifyOffered", offered), updates = on("appUpdates", updates),
        )
    }

    /** The user's shorter names, where [titles] are what Moodle calls the courses. */
    fun namesFor(titles: Map<Long, String>) = Names(names, courses.mapNotNull { (id, c) -> c.name?.let { id to it } }.toMap(), titles)

    // ---- Codes -----------------------------------------------------------------------------------

    /** The look as a code: colours and covers, with the user's own ones that it uses. [original] is the app's first look. */
    fun share(original: Boolean): String = ShareCode.encode("setup", JSONObject().apply {
        put("settings", look().put("look", if (original) "eredeti" else "tankonyv"))
        put("themes", JSONArray(themes.filter { it.id in setOf(theme, light, dark) }.map(Themes::json)))
        put("packs", JSONArray(packs.filter { it.id == cover || it.id == inks }.map(::json)))
    })

    /** What came of a code: the settings with it, what to tell the user, and which look it asks for, if any. */
    class Received(val settings: Settings, val message: String, val original: Boolean? = null)

    /** Takes from a code what this app can show. @throws CodeException */
    fun receive(text: String): Received {
        val data = ShareCode.decode(text)
        return when (data.optString("kind")) {
            "theme" -> {
                val theme = Themes.clean(data.optJSONObject("theme"))?.copy(id = Themes.newId(OWN_THEME)) ?: throw CodeException(tr("Ebből a témából hiányoznak a színek."))
                Received(choose(theme.id).copy(themes = themes + theme), tr("Téma hozzáadva: {1}", theme.name))
            }
            "covers" -> {
                val pack = pack(data.optJSONObject("pack"))?.copy(id = Themes.newId(OWN_PACK)) ?: throw CodeException(tr("Ebben a csomagban nincs használható rajz vagy szín."))
                Received(copy(packs = packs + pack, cover = if (pack.draws) pack.id else cover, inks = if (pack.inks != null) pack.id else inks), tr("Borítócsomag hozzáadva: {1}", pack.name))
            }
            "setup" -> {
                val given = data.optJSONObject("settings") ?: JSONObject()
                val fresh = own(data.optJSONArray("themes"), Themes::clean)
                val freshPacks = own(data.optJSONArray("packs"), ::pack)
                // How the app works stays the user's own; a full backup from the extension has more in it than a look.
                val kept = with(given).copy(contrast = contrast, start = start, shelf = shelf, late = late, counts = counts, progress = progress, tabNames = tabNames, wifiOnly = wifiOnly, language = language, notify = notify, topics = topics, remind = remind, offered = offered, updates = updates)
                Received(
                    kept.copy(
                        themes = themes.filter { old -> fresh.none { it.id == old.id } } + fresh, packs = packs.filter { old -> freshPacks.none { it.id == old.id } } + freshPacks,
                        courses = courses + courses(data.optJSONObject("courses")).mapValues { (id, c) -> courses[id]?.let { CourseCovers(c.art ?: it.art, c.ink ?: it.ink, c.name ?: it.name) } ?: c }, names = Names.clean(names + Names.clean(data.optJSONObject("names"))),
                    ),
                    tr("A színek és a borítók betöltve. Ami csak a bővítményben van meg, az kimaradt."),
                    when (given.opt("look")) { "eredeti" -> true; "tankonyv" -> false; else -> null },
                )
            }
            "plugin" -> throw CodeException(tr("A kiegészítők csak a böngészőbővítményben működnek."))
            else -> throw CodeException(tr("Ezt a fajta kódot ez a változat nem ismeri."))
        }
    }

    /** One theme by day and by night, without the single colours that were changed on another one. */
    fun choose(id: String) = copy(theme = id, auto = false, accent = null, background = null)

    fun without(theme: ThemeSpec) = copy(
        themes = themes.filter { it.id != theme.id }, theme = if (this.theme == theme.id) "midnight" else this.theme, light = if (light == theme.id) "light" else light, dark = if (dark == theme.id) "midnight" else dark,
    )

    fun without(pack: CoverPack) = copy(packs = packs.filter { it.id != pack.id }, cover = if (cover == pack.id) PLAIN else cover, inks = if (inks == pack.id) "tankonyv" else inks)

    companion object {
        const val PLAIN = "sik"
        const val OWN_THEME = "sajat"
        const val OWN_PACK = "csomag"
        /** The reminders before a deadline, in hours. */
        val REMIND = mapOf("3h" to listOf(3), "1d" to listOf(24), "1d3h" to listOf(24, 3), "2d" to listOf(48))
        val STARTS = listOf("home", "calendar", "tasks", "courses")
        private val plainId = Regex("[a-z0-9-]{1,40}")
        private val packId = Regex("csomag-[a-z0-9]{4,24}")
        private val inkNames = listOf("ground", "shade", "main", "light", "dark")
        private val drawable = Regex("\\s*M[-+MmLlHhVvCcSsQqTtAaZz0-9eE.,\\s]*")
        // A cover is 100 wide. Dashes along a line of a million would keep the phone busy for seconds. The extension has the same limits.
        private const val LONGEST = 20_000 // characters in a picture
        private const val FARTHEST = 40_000.0 // units that the pen travels in a picture

        fun from(json: JSONObject) = Settings().with(json).copy(
            themes = own(json.optJSONArray("customThemes"), Themes::clean, Int.MAX_VALUE), packs = own(json.optJSONArray("coverPacks"), ::pack, Int.MAX_VALUE), courses = courses(json.optJSONObject("courseStyles")),
            names = Names.clean(json.optJSONObject("names")),
        )

        /** A code may bring 40 at once; what the user has already is never cut. */
        private fun <T : Any> own(list: JSONArray?, one: (JSONObject?) -> T?, most: Int = 40) = (0 until minOf(list?.length() ?: 0, most)).mapNotNull { one(list!!.optJSONObject(it)) }

        private fun courses(raw: JSONObject?): Map<Long, CourseCovers> = raw?.keys()?.asSequence()?.take(500)?.mapNotNull { key ->
            val id = key.takeIf { it.length <= 12 && it.all(Char::isDigit) }?.toLongOrNull() ?: return@mapNotNull null
            val one = raw.optJSONObject(key) ?: return@mapNotNull null
            val chosen = CourseCovers((one.opt("art") as? String)?.takeIf(plainId::matches), (one.opt("colour") as? Int)?.takeIf { it in 0..7 }, Themes.plain(one.opt("name"), Names.SHORT).ifEmpty { null })
            (id to chosen).takeIf { chosen != CourseCovers() }
        }?.toMap().orEmpty()

        /** A pack from somebody else, with only what can be drawn, or null when there is nothing in it. */
        fun pack(raw: JSONObject?): CoverPack? {
            if (raw == null) return null
            val rows = raw.optJSONArray("inks")
            val inks = (0 until (rows?.length() ?: 0)).mapNotNull { row ->
                val five = rows!!.optJSONArray(row)?.takeIf { it.length() == 5 } ?: return@mapNotNull null
                (0..4).map { Themes.colour(five.opt(it)) ?: return@mapNotNull null }
            }.take(8)
            val art = pictures(raw.optJSONObject("art"))
            if (inks.isEmpty() && art.isEmpty()) return null
            return CoverPack(
                raw.optString("id").takeIf(packId::matches) ?: Themes.newId(OWN_PACK), Themes.plain(raw.opt("name"), 40).ifEmpty { tr("Névtelen csomag") }, Themes.plain(raw.opt("author"), 40),
                (raw.opt("style") as? String)?.takeIf(plainId::matches) ?: PLAIN, if (inks.isEmpty()) null else List(8) { inks[it % inks.size] }, art,
            )
        }

        /** Drawings by the name of the subject. */
        fun pictures(raw: JSONObject?): Map<String, List<Shape>> =
            raw?.keys()?.asSequence()?.filter(plainId::matches)?.take(60)?.associateWith { shapes(raw.optJSONArray(it)) }?.filterValues { it.isNotEmpty() }.orEmpty()

        /** The drawings that come with the app. They need no checks, which would take more than a second on a phone. */
        fun ownPictures(raw: JSONObject): Map<String, List<Shape>> = raw.keys().asSequence().associateWith { subject ->
            val list = raw.getJSONArray(subject)
            (0 until list.length()).map(list::getJSONArray).map { Shape(it.getInt(0), it.getString(1), it.optDouble(2, 0.0).toFloat()) }
        }

        private fun shapes(list: JSONArray?): List<Shape> {
            var letters = LONGEST
            var units = FARTHEST
            return (0 until minOf(list?.length() ?: 0, 60)).mapNotNull { i ->
                val shape = list!!.optJSONArray(i) ?: return@mapNotNull null
                val ink = (shape.opt(0) as? Int ?: inkNames.indexOf(shape.opt(0))).takeIf { it in 0..4 } ?: return@mapNotNull null
                val path = (shape.opt(1) as? String)?.takeIf { it.length < 6000 && it.length <= letters && drawable.matches(it) } ?: return@mapNotNull null
                val far = PathTravel.of(path)
                if (far > units) return@mapNotNull null
                letters -= path.length
                units -= far
                Shape(ink, path, (shape.opt(2) as? Number)?.toFloat()?.takeIf { it > 0 }?.coerceAtMost(40f) ?: 0f)
            }
        }

        private fun json(pack: CoverPack) = JSONObject().apply {
            put("id", pack.id)
            put("name", pack.name)
            put("author", pack.author)
            put("style", pack.style)
            if (pack.inks != null) put("inks", JSONArray(pack.inks.map { row -> JSONArray(row.map(Themes::hex)) }))
            if (pack.art.isNotEmpty()) put("art", JSONObject().apply {
                for ((key, shapes) in pack.art) put(key, JSONArray(shapes.map { s -> JSONArray(listOf(s.ink, s.path) + if (s.width > 0) listOf(s.width.toDouble()) else emptyList()) }))
            })
        }
    }
}
