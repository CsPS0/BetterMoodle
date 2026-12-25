package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.CourseCovers
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.Names
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Themes
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rememberLoaded
import java.text.Collator

/* Shorter names for courses, teachers and anything else. Here the long ones have to stay as they are, so this file has
   Material's own Text; every other screen has the one of Components.kt, which knows the short names. */

/** Gives a course a short name; without one it has its own again. */
internal fun AppState.renameCourse(id: Long, title: String, name: String) {
    val short = Themes.plain(name, Names.SHORT).takeIf { it.isNotEmpty() && it != title }
    val one = (settings.courses[id] ?: CourseCovers()).copy(name = short)
    change(settings.copy(courses = if (one == CourseCovers()) settings.courses - id else settings.courses + (id to one)))
}

private fun AppState.rename(long: String, short: String) = change(settings.copy(names = Names.clean(settings.names - long + (long to short))))

/** What is being renamed: [long] as Moodle has it, [short] as it is now. */
private class Renaming(val long: String, val short: String, val save: (String) -> Unit)

@Composable
fun NamesScreen() = Screen(tr("Nevek")) {
    val app = LocalApp.current
    val session = app.session ?: return@Screen
    val s = app.settings
    val courses = rememberCourses(session)
    val ids = courses.data?.filter { !it.isPast(Format.now()) }?.map { it.id }
    val asks = session.has("core_course_get_courses_by_field")
    val people = rememberLoaded(remember(ids) { ids?.takeIf { it.isNotEmpty() && asks }?.let(Queries::people) }, Parse::people)
    var renaming by remember { mutableStateOf<Renaming?>(null) }
    var adding by rememberSaveable { mutableStateOf(false) }
    val order = remember(Lang.id) { Collator.getInstance(Lang.locale) }

    LoadedList(courses) {
        item(key = "hint") { Hint(tr("Írj rövidebb nevet annak, ami túl hosszú. Csak te látod, a Moodle-ban nem változik semmi.")) }
        val all = courses.data.orEmpty()
        if (all.isNotEmpty()) {
            item(key = "courses") { SectionTitle(tr("A kurzusaid neve")) }
            cardItems(all.size, key = { all[it].id }) { i ->
                val course = all[i]
                NameRow(course.name, s.courses[course.id]?.name, course = course.id) { renaming = Renaming(course.name, s.courses[course.id]?.name.orEmpty()) { app.renameCourse(course.id, course.name, it) } }
            }
        }
        val teachers = people.data.orEmpty().toList().sortedWith { a, b -> order.compare(a.first, b.first) }
        if (asks && !ids.isNullOrEmpty()) {
            item(key = "teachers") { SectionTitle(tr("A tanáraid neve")) }
            if (teachers.isEmpty()) item(key = "nobody") {
                Hint(if (people.error != null) tr("A Moodle most nem mondta meg, kik a tanáraid. Lent te is felírhatod őket.") else if (people.data == null) tr("A tanáraid keresése…") else tr("A kurzusaid leírásában nincs tanár. Lent te is felírhatod őket."))
            }
        }
        cardItems(teachers.size, key = { "teacher ${teachers[it].first}" }) { i ->
            val (name, where) = teachers[i]
            NameRow(name, s.names[name], where.mapNotNull { id -> all.firstOrNull { it.id == id }?.let { app.names.course(id, it.name) } }.joinToString(", ")) { renaming = Renaming(name, s.names[name].orEmpty()) { app.rename(name, it) } }
        }
        item(key = "others") {
            SectionTitle(tr("Bármi más"))
            Hint(tr("Egy osztálytárs, egy tantárgy vagy egy hosszú feladatnév. Írd le pontosan úgy, ahogy a Moodle-ban áll, és mindenhol a rövid látszik helyette. A letöltött fájlok neve nem változik."))
        }
        val others = s.names.keys.filter { name -> teachers.none { it.first == name } }.sortedWith(order::compare)
        cardItems(others.size, key = { "other ${others[it]}" }) { i -> NameRow(others[i], s.names[others[i]]) { renaming = Renaming(others[i], s.names[others[i]].orEmpty()) { app.rename(others[i], it) } } }
        item(key = "add") { SideButton(tr("Hozzáadás"), Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 12.dp)) { adding = true } }
    }
    renaming?.let { one -> RenameDialog(one.long, one.short, { renaming = null }, one.save) }
    if (adding) AddDialog({ adding = false }) { long, short -> app.rename(long, short) }
}

/** What the user calls it, and under that what Moodle does; or else [under]. */
@Composable
private fun NameRow(long: String, short: String?, under: String = "", course: Long = 0, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().clickable(onClickLabel = tr("Átnevezés"), onClick = onClick).heightIn(min = 60.dp).padding(start = if (course > 0 && !Bm.original) 10.dp else Bm.inset, end = 14.dp, top = 10.dp, bottom = 10.dp),
    Arrangement.spacedBy(13.dp), Alignment.CenterVertically,
) {
    if (course > 0 && !Bm.original) CourseCover(course, Modifier.size(38.dp, 50.dp), long)
    Column(Modifier.weight(1f)) {
        Text(short ?: long, style = Bm.type.titleSmall, color = Bm.colors.text)
        val second = if (short != null) long else under
        if (second.isNotEmpty()) Text(second, Modifier.padding(top = 1.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
    }
    Icon(Icons.Pencil, null, Modifier.size(18.dp), tint = Bm.colors.muted)
}

@Composable
internal fun RenameDialog(long: String, short: String, onClose: () -> Unit, onSave: (String) -> Unit) {
    var typed by rememberSaveable { mutableStateOf(short) }
    val field = remember { FocusRequester() }
    fun save() { onClose(); onSave(typed) }
    AlertDialog(
        onDismissRequest = onClose, containerColor = Bm.colors.elevated,
        title = { Text(long, style = Bm.type.titleMedium) },
        text = {
            Column(Modifier.width(dialogWidth), Arrangement.spacedBy(10.dp)) {
                Field(typed, { typed = it.take(Names.SHORT) }, tr("Rövid név"), Modifier.focusRequester(field), options = KeyboardOptions(imeAction = ImeAction.Go), onDone = ::save)
                Text(tr("Csak te látod. Üresen az eredeti név marad."), style = Bm.type.bodySmall, color = Bm.colors.muted)
            }
            LaunchedEffect(Unit) { field.requestFocus() }
        },
        confirmButton = { TextButton(::save) { Text(tr("Mentés"), color = Bm.colors.accent) } },
        dismissButton = { TextButton(onClose) { Text(tr("Mégse"), color = Bm.colors.secondary) } },
    )
}

@Composable
private fun AddDialog(onClose: () -> Unit, onAdd: (String, String) -> Unit) {
    var long by rememberSaveable { mutableStateOf("") }
    var short by rememberSaveable { mutableStateOf("") }
    val ready = Names.clean(mapOf(long to short)).isNotEmpty()
    fun save() { if (ready) { onClose(); onAdd(Names.clean(mapOf(long to short)).keys.first(), short) } }
    AlertDialog(
        onDismissRequest = onClose, containerColor = Bm.colors.elevated,
        title = { Text(tr("Rövid név"), style = Bm.type.titleMedium) },
        text = {
            Column(Modifier.width(dialogWidth), Arrangement.spacedBy(10.dp)) {
                Field(long, { long = it.take(Names.LONGEST) }, tr("Így áll a Moodle-ban"), options = KeyboardOptions(imeAction = ImeAction.Next))
                Field(short, { short = it.take(Names.SHORT) }, tr("Így lásd"), options = KeyboardOptions(imeAction = ImeAction.Go), onDone = ::save)
                if (long.isNotBlank() && Themes.plain(long, Names.LONGEST).length < 3) Text(tr("Legalább három betű kell, különben mindenhol átírná."), style = Bm.type.bodySmall, color = Bm.colors.danger)
            }
        },
        confirmButton = { TextButton(::save, enabled = ready) { Text(tr("Hozzáadás"), color = if (ready) Bm.colors.accent else Bm.colors.muted) } },
        dismissButton = { TextButton(onClose) { Text(tr("Mégse"), color = Bm.colors.secondary) } },
    )
}
