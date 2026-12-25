package io.github.csps0.bettermoodle.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.AppActivity
import io.github.csps0.bettermoodle.core.CodeException
import io.github.csps0.bettermoodle.core.CourseCovers
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.ShareCode
import io.github.csps0.bettermoodle.core.ThemeSpec
import io.github.csps0.bettermoodle.core.Themes
import io.github.csps0.bettermoodle.core.builtInThemes
import io.github.csps0.bettermoodle.core.shown
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.AppIcon
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.BookCover
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.Cover
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.CoverRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.LocalReveal
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.Revealing
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.coverStyles
import io.github.csps0.bettermoodle.ui.coverSubjects
import io.github.csps0.bettermoodle.ui.inkSets
import io.github.csps0.bettermoodle.ui.otherCovers
import io.github.csps0.bettermoodle.ui.paletteOf
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rgb
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/* The settings: a contents page of books, and a page for each. */

// ---- Pieces ----------------------------------------------------------------------------------------

@Composable
internal fun SettingsPage(title: String, content: @Composable ColumnScope.() -> Unit) = Revealing {
    Screen(title) { Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp), content = content) }
}

@Composable
internal fun Hint(text: String) = Text(text, Modifier.padding(horizontal = 20.dp, vertical = 8.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)

@Composable
internal fun SwitchRow(title: String, subtitle: String?, on: Boolean, first: Boolean = true, last: Boolean = true, onChange: (Boolean) -> Unit) = CardRow(first, last) {
    Row(
        Modifier.fillMaxWidth().toggleable(on, role = Role.Switch, onValueChange = onChange).heightIn(min = 60.dp).padding(horizontal = Bm.inset, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = Bm.type.titleSmall, color = Bm.colors.text)
            if (subtitle != null) Text(subtitle, Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
        }
        Switch(
            on, null, colors = SwitchDefaults.colors(
                checkedTrackColor = Bm.colors.accentFill, checkedThumbColor = Bm.colors.onAccent, uncheckedTrackColor = Bm.colors.elevated,
                uncheckedThumbColor = Bm.colors.muted, uncheckedBorderColor = Bm.colors.lineStrong,
            ),
        )
    }
}

/** One of a few, by its id: a list with a circle at each. */
@Composable
internal fun OneOf(options: List<Pair<String, String>>, chosen: String, onChoose: (String) -> Unit) = Column(Modifier.selectableGroup()) {
    options.forEachIndexed { i, (id, name) ->
        CardRow(i == 0, i == options.lastIndex) {
            Row(
                Modifier.fillMaxWidth().selectable(chosen == id, role = Role.RadioButton) { onChoose(id) }.heightIn(min = 52.dp).padding(horizontal = Bm.inset, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(name, Modifier.weight(1f), style = Bm.type.titleSmall, color = Bm.colors.text)
                RadioButton(chosen == id, null)
            }
        }
    }
}

/** Choices that show what they are, [columns] beside each other. Without [named], their names are only read out. */
@Composable
private fun <T> Gallery(choices: List<T>, chosen: T?, columns: Int, height: Dp, name: (T) -> String, onChoose: (T) -> Unit, named: Boolean = true, picture: @Composable (T) -> Unit) =
    Column(Modifier.padding(horizontal = 12.dp).selectableGroup(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for (row in choices.chunked(columns)) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for (choice in row) {
                val on = choice == chosen
                Column(Modifier.weight(1f).clip(tile).selectable(on, role = Role.RadioButton) { onChoose(choice) }.then(if (named) Modifier else Modifier.semantics { contentDescription = name(choice) })) {
                    Box(
                        Modifier.fillMaxWidth().height(height).clip(tile).background(Bm.colors.surface)
                            .border(if (on) 2.dp else 1.dp, if (on) Bm.colors.accent else Bm.colors.line, tile),
                        Alignment.Center,
                    ) {
                        picture(choice)
                        if (on) Box(Modifier.align(Alignment.TopEnd).padding(7.dp).size(20.dp).background(Bm.colors.accentFill, CircleShape), Alignment.Center) {
                            Icon(Icons.Check, null, Modifier.size(12.dp), tint = Bm.colors.onAccent)
                        }
                    }
                    if (named) Text(
                        name(choice), Modifier.fillMaxWidth().padding(horizontal = 2.dp, vertical = 5.dp), style = Bm.type.labelMedium, color = if (on) Bm.colors.text else Bm.colors.secondary,
                        textAlign = TextAlign.Center, maxLines = if (' ' in name(choice)) 2 else 1, overflow = TextOverflow.Ellipsis,
                        // A long word gets smaller: a second line would begin in the middle of it.
                        autoSize = TextAutoSize.StepBased(minFontSize = 8.sp, maxFontSize = Bm.type.labelMedium.fontSize, stepSize = 0.5.sp),
                    )
                }
            }
            repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
        }
    }

private val tile = RoundedCornerShape(12.dp)

/** The app in a theme, as small as a stamp. */
@Composable
private fun MiniApp(theme: ThemeSpec, inks: List<List<Int>>) {
    val p = remember(theme) { paletteOf(theme) }
    Column(Modifier.fillMaxSize().background(p.canvas)) {
        Box(Modifier.fillMaxWidth().height(20.dp).background(p.surface), Alignment.CenterStart) {
            Box(Modifier.padding(start = 9.dp).size(34.dp, 5.dp).background(p.text, CircleShape))
        }
        Column(Modifier.padding(start = 9.dp, end = 9.dp, top = 8.dp).background(p.surface, RoundedCornerShape(4.dp)).padding(6.dp), Arrangement.spacedBy(5.dp)) {
            for ((i, length) in listOf(3 to 0.9f, 1 to 0.6f)) Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(9.dp, 12.dp).background(rgb(inks[i][0]), RoundedCornerShape(1.5.dp)))
                Box(Modifier.padding(start = 6.dp).fillMaxWidth(length).height(4.dp).background(p.secondary, CircleShape))
            }
        }
        Spacer(Modifier.weight(1f))
        Box(Modifier.padding(start = 9.dp, bottom = 9.dp).size(38.dp, 11.dp).background(p.accentFill, CircleShape), Alignment.Center) {
            Box(Modifier.size(18.dp, 3.dp).background(p.onAccent, CircleShape))
        }
    }
}

@Composable
private fun RemoveDialog(title: String, text: String, onClose: () -> Unit, onRemove: () -> Unit) = AlertDialog(
    onDismissRequest = onClose,
    title = { Text(title, style = Bm.type.titleMedium) },
    text = { Text(text, style = Bm.type.bodyMedium) },
    confirmButton = { TextButton({ onClose(); onRemove() }) { Text(tr("Törlés"), color = Bm.colors.danger) } },
    dismissButton = { TextButton(onClose) { Text(tr("Mégse")) } },
    containerColor = Bm.colors.elevated,
)

// ---- Contents --------------------------------------------------------------------------------------

private class Page(val route: String, val title: String, val cover: String, val ink: Int, val icon: ImageVector)

@Composable
fun SettingsScreen() = SettingsPage(tr("Beállítások")) {
    val app = LocalApp.current
    LaunchedEffect(Unit) { withContext(Dispatchers.Default) { Cover.sets } } // so that the page of the covers opens at once
    val nav = LocalNav.current
    val s = app.settings
    val original = Bm.original
    val pages = listOfNotNull(
        Page("theme", tr("Téma"), "temak", 3, Icons.Theme) to if (s.auto) tr("Ahogy a telefon van beállítva") else s.find(s.theme).shown,
        if (original) null else Page("covers", tr("Borítók"), "boritok", 2, Icons.Book) to tr("{1} rajz, {2} színek", styleName(s), inkName(s)),
        if (original) null else Page("courses", tr("Kurzusok"), "tananyag", 4, Icons.Folder) to tr("Más rajz vagy szín egy-egy kurzusnak"),
        Page("names", tr("Nevek"), "nevek", 5, Icons.Pencil) to tr("Rövid név kurzusoknak, tanároknak"),
        Page("notify", tr("Értesítések"), "emlekezteto", 1, Icons.Bell) to (if (s.notify) tr("Bekapcsolva") else tr("Kikapcsolva")),
        Page("home", tr("Kezdőlap és menü"), "elrendezes", 6, Icons.Home) to tr("Mivel nyílik meg, és mi látszik rajta"),
        Page("language", tr("Nyelv (Language)"), "nyelv", 5, Icons.Globe) to (if (s.language == Lang.AUTO) tr("Automatikus") else Lang.ALL.first { it.first == s.language }.second),
        Page("icon", tr("Alkalmazásikon"), "ikonok", 0, Icons.Star) to tr(app.icon.label),
        Page("share", tr("Megosztás"), "mentes", 7, Icons.Link) to tr("Témák, borítók és kinézetek kódja"),
    )
    Spacer(Modifier.height(12.dp))
    pages.forEachIndexed { i, (page, now) ->
        CardRow(i == 0, i == pages.lastIndex) {
            val open = { nav.go("settings/${page.route}") }
            if (original) ItemRow(page.title, subtitle = now, icon = page.icon, onClick = open) { Chevron() }
            else Row(Modifier.fillMaxWidth().clickable(onClick = open).padding(start = 10.dp, end = 14.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                BookCover(remember(s, page) { Cover.of(page.cover, Cover.inksOf(s)[page.ink], s) }, Modifier.size(38.dp, 50.dp))
                Column(Modifier.weight(1f).padding(horizontal = 13.dp)) {
                    Text(page.title, style = Bm.type.titleSmall, color = Bm.colors.text)
                    Text(now, Modifier.padding(top = 1.dp), style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Chevron()
            }
        }
    }
}

private fun styleName(s: Settings) = coverStyles.firstOrNull { it.id == s.cover }?.let { tr(it.name) } ?: s.packs.firstOrNull { it.id == s.cover }?.name ?: tr(coverStyles[0].name)
private fun inkName(s: Settings) = inkSets.firstOrNull { it.id == s.inks }?.let { tr(it.name) } ?: s.packs.firstOrNull { it.id == s.inks }?.name ?: tr(inkSets[0].name)

// ---- Theme -----------------------------------------------------------------------------------------

private val accents = listOf(0x2563EB, 0x0E9F9A, 0x10B981, 0x84A814, 0xEAB308, 0xF97316, 0xE11D48, 0xEC4899, 0xA855F7, 0x6D5BD0, 0x8B5E3C)

@Composable
fun ThemeScreen() = SettingsPage(tr("Téma")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val reveal = LocalReveal.current
    val s = app.settings
    val inks = Cover.inksOf(s)
    var picking by remember { mutableStateOf(false) }

    Spacer(Modifier.height(12.dp))
    SwitchRow(tr("Ahogy a telefon van beállítva"), tr("Nappal a világos, este a sötét téma, amit itt választasz."), s.auto) { on -> reveal { app.change(s.copy(auto = on)) } }
    for (dark in listOf(false, true)) {
        SectionTitle(if (s.auto) (if (dark) tr("Este") else tr("Nappal")) else if (dark) tr("Sötét témák") else tr("Világos témák"))
        val chosen = if (s.auto) (if (dark) s.dark else s.light) else s.theme
        Gallery((builtInThemes + s.themes).filter { it.dark == dark }, s.find(chosen), 3, 112.dp, { it.shown }, { theme ->
            reveal { app.change(if (s.auto) (if (dark) s.copy(dark = theme.id, accent = null, background = null) else s.copy(light = theme.id, accent = null, background = null)) else s.choose(theme.id)) }
        }) { MiniApp(it, inks) }
    }

    SectionTitle(tr("Kiemelőszín"))
    CardRow {
        Column(Modifier.fillMaxWidth().padding(horizontal = Bm.inset, vertical = 12.dp).selectableGroup(), Arrangement.spacedBy(4.dp)) {
            val own = s.accent != null && s.accent !in accents
            for (row in (listOf(null) + accents).chunked(6)) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                for (colour in row) Dot(colour?.let(::rgb), if (colour == null) tr("A téma színe") else tr("Kiemelőszín: {1}", Themes.hex(colour)), s.accent == colour) { reveal { app.change(s.copy(accent = colour)) } }
            }
            SideButton(if (own) tr("Saját szín: {1}", Themes.hex(s.accent!!)) else tr("Saját szín keverése"), Modifier.fillMaxWidth().padding(top = 6.dp)) { picking = true }
        }
    }
    Spacer(Modifier.height(12.dp))
    SwitchRow(tr("Nagyobb kontraszt"), tr("Erősebb vonalak és jól látszó mellékes szövegek."), s.contrast) { on -> app.change(s.copy(contrast = on)) }

    SectionTitle(tr("Saját témák"))
    s.themes.forEachIndexed { i, theme ->
        CardRow(i == 0, i == s.themes.lastIndex) {
            ItemRow(theme.name, subtitle = theme.author.ifEmpty { null }?.let { tr("Készítette: {1}", it) }, onClick = { nav.go("settings/theme/${theme.id}") }) { Text(tr("Szerkesztés"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
        }
    }
    SideButton(tr("Új téma"), Modifier.fillMaxWidth().padding(horizontal = 12.dp).padding(top = if (s.themes.isEmpty()) 0.dp else 12.dp), Icons.Theme) { nav.go("settings/theme/uj") }

    if (picking) ColourDialog(tr("Kiemelőszín"), s.accent ?: accents[0], { picking = false }) { colour -> picking = false; reveal { app.change(s.copy(accent = colour)) } }
}

/** One colour to choose, or without a colour the theme's own. */
@Composable
private fun Dot(colour: Color?, label: String, on: Boolean, onChoose: () -> Unit) = Box(
    Modifier.size(48.dp).clip(CircleShape).selectable(on, role = Role.RadioButton, onClick = onChoose).semantics { contentDescription = label }, Alignment.Center,
) {
    Box(
        Modifier.size(34.dp).background(colour ?: Bm.colors.elevated, CircleShape).border(if (on) 3.dp else 1.dp, if (on) Bm.colors.text else Bm.colors.lineStrong, CircleShape), Alignment.Center,
    ) { if (colour == null) Icon(Icons.Theme, null, Modifier.size(18.dp), tint = Bm.colors.secondary) }
}

private val parts = listOf("Háttér", "Kártyák és menü", "Szöveg", "Linkek", "Gombok")
private val partTokens = listOf(setOf("--bg-canvas"), setOf("--bg-surface"), setOf("--text-primary"), setOf("--accent"), setOf("--accent-fill", "--accent-fg"))

/** A theme of the user's own: five colours, from which the rest is worked out. [id] is "uj" for a new one. */
@Composable
fun ThemeEditScreen(id: String) = SettingsPage(if (id == "uj") tr("Új téma") else tr("Téma szerkesztése")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val reveal = LocalReveal.current
    val s = app.settings
    val old = remember { s.themes.firstOrNull { it.id == id } }
    // A new one begins from the colours that are there now.
    val systemDark = isSystemInDarkTheme()
    val base = remember { old ?: s.themeNow(systemDark) }
    // What its maker set by hand comes before what is worked out, so that is what the user sees and changes here.
    val first = remember { with(base) { val c = Themes.derive(this); listOf(c[0], c[1], c[4], tokens["--accent"] ?: accent, tokens["--accent-fill"] ?: fill ?: accent) } }
    var name by rememberSaveable { mutableStateOf(old?.name.orEmpty()) }
    var dark by rememberSaveable { mutableStateOf(base.dark) }
    var colours by rememberSaveable { mutableStateOf(first) }
    var picking by remember { mutableStateOf<Int?>(null) }
    var removing by remember { mutableStateOf(false) }
    val now = ThemeSpec(
        old?.id ?: "sajat-uj00", name.trim().ifEmpty { tr("Saját témám") }, dark, colours[0], colours[3], surface = colours[1], text = colours[2], fill = colours[4],
        success = old?.success, warning = old?.warning, danger = old?.danger, tokens = old?.tokens.orEmpty().filterKeys { token -> partTokens.withIndex().none { (i, own) -> token in own && colours[i] != first[i] } }, author = old?.author.orEmpty(),
    )

    Box(Modifier.padding(start = 12.dp, end = 12.dp, top = 14.dp).fillMaxWidth().height(170.dp).clip(tile).border(1.dp, Bm.colors.line, tile)) { MiniScreen(now) }
    Spacer(Modifier.height(14.dp))
    Field(name, { name = it.take(40) }, tr("A téma neve"), Modifier.padding(horizontal = 12.dp))
    SectionTitle(tr("Színek"))
    parts.forEachIndexed { i, part ->
        CardRow(i == 0, false) {
            ItemRow(tr(part), subtitle = Themes.hex(colours[i]), onClick = { picking = i }) { Box(Modifier.size(34.dp).background(rgb(colours[i]), CircleShape).border(1.dp, Bm.colors.lineStrong, CircleShape)) }
        }
    }
    SwitchRow(tr("Sötét téma"), tr("A halvány szövegek és a vonalak ehhez igazodnak."), dark, first = false) { dark = it }
    Hint(tr("A többi színt az alkalmazás számolja ki, úgy, hogy minden szöveg olvasható maradjon."))

    MainButton(tr("Mentés és használat"), Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
        val saved = if (old != null) now else now.copy(id = Themes.newId(Settings.OWN_THEME))
        // The theme of the day or of the night stays that.
        val inUse = s.auto && saved.id in setOf(s.light, s.dark)
        reveal { app.change((if (inUse) s else s.choose(saved.id)).copy(themes = if (old != null) s.themes.map { if (it.id == old.id) saved else it } else s.themes + saved)) }
        if (old == null) nav.back()
        nav.message(tr("Mentve: {1}", saved.name))
    }
    if (old != null) Row(Modifier.padding(horizontal = 12.dp), Arrangement.spacedBy(10.dp)) {
        val send = rememberSender()
        SideButton(tr("Megosztás"), Modifier.weight(1f), Icons.Link) { send(ShareCode.encode("theme", JSONObject().put("theme", Themes.json(now)))) }
        SideButton(tr("Törlés"), Modifier.weight(1f), Icons.Trash) { removing = true }
    }
    if (removing && old != null) RemoveDialog(tr("Törlöd a témát?"), tr("{1} csak a kódjával hozható vissza, ha korábban megosztottad.", old.name), { removing = false }) { app.change(s.without(old)); nav.back() }

    picking?.let { i -> ColourDialog(tr(parts[i]), colours[i], { picking = null }) { colour -> colours = colours.mapIndexed { n, old -> if (n == i) colour else old }; picking = null } }
}

/** What a theme does to a list, for the editor. */
@Composable
private fun MiniScreen(theme: ThemeSpec) {
    val p = remember(theme) { paletteOf(theme) }
    val inks = Cover.inksOf(LocalApp.current.settings)
    Column(Modifier.fillMaxSize().background(p.canvas)) {
        Text(tr("Szia, Anna!"), Modifier.fillMaxWidth().background(p.surface).padding(horizontal = 16.dp, vertical = 9.dp), style = Bm.type.titleMedium, color = p.text)
        Column(Modifier.padding(12.dp).fillMaxWidth().background(p.surface, RoundedCornerShape(10.dp)).padding(12.dp), Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(24.dp, 32.dp).background(rgb(inks[1][0]), RoundedCornerShape(3.dp)))
                Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                    Text(tr("Szorgalmi feladat"), style = Bm.type.titleSmall, color = p.text, maxLines = 1)
                    Text(tr("Matematika"), style = Bm.type.bodySmall, color = p.muted, maxLines = 1)
                }
                Text(tr("Holnap"), style = Bm.type.labelLarge, color = p.warning)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(tr("Beadás"), Modifier.background(p.accentFill, RoundedCornerShape(8.dp)).padding(horizontal = 14.dp, vertical = 6.dp), style = Bm.type.labelLarge, color = p.onAccent)
                Text(tr("Megnyitás"), style = Bm.type.labelLarge, color = p.accent)
            }
        }
    }
}

/** What Android's own dialogs leave for their content. With a field in it, a dialog whose content follows its width can be measured over and over. */
internal val dialogWidth = 272.dp

/** Hue, strength and brightness, or the number of a colour. */
@Composable
private fun ColourDialog(title: String, start: Int, onClose: () -> Unit, onPick: (Int) -> Unit) {
    val first = remember { FloatArray(3).also { android.graphics.Color.colorToHSV(start or 0xFF000000.toInt(), it) } }
    var hue by remember { mutableFloatStateOf(first[0]) }
    var strength by remember { mutableFloatStateOf(first[1]) }
    var light by remember { mutableFloatStateOf(first[2]) }
    var written by remember { mutableStateOf(Themes.hex(start)) }
    fun colourOf(h: Float, s: Float, v: Float) = android.graphics.Color.HSVToColor(floatArrayOf(h, s, v)) and 0xFFFFFF
    // The number as it was given, until a slider moves: turning it there and back could change it a little.
    val colour = Themes.colour(written) ?: colourOf(hue, strength, light)
    fun slid() { written = Themes.hex(colourOf(hue, strength, light)) }

    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title, style = Bm.type.titleMedium) },
        text = {
            Column(Modifier.width(dialogWidth).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Box(Modifier.fillMaxWidth().height(64.dp).background(rgb(colour), Bm.shape).border(1.dp, Bm.colors.lineStrong, Bm.shape))
                Track(tr("Szín"), hue / 360, (0..6).map { rgb(colourOf(it * 60f % 360, 1f, 1f)) }) { hue = minOf(it * 360, 359.9f); slid() }
                Track(tr("Erősség"), strength, listOf(0f, 1f).map { rgb(colourOf(hue, it, light)) }) { strength = it; slid() }
                Track(tr("Fényerő"), light, listOf(0f, 1f).map { rgb(colourOf(hue, strength, it)) }) { light = it; slid() }
                Field(written, { text ->
                    written = text.take(7)
                    Themes.colour(written)?.let { c -> FloatArray(3).also { android.graphics.Color.colorToHSV(c or 0xFF000000.toInt(), it) }.let { (h, s, v) -> hue = h; strength = s; light = v } }
                }, tr("Színkód"))
            }
        },
        confirmButton = { TextButton({ onPick(colour) }) { Text(tr("Kész")) } },
        dismissButton = { TextButton(onClose) { Text(tr("Mégse")) } },
        containerColor = Bm.colors.elevated,
    )
}

@Composable
private fun Track(label: String, value: Float, colours: List<Color>, onChange: (Float) -> Unit) = Column {
    Text(label, style = Bm.type.labelMedium, color = Bm.colors.secondary)
    Box(contentAlignment = Alignment.Center) {
        Box(Modifier.fillMaxWidth().height(14.dp).background(Brush.horizontalGradient(colours), CircleShape).border(1.dp, Bm.colors.lineStrong, CircleShape))
        Slider(
            value, onChange, Modifier.semantics { contentDescription = label },
            colors = SliderDefaults.colors(thumbColor = Bm.colors.text, activeTrackColor = Color.Transparent, inactiveTrackColor = Color.Transparent, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
        )
    }
}

// ---- Covers ----------------------------------------------------------------------------------------

@Composable
fun CoversScreen() = SettingsPage(tr("Borítók")) {
    val app = LocalApp.current
    val s = app.settings
    var remove by remember { mutableStateOf<String?>(null) }

    SectionTitle(tr("Képek"))
    Gallery(Cover.sets, Cover.sets.firstOrNull { it.id == s.pictures } ?: Cover.sets[0], 2, 104.dp, { tr(it.name) }, { app.change(s.copy(pictures = it.id)) }) { set ->
        ThreeBooks(s.copy(pictures = set.id), s.cover, "fizika", "biologia", "matek")
    }
    if (s.packs.any { it.id == s.cover && it.art.isNotEmpty() }) Hint(tr("A kiválasztott csomagnak saját rajzai vannak. Ezek a képek ott látszanak, ahol abban nincs."))
    SectionTitle(tr("Rajzstílus"))
    val styles = coverStyles.map { it.id to tr(it.name) } + s.packs.filter { it.draws }.map { it.id to it.name }
    Gallery(styles, styles.firstOrNull { it.first == s.cover } ?: styles[0], 3, 104.dp, { it.second }, { app.change(s.copy(cover = it.first)) }) { (style) ->
        ThreeBooks(s, style, "tortenelem", "kemia", "matek")
    }
    SectionTitle(tr("Színek"))
    val sets = inkSets.map { it.id to tr(it.name) } + s.packs.filter { it.inks != null }.map { it.id to it.name }
    Gallery(sets, sets.firstOrNull { it.first == s.inks } ?: sets[0], 3, 76.dp, { it.second }, { app.change(s.copy(inks = it.first)) }) { (id) ->
        Row(Modifier.height(48.dp), Arrangement.spacedBy(2.dp), Alignment.Bottom) {
            Cover.inksOf(s, id).forEachIndexed { i, ink ->
                Column(Modifier.width(9.dp).fillMaxHeight(spines[i]).background(rgb(ink[0]), RoundedCornerShape(1.5.dp)).padding(top = 6.dp)) { Box(Modifier.fillMaxWidth().height(6.dp).background(rgb(ink[2]))) }
            }
        }
    }
    Spacer(Modifier.height(16.dp))
    SwitchRow(tr("Név a borítókon"), tr("A kezdőlapi könyvekre a kurzus neve is rákerül."), s.coverNames) { app.change(s.copy(coverNames = it)) }

    if (s.packs.isNotEmpty()) SectionTitle(tr("Saját csomagok"))
    s.packs.forEachIndexed { i, pack ->
        CardRow(i == 0, i == s.packs.lastIndex) {
            ItemRow(pack.name, subtitle = pack.author.ifEmpty { null }?.let { tr("Készítette: {1}", it) }) { IconAction(Icons.Trash, tr("Törlés: {1}", pack.name)) { remove = pack.id } }
        }
    }
    Hint(tr("Új csomagot a Megosztás oldalon, egy kód beillesztésével adhatsz hozzá."))

    s.packs.firstOrNull { it.id == remove }?.let { pack ->
        RemoveDialog(tr("Törlöd a csomagot?"), tr("{1} a kódjával bármikor újra hozzáadható.", pack.name), { remove = null }) { app.change(s.without(pack)) }
    }
}

/** Three books that lean on each other show more than one. */
@Composable
private fun ThreeBooks(s: Settings, style: String, vararg pictures: String) = Box(Modifier.size(100.dp, 72.dp)) {
    val inks = Cover.inksOf(s)
    pictures.forEachIndexed { i, art ->
        BookCover(remember(s, style, art) { Cover.of(art, inks[listOf(4, 3, 1)[i]], s, style) }, Modifier.offset(x = (4 + 18 * i).dp, y = (12 - 6 * i).dp).size((41 + 5 * i).dp, (54 + 6 * i).dp))
    }
}

private val spines = listOf(0.86f, 1f, 0.78f, 0.94f, 0.82f, 1f, 0.74f, 0.9f)

@Composable
fun CourseCoversScreen() = Screen(tr("Kurzusok")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val courses = rememberCourses(app.session ?: return@Screen)
    LoadedList(courses) {
        val all = courses.data.orEmpty()
        item(key = "hint") { Hint(tr("Válassz egy kurzust, és adj neki más rajzot vagy színt.")) }
        cardItems(all.size, key = { all[it].id }) { i ->
            CoverRow(all[i].id, all[i].name, app.names.course(all[i].id, all[i].name), if (app.settings.courses[all[i].id]?.changed == true) tr("Átállítva") else "", { nav.go("settings/course/${all[i].id}") }) { Chevron() }
        }
    }
}

/** The courses that had the same picture when this was opened: one that has another by now stays, and can still be changed. */
@Composable
fun SameCoversScreen() = Screen(tr("Egyforma borítók")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val courses = rememberCourses(app.session ?: return@Screen)
    val current = courses.data?.filter { !it.isPast(Format.now()) }
    val ids = rememberSaveable(current != null) { Cover.twins(current.orEmpty(), app.settings).flatten().map { it.id }.toLongArray() }
    LoadedList(courses) {
        if (current == null) return@LoadedList
        val open = Cover.twins(current, app.settings).isNotEmpty()
        val all = ids.toList().mapNotNull { id -> current.firstOrNull { it.id == id } }
        item(key = "hint") { Hint(if (open) tr("Ezeken a kurzusokon ugyanaz a rajz van. Válassz némelyiknek másikat, vagy hagyd őket így.") else tr("Minden kurzusod borítóján más a rajz.")) }
        cardItems(all.size, key = { all[it].id }) { i ->
            CoverRow(all[i].id, all[i].name, app.names.course(all[i].id, all[i].name), "", { nav.go("settings/course/${all[i].id}") }) { Chevron() }
        }
    }
}

@Composable
fun CourseCoverScreen(id: Long) = SettingsPage(tr("Borító")) {
    val app = LocalApp.current
    val s = app.settings
    val name = app.courseNames[id].orEmpty()
    val own = s.courses[id] ?: CourseCovers()
    fun set(chosen: CourseCovers) = app.change(s.copy(courses = if (chosen == CourseCovers()) s.courses - id else s.courses + (id to chosen)))

    Box(Modifier.fillMaxWidth().padding(top = 18.dp), Alignment.Center) { CourseCover(id, Modifier.size(118.dp, 156.dp), name, labelled = true) }
    if (own.changed) TextButton({ set(CourseCovers(name = own.name)) }, Modifier.align(Alignment.CenterHorizontally)) { Text(tr("Vissza az eredetire"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
    val ink = own.ink ?: Cover.colourOf(id)
    SectionTitle(tr("Szín"))
    Gallery((0..7).toList(), ink, 8, 52.dp, { tr("{1}. szín", it + 1) }, { set(own.copy(ink = it)) }, named = false) { i -> Box(Modifier.fillMaxSize().background(rgb(Cover.inksOf(s)[i][0]))) }
    SectionTitle(tr("Rajz"))
    val others = rememberCourses(app.session ?: return@SettingsPage).data.orEmpty().filter { it.id != id && !it.isPast(Format.now()) }
    val taken = remember(others, s) { others.map { Cover.shapesOf(Cover.artOf(it.id, it.name, s), s) }.toSet() }
    if (taken.isNotEmpty()) Hint(tr("A halvány rajzok már egy másik kurzusodon vannak."))
    val arts = coverSubjects + otherCovers
    Gallery(arts, arts.firstOrNull { it.subject == Cover.artOf(id, name, s) }, 4, 96.dp, { tr(it.title) }, { set(own.copy(art = it.subject)) }) { art ->
        val used = tr("már egy másik kurzusodon van")
        val here = remember(s, taken) { Cover.shapesOf(art.subject, s) in taken }
        BookCover(
            remember(s, art) { Cover.of(art.subject, Cover.inksOf(s)[ink], s) },
            Modifier.size(56.dp, 74.dp).then(if (!here) Modifier else Modifier.alpha(if (art.subject == Cover.artOf(id, name, s)) 1f else 0.38f).semantics { contentDescription = used }),
        )
    }
}

// ---- Home, icon, sharing ---------------------------------------------------------------------------

@Composable
fun HomeSettingsScreen() = SettingsPage(tr("Kezdőlap és menü")) {
    val app = LocalApp.current
    val s = app.settings
    SectionTitle(tr("Ezzel nyílik meg"))
    val starts = listOf("home" to tr("Kezdőlap"), "calendar" to tr("Naptár"), "tasks" to tr("Feladatok"), "courses" to tr("Kurzusok"))
    OneOf(starts, s.start) { app.change(s.copy(start = it)) }
    Hint(tr("A következő indításkor számít."))
    SectionTitle(tr("Kezdőlap"))
    if (!Bm.original) {
        SwitchRow(tr("Könyvespolc"), tr("A kurzusaid könyvei a lap tetején."), s.shelf, last = false) { app.change(s.copy(shelf = it)) }
        SwitchRow(tr("Teendők a könyvek alatt"), tr("Mennyi határidő vár egy kurzusban."), s.counts, first = false, last = false) { app.change(s.copy(counts = it)) }
    }
    SwitchRow(tr("Lejárt határidők"), tr("Ami már lejárt, de még nincs kész."), s.late, first = Bm.original) { app.change(s.copy(late = it)) }
    SectionTitle(tr("Listák és menü"))
    SwitchRow(tr("Haladás a kurzusoknál"), tr("Hány százalékot teljesítettél."), s.progress, last = false) { app.change(s.copy(progress = it)) }
    SwitchRow(tr("Feliratok az alsó menüben"), null, s.tabNames, first = false) { app.change(s.copy(tabNames = it)) }
    SectionTitle(tr("Letöltés"))
    SwitchRow(tr("Csak wifin"), tr("Mobilneten és megosztott mobilneten a letöltések megvárják a wifit."), s.wifiOnly) { app.change(s.copy(wifiOnly = it)) }
}

/** Not a word of it may need the language that somebody is looking for: each is written in its own. */
@Composable
fun LanguageScreen() = SettingsPage(tr("Nyelv (Language)")) {
    val app = LocalApp.current
    Spacer(Modifier.height(12.dp))
    OneOf(listOf(Lang.AUTO to tr("Automatikus")) + Lang.ALL, app.settings.language) { app.change(app.settings.copy(language = it)) }
    Hint(tr("Az „Automatikus” a telefonod nyelvét követi. A Moodle saját szövegei és a tanáraid szövegei nem változnak."))
}

@Composable
fun IconScreen() = SettingsPage(tr("Alkalmazásikon")) {
    val app = LocalApp.current
    val activity = LocalActivity.current
    Spacer(Modifier.height(14.dp))
    Gallery(AppIcon.entries, app.icon, 3, 104.dp, { tr(it.label) }, { icon -> if (activity is AppActivity) activity.changeIcon(icon) else app.chooseIcon(icon) }) { icon ->
        // As a launcher does it: of the 108 parts of the drawing the 72 in the middle can be seen.
        Box(Modifier.size(64.dp).clip(RoundedCornerShape(19.dp)).background(icon.back).border(1.dp, Bm.colors.line, RoundedCornerShape(19.dp)), Alignment.Center) {
            Image(painterResource(icon.drawing), null, Modifier.requiredSize(96.dp))
        }
    }
    Hint(tr("A kezdőképernyőn pár másodperc múlva cserélődik. Van olyan telefon, ahol az ikont utána újra ki kell tenni."))
}

/** Gives a text to another app. */
@Composable
internal fun rememberSender(): (String) -> Unit {
    val activity = LocalActivity.current
    return { text -> activity?.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)) }
}

@Composable
fun ShareScreen() = SettingsPage(tr("Megosztás")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val reveal = LocalReveal.current
    val send = rememberSender()
    val clipboard = remember { app.context.getSystemService(ClipboardManager::class.java) }
    // Not saved with the screen: a code may be longer than what Android keeps for one.
    var code by remember { mutableStateOf("") }
    fun use(text: String) = try {
        val received = app.settings.receive(text)
        reveal {
            app.change(received.settings)
            received.original?.let { app.chooseLook(if (it) Look.Eredeti else Look.Tankonyv) }
        }
        code = ""
        nav.message(received.message)
    } catch (e: CodeException) {
        nav.message(e.message.orEmpty())
    }

    SectionTitle(tr("Kód betöltése"))
    Field(code, { code = it }, "BM1-…", Modifier.padding(horizontal = 12.dp), singleLine = false, minLines = 3, maxLines = 6)
    Row(Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp), Arrangement.spacedBy(10.dp)) {
        SideButton(tr("Beillesztés"), Modifier.weight(1f)) { code = clipboard?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(app.context)?.toString().orEmpty() }
        MainButton(tr("Betöltés"), Modifier.weight(1f), enabled = code.isNotBlank()) { use(code) }
    }
    Hint(tr("Egy téma, egy borítócsomag vagy egy egész kinézet kódja is jó, akár a böngészőbővítményből."))

    SectionTitle(tr("A kinézetem kódja"))
    Row(Modifier.padding(horizontal = 12.dp), Arrangement.spacedBy(10.dp)) {
        SideButton(tr("Másolás"), Modifier.weight(1f)) {
            clipboard?.setPrimaryClip(ClipData.newPlainText("BetterMoodle", app.settings.share(app.look == Look.Eredeti)))
            nav.message(tr("A kinézeted kódja a vágólapon van."))
        }
        SideButton(tr("Küldés"), Modifier.weight(1f), Icons.Link) { send(app.settings.share(app.look == Look.Eredeti)) }
    }
    Hint(tr("A színeid és a borítóid vannak benne. Aki beilleszti a bővítményben, a webalkalmazásban vagy itt, ugyanezt látja."))
}
