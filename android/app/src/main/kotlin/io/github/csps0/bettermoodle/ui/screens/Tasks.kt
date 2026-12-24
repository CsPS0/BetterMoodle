package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Choice
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.TimeBlock
import io.github.csps0.bettermoodle.ui.rememberTasks

private enum class Show(val label: String) { All("Mind"), Open("Teendő"), Past("Korábbi") }

/** Every assignment of every course in one list: missed, coming, and done. */
@Composable
fun TasksScreen() {
    val session = LocalApp.current.session ?: return
    val tasks = rememberTasks(session)
    var query by rememberSaveable { mutableStateOf("") }
    var show by rememberSaveable { mutableStateOf(Show.All) }
    val now = Format.now()

    Column {
        TabTitle("Feladatok")
        val all = tasks.data.orEmpty()
        if (all.isNotEmpty()) {
            Box(Modifier.padding(horizontal = 16.dp)) {
                Field(query, { query = it }, "Feladat vagy kurzus keresése", trailing = {
                    if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                    else IconAction(Icons.Close, "Keresés törlése") { query = "" }
                })
            }
            Box(Modifier.horizontalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 8.dp)) {
                Choice(Show.entries.map { s -> s to "${s.label} (${all.count { s.has(it, now) }})" }, show) { show = it }
            }
        }
        LoadedList(tasks) {
            if (all.isEmpty()) return@LoadedList item { Empty("Még nincs feladatod", "Ha egy tanárod feladatot ad ki valamelyik kurzusodban, itt jelenik meg.") }
            val q = query.trim()
            val found = all.filter { show.has(it, now) && (it.assignment.name.contains(q, true) || it.assignment.courseName.contains(q, true)) }
            if (found.isEmpty()) return@LoadedList item {
                if (q.isEmpty()) Empty(if (show == Show.Open) "Nincs teendőd" else "Még nincs korábbi feladatod", "")
                else Empty("Nincs ilyen feladat", "Próbáld a feladat vagy a kurzus nevének egy másik részletével.")
            }
            for ((part, list) in Tasks.parts(found, now)) {
                item(key = part.name) { SectionTitle(part.title, color = if (part == Tasks.Part.Late) Bm.colors.danger else Bm.colors.text, trailing = "${list.size}") }
                items(list.size, key = { list[it].assignment.id }) { TaskRow(list[it], part, now) }
            }
        }
    }
}

private fun Show.has(t: Task, now: Long) = when (this) {
    Show.All -> true
    Show.Open -> Tasks.part(t, now) != Tasks.Part.Past
    Show.Past -> Tasks.part(t, now) == Tasks.Part.Past
}

@Composable
private fun TaskRow(t: Task, part: Tasks.Part, now: Long) {
    val nav = LocalNav.current
    val a = t.assignment
    val (state, tone) = when (t.work) {
        Work.Graded -> (t.submission?.grade?.takeIf { it.length in 1..14 } ?: "Értékelve") to Bm.colors.success
        Work.HandedIn -> "Beadva" to Bm.colors.success
        Work.Offline -> "Nem itt kell beadni" to Bm.colors.muted
        Work.Unknown -> "" to Bm.colors.muted
        else -> when {
            part == Tasks.Part.Later -> "" to Bm.colors.muted
            part == Tasks.Part.Past -> "Nem adtad be" to Bm.colors.danger
            t.work == Work.Draft -> "Piszkozat" to Bm.colors.warning
            t.work == Work.Reopened -> "Újranyitva" to Bm.colors.warning
            part == Tasks.Part.Coming -> "Még ${Format.span(t.due - now)}" to if (t.due - now < 86400) Bm.colors.warning else Bm.colors.secondary
            else -> "Nincs beadva" to if (part == Tasks.Part.Late) Bm.colors.danger else Bm.colors.secondary
        }
    }
    val time = if (part == Tasks.Part.Later) a.opens else t.due
    TimeBlock(
        a.courseId, a.name, a.courseName, time = if (time > 0 && part != Tasks.Part.Past) Format.time(time) else "",
        day = if (time > 0) Format.listDay(Format.date(time)) else "", state = state, stateColour = tone, done = t.work == Work.Graded || t.work == Work.HandedIn,
    ) { nav.go("module/${a.courseId}/${a.cmid}") }
}
