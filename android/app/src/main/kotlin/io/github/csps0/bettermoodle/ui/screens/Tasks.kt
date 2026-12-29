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
import io.github.csps0.bettermoodle.core.Lang
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Choice
import io.github.csps0.bettermoodle.ui.DeadlineRow
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.dueTone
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
        TabTitle(tr("Feladatok"))
        val all = tasks.data.orEmpty()
        if (all.isNotEmpty()) {
            Box(Modifier.padding(start = Bm.edge, end = Bm.edge, top = 10.dp)) {
                Field(query, { query = it }, tr("Feladat vagy kurzus keresése"), trailing = {
                    if (query.isEmpty()) Icon(Icons.Search, null, Modifier.size(20.dp), tint = Bm.colors.muted)
                    else IconAction(Icons.Close, tr("Keresés törlése")) { query = "" }
                })
            }
            Box(Modifier.horizontalScroll(rememberScrollState()).padding(start = Bm.edge, end = Bm.edge, top = if (Bm.original) 4.dp else 10.dp, bottom = 2.dp)) {
                Choice(Show.entries.map { s -> s to "${tr(s.label)} (${all.count { s.has(it, now) }})" }, show) { show = it }
            }
        }
        val names = LocalApp.current.names
        LoadedList(tasks) {
            if (all.isEmpty()) return@LoadedList item { Empty(tr("Még nincs feladatod"), tr("Ha egy tanárod feladatot ad ki valamelyik kurzusodban, itt jelenik meg.")) }
            val q = query.trim()
            val found = all.filter { show.has(it, now) && (names.fits(q, it.assignment.name) || names.fits(q, it.assignment.courseName, it.assignment.courseId)) }
            if (found.isEmpty()) return@LoadedList item {
                if (q.isEmpty()) Empty(if (show == Show.Open) tr("Nincs teendőd") else tr("Még nincs korábbi feladatod"), "")
                else Empty(tr("Nincs ilyen feladat"), tr("Próbáld a feladat vagy a kurzus nevének egy másik részletével."))
            }
            for ((part, list) in Tasks.parts(found, now)) {
                item(key = part.name) { SectionTitle(tr(part.title), color = if (part == Tasks.Part.Late) Bm.colors.danger else Bm.colors.text, trailing = "${list.size}") }
                cardItems(list.size, key = { list[it].assignment.id }) { TaskRow(list[it], part, now) }
            }
        }
    }
}

private fun Show.has(t: Task, now: Long) = when (this) {
    Show.All -> true
    Show.Open -> Tasks.open(t, now)
    Show.Past -> Tasks.part(t, now) == Tasks.Part.Past
}

@Composable
internal fun TaskRow(t: Task, part: Tasks.Part, now: Long) {
    if (Bm.original) return StateRow(t, part, now)
    val nav = LocalNav.current
    val a = t.assignment
    val day = if (t.due > 0) Lang.lower(Format.listDay(Format.date(t.due))) else ""
    var tone = Bm.colors.text
    val cameIn = t.submission?.grading?.let { Tasks.handedIn(a, it) }
    val (main, small) = when (part) {
        Tasks.Part.Grading -> {
            tone = Bm.colors.warning
            tr("{1} javításra vár", t.waiting) to listOfNotNull(cameIn, day.ifEmpty { null }).joinToString("\n")
        }
        Tasks.Part.Late, Tasks.Part.Coming -> {
            val side = Format.dueSide(t.due, now)
            // Only what is the user's own to hand in is urgent.
            if (cameIn == null && t.work != Work.None) tone = dueTone(side)
            // That it is not handed in yet goes without saying here; anything else does not.
            val more = when (t.work) { Work.Draft -> tr(", piszkozat"); Work.Reopened -> tr(", újranyitva"); else -> "" }
            side.main to side.small + more + (cameIn?.let { "\n$it" } ?: "")
        }
        Tasks.Part.Later -> Format.dueSide(a.opens, now).let { it.main to it.small }
        else -> when (t.work) {
            Work.Graded -> (t.submission?.grade?.takeIf { it.length in 1..14 } ?: tr("Értékelve")) to day
            Work.HandedIn -> tr("Beadva") to day
            Work.Offline -> tr("Nem itt kell beadni") to day
            Work.Grading -> cameIn.orEmpty() to day
            Work.Unknown, Work.None -> "" to day
            else -> {
                if (part == Tasks.Part.Past) tone = Bm.colors.danger
                when {
                    part == Tasks.Part.Past -> tr("Nem adtad be")
                    t.work == Work.Draft -> tr("Piszkozat")
                    t.work == Work.Reopened -> tr("Újranyitva")
                    else -> tr("Nincs beadva")
                } to day
            }
        }
    }
    DeadlineRow(a.courseId, a.name, a.courseName, main, small, tone) { nav.go("module/${a.courseId}/${a.cmid}") }
}
