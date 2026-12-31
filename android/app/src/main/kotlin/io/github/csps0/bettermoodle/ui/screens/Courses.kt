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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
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
import io.github.csps0.bettermoodle.core.tr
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
import io.github.csps0.bettermoodle.ui.Text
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
    val names = LocalApp.current.names

    Column {
        TabTitle(tr("Kurzusok"))
        if ((courses.data?.size ?: 0) > 5) Box(Modifier.padding(start = Bm.edge, end = Bm.edge, top = 10.dp)) {
            Field(query, { query = it }, tr("Kurzus keresése"), trailing = {
                if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                else IconAction(Icons.Close, tr("Keresés törlése")) { query = "" }
            })
        }
        LoadedList(courses) {
            val all = courses.data.orEmpty()
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            val q = query.trim()
            if (q.isNotEmpty()) {
                val found = all.filter { names.fits(q, it.name, it.id) || it.shortName.contains(q, true) }
                if (found.isEmpty()) item { Empty(tr("Nincs ilyen kurzusod"), tr("Próbáld a kurzus nevének egy másik részletével.")) }
                cardItems(found.size, key = { found[it].id }) { CourseRow(found[it]) }
                return@LoadedList
            }
            val (past, current) = all.partition { it.isPast(now) }
            if (all.isEmpty()) item { Empty(tr("Még nincs kurzusod"), tr("Ha a tanárod felvesz egy kurzusra, itt jelenik meg.")) }
            cardItems(current.size, key = { current[it].id }) { CourseRow(current[it]) }
            if (past.isNotEmpty()) {
                item(key = "past") {
                    Spacer(Modifier.height(16.dp))
                    CardRow(last = !showPast) {
                        ItemRow(tr("Korábbi kurzusok"), subtitle = tr("{1} kurzus", past.size), onClick = { showPast = !showPast }) {
                            Icon(if (showPast) Icons.Down else Icons.Right, if (showPast) tr("Becsukás") else tr("Kinyitás"), Modifier.size(18.dp), tint = Bm.colors.muted)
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
    CoverRow(course.id, course.name, LocalApp.current.names.course(course.id, course.name), course.shortName.takeIf { it != course.name }.orEmpty(), { nav.go("course/${course.id}") }) {
        if (course.favourite) Icon(Icons.Star, tr("Kedvenc"), Modifier.padding(end = 8.dp).size(16.dp), tint = Bm.colors.warning)
        if (course.progress == null || !LocalApp.current.settings.progress) return@CoverRow
        Text("${course.progress}%", style = if (Bm.original) Bm.type.bodySmall else Bm.type.labelLarge, color = if (Bm.original) Bm.colors.secondary else Bm.colors.text)
        if (Bm.original) CircularProgressIndicator(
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
    var renaming by rememberSaveable { mutableStateOf(false) }

    CompositionLocalProvider(LocalCourse provides courseId) {
        Screen(course?.let { app.names.course(it.id, it.name) } ?: tr("Kurzus"), actions = { if (course != null && !Bm.original) IconAction(Icons.Pencil, tr("Átnevezés")) { renaming = true } }) {
            if (renaming && course != null) RenameDialog(course.name, app.settings.courses[courseId]?.name.orEmpty(), { renaming = false }) { app.renameCourse(courseId, course.name, it) }
            if (hasGrades) OnShell {
                SecondaryTabRow(
                    tab, containerColor = Bm.colors.canvas, contentColor = Bm.colors.text, divider = { if (Bm.original) Line(0) },
                    indicator = { TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(tab), if (Bm.original) 2.dp else 3.dp, Bm.colors.accentFill) },
                ) {
                    listOf(tr("Tananyag"), tr("Jegyek")).forEachIndexed { i, label ->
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
    val names = LocalApp.current.names

    LoadedList(sections) {
        val all = sections.data.orEmpty().map { it.onPage() }.filterNot { it.isEmpty }
        if (all.isEmpty()) item { Empty(tr("Ez a kurzus még üres"), tr("Amit a tanár feltölt, itt jelenik meg.")) }
        if (all.sumOf { it.modules.size } > 12) item(key = "search") {
            Box(Modifier.padding(start = Bm.edge, end = Bm.edge, top = 12.dp)) {
                Field(query, { query = it }, tr("Keresés a kurzusban"), trailing = {
                    if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                    else IconAction(Icons.Close, tr("Keresés törlése")) { query = "" }
                })
            }
        }
        val q = query.trim()
        if (q.isNotEmpty()) {
            val found = all.flatMap { it.modules }.filter { !it.isText && names.fits(q, it.name) }
            if (found.isEmpty()) item { Quiet(tr("Nincs találat.")) }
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
            val fold = if (section.locked) Modifier else Modifier.clickable(onClickLabel = if (open) tr("Becsukás") else tr("Kinyitás"), onClick = onToggle)
            Row(Modifier.fillMaxWidth().then(fold).padding(horizontal = Bm.inset, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(section.name.ifEmpty { tr("Szakasz") }, style = Bm.type.titleMedium, color = Bm.colors.text)
                    if (section.locked) Text(section.lockedReason.ifEmpty { tr("Jelenleg nem elérhető") }, Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
                }
                Icon(if (section.locked) Icons.Lock else if (open) Icons.Down else Icons.Right, null, Modifier.size(18.dp), tint = Bm.colors.muted)
            }
        }
    }
    if (summary) item(key = "t${section.id}") {
        CardRow(first = false, last = modules.isEmpty()) { RichText(section.summary, section.name, Modifier.padding(horizontal = Bm.inset, vertical = 10.dp)) }
    }
    items(modules.size, key = { "m${modules[it].id}" }) {
        CardRow(first = false, last = it == modules.lastIndex) {
            Column(Modifier.padding(start = if (modules[it].inner) 16.dp else 0.dp)) { ModuleRow(courseId, modules[it]) }
        }
    }
}

@Composable
private fun ModuleRow(courseId: Long, m: Module) {
    val nav = LocalNav.current
    if (m.type == "label") {
        RichText(m.description.ifEmpty { Html.escape(m.name) }, m.name, Modifier.padding(horizontal = Bm.inset, vertical = 10.dp))
        return
    }
    if (m.isText || m.locked) {
        if (m.locked) ItemRow(m.name, subtitle = m.lockedReason.ifEmpty { tr("Jelenleg nem elérhető") }, icon = Icons.Lock, enabled = false)
        else Text(m.name, Modifier.semantics { heading() }.padding(start = Bm.inset, end = Bm.inset, top = 14.dp, bottom = 10.dp), style = Bm.type.titleMedium, color = Bm.colors.text)
        if (m.type == "subsection" && (Html.toText(m.description).isNotEmpty() || Html.hasMedia(m.description))) RichText(m.description, m.name, Modifier.padding(start = Bm.inset, end = Bm.inset, bottom = 10.dp))
        return
    }
    val dates = m.dates.map { (label, time) -> "${label.trimEnd(':')}: ${Format.dateTime(time)}" }
    val file = m.files.singleOrNull()
    if (m.type == "resource" && file != null && !file.isPlayable) {
        FileRow(file, dates.joinToString("\n").ifEmpty { null }, title = m.name) { CompletionMark(m) }
        return
    }
    val subtitle = when {
        dates.isNotEmpty() -> dates.joinToString("\n")
        m.type == "folder" && m.files.isNotEmpty() -> tr("{1} fájl", m.files.size)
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
        Completion.AutoDone -> Icon(Icons.Check, tr("Teljesítve"), Modifier.padding(horizontal = 8.dp).size(18.dp), tint = Bm.colors.success)
        Completion.ManualTodo, Completion.ManualDone -> IconAction(
            if (done) Icons.Check else Icons.CheckEmpty, if (done) tr("Kész. Visszavonás: {1}", m.name) else tr("Megjelölés késznek: {1}", m.name),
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
        if (all.none(::hasGrade)) item { Empty(tr("Még nincs jegyed"), tr("Az értékelt feladatok itt jelennek meg.")) }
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
                        Text(if (hasGrade(g)) g.grade else tr("Még nincs jegy"), Modifier.padding(start = 12.dp), style = if (hasGrade(g)) Bm.type.titleLarge else Bm.type.bodySmall, color = if (hasGrade(g)) Bm.colors.text else Bm.colors.muted)
                    }
                    if (g.range.isNotEmpty() && hasGrade(g)) Text(tr("Adható: {1}", g.range), style = Bm.type.bodySmall, color = Bm.colors.muted)
                    if (g.feedback.isNotEmpty()) Text(g.feedback, Modifier.padding(top = 4.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
                }
            }
        }
    }
}

private fun hasGrade(g: GradeItem) = g.grade.isNotEmpty() && g.grade != "-"
