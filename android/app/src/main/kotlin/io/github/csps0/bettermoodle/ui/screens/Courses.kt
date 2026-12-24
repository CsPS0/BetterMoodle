package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.SecondaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Completion
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.GradeItem
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.Module
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Section
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.CoverRow
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.Line
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalCourse
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.OnShell
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.barColour
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rememberLoaded
import kotlinx.coroutines.launch

@Composable
fun CoursesScreen() {
    val session = LocalApp.current.session ?: return
    val courses = rememberCourses(session)
    var query by rememberSaveable { mutableStateOf("") }
    var showPast by rememberSaveable { mutableStateOf(false) }
    val now = Format.now()

    Column {
        TabTitle("Kurzusok")
        if ((courses.data?.size ?: 0) > 5) Box(Modifier.padding(start = Bm.edge, end = Bm.edge, top = 10.dp)) {
            Field(query, { query = it }, "Kurzus keresése", trailing = {
                if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                else IconAction(Icons.Close, "Keresés törlése") { query = "" }
            })
        }
        LoadedList(courses) {
            val all = courses.data.orEmpty()
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            val q = query.trim()
            if (q.isNotEmpty()) {
                val found = all.filter { it.name.contains(q, true) || it.shortName.contains(q, true) }
                if (found.isEmpty()) item { Empty("Nincs ilyen kurzusod", "Próbáld a kurzus nevének egy másik részletével.") }
                cardItems(found.size, key = { found[it].id }) { CourseRow(found[it]) }
                return@LoadedList
            }
            val (past, current) = all.partition { it.isPast(now) }
            if (all.isEmpty()) item { Empty("Még nincs kurzusod", "Ha a tanárod felvesz egy kurzusra, itt jelenik meg.") }
            cardItems(current.size, key = { current[it].id }) { CourseRow(current[it]) }
            if (past.isNotEmpty()) {
                item(key = "past") {
                    Spacer(Modifier.height(16.dp))
                    CardRow(last = !showPast) {
                        ItemRow("Korábbi kurzusok", subtitle = "${past.size} kurzus", onClick = { showPast = !showPast }) {
                            Icon(if (showPast) Icons.Down else Icons.Right, if (showPast) "Becsukás" else "Kinyitás", Modifier.size(18.dp), tint = Bm.colors.muted)
                        }
                    }
                }
                if (showPast) items(past.size, key = { past[it].id }) { CardRow(first = false, last = it == past.lastIndex) { CourseRow(past[it]) } }
            }
        }
    }
}

@Composable
internal fun CourseRow(course: Course) {
    val nav = LocalNav.current
    CoverRow(course.id, course.name, course.name, course.shortName.takeIf { it != course.name }.orEmpty(), { nav.go("course/${course.id}") }) {
        if (course.favourite) Icon(Icons.Star, "Kedvenc", Modifier.padding(end = 8.dp).size(16.dp), tint = Bm.colors.warning)
        if (course.progress != null) Text("${course.progress}%", style = if (Bm.original) Bm.type.bodySmall else Bm.type.labelLarge, color = if (Bm.original) Bm.colors.secondary else Bm.colors.text)
        if (course.progress != null && Bm.original) CircularProgressIndicator(
            { course.progress / 100f }, Modifier.padding(start = 8.dp).size(18.dp), color = barColour(course.id), trackColor = Bm.colors.hover, strokeWidth = 3.dp, gapSize = 0.dp,
        )
    }
}

@Composable
fun CourseScreen(courseId: Long, startTab: Int = 0) {
    val app = LocalApp.current
    val session = app.session ?: return
    val course = rememberCourses(session).data?.firstOrNull { it.id == courseId }
    var tab by rememberSaveable { mutableIntStateOf(startTab) }
    val hasGrades = session.has("gradereport_user_get_grade_items")

    CompositionLocalProvider(LocalCourse provides courseId) {
        Screen(course?.name ?: "Kurzus") {
            if (hasGrades) OnShell {
                SecondaryTabRow(
                    tab, containerColor = Bm.colors.canvas, contentColor = Bm.colors.text, divider = { if (Bm.original) Line(0) },
                    indicator = { TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(tab), if (Bm.original) 2.dp else 3.dp, if (Bm.original) Bm.colors.accentFill else Bm.colors.text) },
                ) {
                    listOf("Tananyag", "Jegyek").forEachIndexed { i, label ->
                        Tab(tab == i, { tab = i }, text = { Text(label, style = Bm.type.labelLarge) }, unselectedContentColor = Bm.colors.muted)
                    }
                }
            }
            if (tab == 0) CourseContents(courseId) else Grades(courseId)
        }
    }
}

@Composable
private fun CourseContents(courseId: Long) {
    val sections = rememberLoaded(remember(courseId) { Queries.contents(courseId) }, Parse::sections)
    // Ids the user folded or unfolded, against the default of everything open.
    var folded by rememberSaveable { mutableStateOf(emptyList<Long>()) }
    var query by rememberSaveable { mutableStateOf("") }

    LoadedList(sections) {
        val all = sections.data.orEmpty()
        if (all.isEmpty()) item { Empty("Ez a kurzus még üres", "Amit a tanár feltölt, itt jelenik meg.") }
        if (all.sumOf { it.modules.size } > 12) item(key = "search") {
            Box(Modifier.padding(start = Bm.edge, end = Bm.edge, top = 12.dp)) {
                Field(query, { query = it }, "Keresés a kurzusban", trailing = {
                    if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                    else IconAction(Icons.Close, "Keresés törlése") { query = "" }
                })
            }
        }
        val q = query.trim()
        if (q.isNotEmpty()) {
            val found = all.flatMap { it.modules }.filter { it.type != "label" && it.name.contains(q, true) }
            if (found.isEmpty()) item { Quiet("Nincs találat.") }
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(found.size, key = { "f${found[it].id}" }) { ModuleRow(courseId, found[it]) }
            return@LoadedList
        }
        for (section in all) section(courseId, section, section.id !in folded) {
            folded = if (section.id in folded) folded - section.id else folded + section.id
        }
    }
}

private fun LazyListScope.section(courseId: Long, section: Section, open: Boolean, onToggle: () -> Unit) {
    val summary = open && (Html.toText(section.summary).isNotEmpty() || Html.hasMedia(section.summary))
    val modules = if (open) section.modules else emptyList()
    item(key = "s${section.id}") {
        if (Bm.original) Line(0)
        Spacer(Modifier.height(12.dp))
        CardRow(last = !summary && modules.isEmpty()) {
            Row(Modifier.fillMaxWidth().clickable(onClickLabel = if (open) "Becsukás" else "Kinyitás", onClick = onToggle).padding(horizontal = Bm.inset, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(section.name.ifEmpty { "Szakasz" }, Modifier.weight(1f), style = Bm.type.titleMedium, color = Bm.colors.text)
                Icon(if (open) Icons.Down else Icons.Right, null, Modifier.size(18.dp), tint = Bm.colors.muted)
            }
        }
    }
    if (summary) item(key = "t${section.id}") {
        CardRow(first = false, last = modules.isEmpty()) { RichText(section.summary, section.name, Modifier.padding(horizontal = Bm.inset, vertical = 10.dp)) }
    }
    items(modules.size, key = { "m${modules[it].id}" }) { CardRow(first = false, last = it == modules.lastIndex) { ModuleRow(courseId, modules[it]) } }
}

@Composable
private fun ModuleRow(courseId: Long, m: Module) {
    val nav = LocalNav.current
    if (m.type == "label") {
        RichText(m.description.ifEmpty { Html.escape(m.name) }, m.name, Modifier.padding(horizontal = Bm.inset, vertical = 10.dp))
        return
    }
    val dates = m.dates.map { (label, time) -> "${label.trimEnd(':')}: ${Format.dateTime(time)}" }
    if (m.locked) {
        ItemRow(m.name, subtitle = m.lockedReason.ifEmpty { "Jelenleg nem elérhető" }, icon = Icons.Lock, enabled = false)
        return
    }
    val file = m.files.singleOrNull()
    if (m.type == "resource" && file != null && !file.isPlayable) {
        FileRow(file, dates.joinToString("\n").ifEmpty { null }, title = m.name) { CompletionMark(m) }
        return
    }
    val subtitle = when {
        dates.isNotEmpty() -> dates.joinToString("\n")
        m.type == "folder" && m.files.isNotEmpty() -> "${m.files.size} fájl"
        else -> null
    }
    val icon = if (m.type == "resource" && file?.isPlayable == true) Icons.Video else Icons.module(m.type)
    ItemRow(m.name, subtitle = subtitle, icon = icon, onClick = {
        if (m.type == "url" && m.linkUrl != null) nav.link(m.linkUrl) else nav.go("module/$courseId/${m.id}")
    }) {
        CompletionMark(m)
        if (m.type == "url") Icon(Icons.External, null, Modifier.size(18.dp), tint = Bm.colors.muted) else Chevron()
    }
}

/** Automatic completion is only shown; manual completion is a button, as on the website. */
@Composable
private fun CompletionMark(m: Module) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var done by remember(m.id, m.completion) { mutableStateOf(m.completion == Completion.ManualDone || m.completion == Completion.AutoDone) }
    var busy by remember { mutableStateOf(false) }
    when (m.completion) {
        Completion.None, Completion.AutoTodo -> Unit
        Completion.AutoDone -> Icon(Icons.Check, "Teljesítve", Modifier.padding(horizontal = 8.dp).size(18.dp), tint = Bm.colors.success)
        Completion.ManualTodo, Completion.ManualDone -> IconAction(
            if (done) Icons.Check else Icons.CheckEmpty, if (done) "Kész. Visszavonás: ${m.name}" else "Megjelölés késznek: ${m.name}",
            if (done) Bm.colors.success else Bm.colors.muted, enabled = !busy,
        ) {
            busy = true
            done = !done
            scope.launch {
                val ok = attempt(app, nav) {
                    app.api.call("core_completion_update_activity_completion_status_manually", mapOf("cmid" to m.id, "completed" to done))
                    app.repo.expire("core_course_get_contents", "core_enrol_get_users_courses")
                }
                if (!ok) done = !done
                busy = false
            }
        }
    }
}

@Composable
private fun Grades(courseId: Long) {
    val app = LocalApp.current
    val session = app.session ?: return
    val grades = rememberLoaded(remember(courseId) { Queries.grades(session, courseId) }, Parse::gradeItems)
    LoadedList(grades) {
        val all = grades.data.orEmpty()
        val total = all.firstOrNull { it.isTotal && hasGrade(it) }
        if (all.none(::hasGrade)) item { Empty("Még nincs jegyed", "Az értékelt feladatok itt jelennek meg.") }
        if (total != null) item(key = "total") {
            Spacer(Modifier.height(12.dp))
            CardRow {
                Row(Modifier.padding(horizontal = Bm.inset, vertical = 14.dp)) {
                    Text(total.grade, Modifier.alignByBaseline(), style = Bm.type.displayMedium, color = Bm.colors.text)
                    Text(
                        listOf(total.name, total.percentage.takeIf { it != "-" }.orEmpty()).filter { it.isNotEmpty() }.joinToString(", "),
                        Modifier.alignByBaseline().padding(start = 10.dp), style = Bm.type.bodySmall, color = Bm.colors.muted,
                    )
                }
            }
        }
        val rows = all.filter { !it.isTotal }
        if (rows.any(::hasGrade)) {
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(rows.size) { i ->
                val g = rows[i]
                Column(Modifier.fillMaxWidth().padding(horizontal = Bm.inset, vertical = 12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(g.name, Modifier.weight(1f), style = Bm.type.titleSmall, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(if (hasGrade(g)) g.grade else "Még nincs jegy", Modifier.padding(start = 12.dp), style = if (hasGrade(g)) Bm.type.titleLarge else Bm.type.bodySmall, color = if (hasGrade(g)) Bm.colors.text else Bm.colors.muted)
                    }
                    if (g.range.isNotEmpty() && hasGrade(g)) Text("Adható: ${g.range}", style = Bm.type.bodySmall, color = Bm.colors.muted)
                    if (g.feedback.isNotEmpty()) Text(g.feedback, Modifier.padding(top = 4.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
                }
            }
        }
    }
}

private fun hasGrade(g: GradeItem) = g.grade.isNotEmpty() && g.grade != "-"
