package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CourseBar
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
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
            Box(Modifier.padding(horizontal = 20.dp)) {
                Field(query, { query = it }, "Feladat vagy kurzus keresése", trailing = {
                    if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                    else IconAction(Icons.Close, "Keresés törlése") { query = "" }
                })
            }
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (s in Show.entries) FilterChip(
                    show == s, { show = s }, { Text("${s.label} (${all.count { s.has(it, now) }})", style = Bm.type.bodySmall) },
                    colors = FilterChipDefaults.filterChipColors(
                        labelColor = Bm.colors.secondary, selectedContainerColor = Bm.colors.accentFill, selectedLabelColor = Bm.colors.onAccent,
                    ),
                )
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
    Row(
        Modifier.fillMaxWidth().clickable { nav.go("module/${a.courseId}/${a.cmid}") }.heightIn(min = 60.dp)
            .padding(start = 20.dp, end = 20.dp, top = 9.dp, bottom = 9.dp).height(IntrinsicSize.Min),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CourseBar(a.courseId)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f).padding(vertical = 2.dp)) {
            Text(a.name, style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (a.courseName.isNotEmpty()) Text(a.courseName, style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Column(Modifier.padding(start = 12.dp).widthIn(max = 130.dp), horizontalAlignment = Alignment.End) {
            if (time > 0) {
                val day = Format.listDay(Format.date(time))
                Text(if (part == Tasks.Part.Coming || part == Tasks.Part.Later) "$day ${Format.time(time)}" else day, style = Bm.type.bodySmall, color = Bm.colors.secondary, textAlign = TextAlign.End)
            }
            if (state.isNotEmpty()) Text(state, style = Bm.type.bodySmall, color = tone, textAlign = TextAlign.End, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}
