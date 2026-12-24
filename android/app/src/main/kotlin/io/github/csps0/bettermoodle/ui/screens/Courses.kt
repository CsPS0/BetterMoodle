package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.SecondaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.CourseBar
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.Line
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.rememberLoaded
import kotlinx.coroutines.launch

@Composable
fun CoursesScreen() {
    val session = LocalApp.current.session ?: return
    val courses = rememberLoaded(remember(session.userId) { Queries.courses(session) }, Parse::courses)
    var query by rememberSaveable { mutableStateOf("") }
    var showPast by rememberSaveable { mutableStateOf(false) }
    val now = Format.now()

    Column {
        TabTitle("Kurzusok")
        if ((courses.data?.size ?: 0) > 5) Box(Modifier.padding(horizontal = 20.dp)) {
            Field(query, { query = it }, "Kurzus keresése", trailing = {
                if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                else IconAction(Icons.Close, "Keresés törlése") { query = "" }
            })
        }
        LoadedList(courses) {
            val all = courses.data.orEmpty()
            val q = query.trim()
            if (q.isNotEmpty()) {
                val found = all.filter { it.name.contains(q, true) || it.shortName.contains(q, true) }
                if (found.isEmpty()) item { Empty("Nincs ilyen kurzusod", "Próbáld a kurzus nevének egy másik részletével.") }
                items(found.size, key = { found[it].id }) { CourseRow(found[it]) }
                return@LoadedList
            }
            val (past, current) = all.partition { it.isPast(now) }
            if (all.isEmpty()) item { Empty("Még nincs kurzusod", "Ha a tanárod felvesz egy kurzusra, itt jelenik meg.") }
            items(current.size, key = { current[it].id }) { CourseRow(current[it]) }
            if (past.isNotEmpty()) {
                item(key = "past") {
                    ItemRow("Korábbi kurzusok", subtitle = "${past.size} kurzus", onClick = { showPast = !showPast }) {
                        Icon(if (showPast) Icons.Down else Icons.Right, if (showPast) "Becsukás" else "Kinyitás", Modifier.size(18.dp), tint = Bm.colors.muted)
                    }
                }
                if (showPast) items(past.size, key = { past[it].id }) { CourseRow(past[it]) }
            }
        }
    }
}

@Composable
fun CourseRow(course: Course) {
    val nav = LocalNav.current
    Row(
        Modifier.fillMaxWidth().clickable { nav.go("course/${course.id}") }.heightIn(min = 64.dp)
            .padding(start = 20.dp, end = 16.dp, top = 9.dp, bottom = 9.dp).height(IntrinsicSize.Min),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CourseBar(course.id)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f).padding(vertical = 3.dp)) {
            Text(course.name, style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (course.shortName.isNotEmpty() && course.shortName != course.name) {
                Text(course.shortName, style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (course.favourite) Icon(Icons.Star, "Kedvenc", Modifier.padding(start = 8.dp).size(16.dp), tint = Bm.colors.warning)
        if (course.progress != null) Row(Modifier.padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("${course.progress}%", style = Bm.type.bodySmall, color = Bm.colors.secondary)
            Spacer(Modifier.width(8.dp))
            CircularProgressIndicator({ course.progress / 100f }, Modifier.size(18.dp), color = Bm.colors.course(course.id), trackColor = Bm.colors.hover, strokeWidth = 3.dp, gapSize = 0.dp)
        }
    }
}

@Composable
fun CourseScreen(courseId: Long, startTab: Int = 0) {
    val app = LocalApp.current
    val session = app.session ?: return
    val course = rememberLoaded(remember(session.userId) { Queries.courses(session) }) { d -> Parse.courses(d) }.data?.firstOrNull { it.id == courseId }
    var tab by rememberSaveable { mutableIntStateOf(startTab) }
    val hasGrades = session.has("gradereport_user_get_grade_items")

    Screen(course?.name ?: "Kurzus") {
        if (hasGrades) SecondaryTabRow(tab, containerColor = Bm.colors.canvas, contentColor = Bm.colors.text, divider = { Line(0) }) {
            listOf("Tananyag", "Jegyek").forEachIndexed { i, label ->
                Tab(tab == i, { tab = i }, text = { Text(label, style = Bm.type.labelLarge) }, unselectedContentColor = Bm.colors.muted)
            }
        }
        if (tab == 0) CourseContents(courseId) else Grades(courseId)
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
            Box(Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp)) {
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
            items(found.size, key = { "f${found[it].id}" }) { ModuleRow(courseId, found[it]) }
            return@LoadedList
        }
        for (section in all) section(courseId, section, section.id !in folded) {
            folded = if (section.id in folded) folded - section.id else folded + section.id
        }
    }
}

private fun LazyListScope.section(courseId: Long, section: Section, open: Boolean, onToggle: () -> Unit) {
    item(key = "s${section.id}") {
        Row(Modifier.fillMaxWidth().clickable(onClickLabel = if (open) "Becsukás" else "Kinyitás", onClick = onToggle).padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(section.name.ifEmpty { "Szakasz" }, Modifier.weight(1f), style = Bm.type.titleMedium, color = Bm.colors.text)
            Icon(if (open) Icons.Down else Icons.Right, null, Modifier.size(18.dp), tint = Bm.colors.muted)
        }
    }
    if (!open) return
    if (Html.toText(section.summary).isNotEmpty() || Html.hasMedia(section.summary)) item(key = "t${section.id}") {
        RichText(section.summary, section.name, Modifier.padding(start = 20.dp, end = 20.dp, bottom = 8.dp))
    }
    items(section.modules.size, key = { "m${section.modules[it].id}" }) { ModuleRow(courseId, section.modules[it]) }
    item(key = "e${section.id}") { Line(0) }
}

@Composable
private fun ModuleRow(courseId: Long, m: Module) {
    val nav = LocalNav.current
    if (m.type == "label") {
        RichText(m.description.ifEmpty { Html.escape(m.name) }, m.name, Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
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
            Row(Modifier.padding(20.dp), verticalAlignment = Alignment.Bottom) {
                Text(total.grade, style = Bm.type.headlineMedium, color = Bm.colors.text)
                Spacer(Modifier.width(10.dp))
                Text(listOf(total.name, total.percentage.takeIf { it != "-" }.orEmpty()).filter { it.isNotEmpty() }.joinToString(", "), Modifier.padding(bottom = 4.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
            }
        }
        val rows = all.filter { !it.isTotal }
        if (rows.any(::hasGrade)) items(rows.size) { i ->
            val g = rows[i]
            Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(g.name, Modifier.weight(1f), style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(if (hasGrade(g)) g.grade else "Nincs", Modifier.padding(start = 12.dp), style = if (hasGrade(g)) Bm.type.labelLarge else Bm.type.bodySmall, color = if (hasGrade(g)) Bm.colors.text else Bm.colors.muted)
                }
                if (g.range.isNotEmpty() && hasGrade(g)) Text("Tartomány: ${g.range}", style = Bm.type.bodySmall, color = Bm.colors.muted)
                if (g.feedback.isNotEmpty()) Text(g.feedback, Modifier.padding(top = 4.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
            }
            Line()
        }
    }
}

private fun hasGrade(g: GradeItem) = g.grade.isNotEmpty() && g.grade != "-"
