package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.ui.BarRow
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.barColour
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/* What the original look shows differently from the textbooks; see ui/Original.kt. */

/** Two weeks at a glance, then the same deadlines by day, or only those of the [picked] day. */
internal fun LazyListScope.originalHome(events: List<Event>, courses: List<Course>, now: Long, today: LocalDate, picked: LocalDate?, onPick: (LocalDate) -> Unit) {
    val byDay = events.groupBy { Format.date(it.time) }
    item(key = "weeks") { TwoWeeks(byDay, today, picked, onPick) }

    if (picked != null) {
        val list = byDay[picked].orEmpty()
        item(key = "picked") { SectionTitle(Format.longDay(picked, today)) }
        if (list.isEmpty()) item(key = "none") { Quiet(tr("Erre a napra nincs határidő.")) }
        items(list.size, key = { "p${list[it].id}" }) { TimeRow(list[it], now) }
        return
    }

    val (late, coming) = events.partition { it.time < now }
    if (late.isNotEmpty()) {
        item(key = "late") { SectionTitle(tr("Lejárt, még nincs kész"), color = Bm.colors.danger) }
        items(late.size, key = { "l${late[it].id}" }) { TimeRow(late[it], now, showDay = true) }
    }
    for ((date, list) in coming.groupBy { Format.date(it.time) }) {
        item(key = "d$date") { SectionTitle(Format.longDay(date, today)) }
        items(list.size, key = { "e${list[it].id}" }) { TimeRow(list[it], now) }
    }
    if (coming.isEmpty()) item(key = "clear") { Quiet(if (late.isEmpty()) tr("Nincs közelgő határidőd.") else tr("Más határidőd nincs.")) }

    val recent = courses.filter { !it.isPast(now) && it.lastAccess > 0 }.sortedByDescending { it.lastAccess }.take(3)
    if (recent.isNotEmpty()) {
        item(key = "recent") { SectionTitle(tr("Legutóbb megnyitott kurzusok")) }
        items(recent.size, key = { "c${recent[it].id}" }) { CourseRow(recent[it]) }
    }
}

/** This week and the next. Each deadline is a bar in its course's colour under its day. */
@Composable
private fun TwoWeeks(byDay: Map<LocalDate, List<Event>>, today: LocalDate, picked: LocalDate?, onPick: (LocalDate) -> Unit) {
    val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    Column(Modifier.padding(horizontal = 16.dp).background(Bm.colors.surface, RoundedCornerShape(20.dp)).border(1.dp, Bm.colors.line, RoundedCornerShape(20.dp)).padding(horizontal = 8.dp, vertical = 12.dp)) {
        WeekdayNames()
        for (week in 0L..1L) Row(Modifier.fillMaxWidth()) {
            for (d in 0L..6L) {
                val date = monday.plusDays(week * 7 + d)
                BarDay(date, today, byDay[date].orEmpty(), date == picked, date < today, Modifier.weight(1f)) { onPick(date) }
            }
        }
    }
}

@Composable
internal fun WeekdayNames() = Row(Modifier.fillMaxWidth().padding(bottom = 4.dp)) {
    for (name in Format.weekdays) Text(name, Modifier.weight(1f), style = Bm.type.labelMedium, color = Bm.colors.muted, textAlign = TextAlign.Center)
}

/** A day with a bar for each of its first three courses. */
@Composable
internal fun BarDay(date: LocalDate, today: LocalDate, events: List<Event>, selected: Boolean, dim: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val colors = Bm.colors
    val label = Format.longDay(date, today) + if (events.isEmpty()) tr(", nincs esemény") else tr(", {1} esemény", events.size)
    Column(
        modifier.clip(RoundedCornerShape(12.dp)).background(if (selected) colors.hover else Color.Transparent).clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = label; this.selected = selected }
            .heightIn(min = 58.dp).padding(vertical = 5.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(30.dp).background(if (date == today) colors.accentFill else Color.Transparent, CircleShape), Alignment.Center) {
            Text(
                "${date.dayOfMonth}", style = if (date == today) Bm.type.labelLarge else Bm.type.bodyMedium,
                color = if (date == today) colors.onAccent else if (dim) colors.muted else colors.text,
            )
        }
        Spacer(Modifier.height(3.dp))
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            for (e in events.take(3)) Box(Modifier.width(20.dp).height(4.dp).background(barColour(e.courseId).copy(alpha = if (dim) 0.45f else 1f), CircleShape))
        }
    }
}

/** One deadline with its time in front. */
@Composable
internal fun TimeRow(event: Event, now: Long, showDay: Boolean = false) {
    val nav = LocalNav.current
    val late = event.time < now && showDay
    BarRow(event.courseId, event.name, LocalApp.current.names.course(event.courseId, event.courseName), { nav.open(event) }, before = {
        Column(Modifier.width(if (showDay) 78.dp else 46.dp)) {
            if (showDay) Text(Format.shortDay(Format.date(event.time)), style = Bm.type.bodySmall, color = Bm.colors.danger, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(Format.time(event.time), style = Bm.type.bodySmall, color = if (late) Bm.colors.danger else Bm.colors.secondary)
        }
    }) {
        if (event.module.isNotEmpty()) Icon(Icons.module(event.module), null, Modifier.padding(start = 8.dp).size(18.dp), tint = Bm.colors.muted)
    }
}

/** One assignment: when it is due over how it stands. */
@Composable
internal fun StateRow(t: Task, part: Tasks.Part, now: Long) {
    val nav = LocalNav.current
    val a = t.assignment
    val (state, tone) = when (t.work) {
        Work.Graded -> (t.submission?.grade?.takeIf { it.length in 1..14 } ?: tr("Értékelve")) to Bm.colors.success
        Work.HandedIn -> tr("Beadva") to Bm.colors.success
        Work.Offline -> tr("Nem itt kell beadni") to Bm.colors.muted
        Work.Grading -> t.submission?.grading?.let { listOfNotNull(Tasks.handedIn(a, it), if (it.waiting > 0) tr("{1} javításra vár", it.waiting) else null) }.orEmpty()
            .joinToString("\n") to if (t.waiting > 0) Bm.colors.warning else Bm.colors.secondary
        Work.Unknown, Work.None -> "" to Bm.colors.muted
        else -> when {
            part == Tasks.Part.Later -> "" to Bm.colors.muted
            part == Tasks.Part.Past -> tr("Nem adtad be") to Bm.colors.danger
            t.work == Work.Draft -> tr("Piszkozat") to Bm.colors.warning
            t.work == Work.Reopened -> tr("Újranyitva") to Bm.colors.warning
            part == Tasks.Part.Coming -> tr("Még {1}", Format.span(t.due - now)) to if (t.due - now < 86400) Bm.colors.warning else Bm.colors.secondary
            else -> tr("Nincs beadva") to if (part == Tasks.Part.Late) Bm.colors.danger else Bm.colors.secondary
        }
    }
    val time = if (part == Tasks.Part.Later) a.opens else t.due
    BarRow(a.courseId, a.name, LocalApp.current.names.course(a.courseId, a.courseName), { nav.go("module/${a.courseId}/${a.cmid}") }) {
        Column(Modifier.padding(start = 12.dp).widthIn(max = 130.dp), horizontalAlignment = Alignment.End) {
            if (time > 0) {
                val day = Format.listDay(Format.date(time))
                Text(if (part == Tasks.Part.Coming || part == Tasks.Part.Later) "$day ${Format.time(time)}" else day, style = Bm.type.bodySmall, color = Bm.colors.secondary, textAlign = TextAlign.End)
            }
            if (state.isNotEmpty()) Text(state, style = Bm.type.bodySmall, color = tone, textAlign = TextAlign.End, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}
