package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.Palette
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.TimeBlock
import io.github.csps0.bettermoodle.ui.rememberLoaded
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/** What is due, and when: two weeks at a glance, then the same deadlines in order. [unread] is null where Moodle has no notifications for apps. */
@Composable
fun HomeScreen(unread: Int?) {
    val app = LocalApp.current
    val session = app.session ?: return
    val events = rememberLoaded(remember { Queries.deadlines() }, Parse::events)
    val courses = rememberLoaded(remember(session.userId) { Queries.courses(session) }, Parse::courses)
    var picked by rememberSaveable { mutableStateOf<Long?>(null) }
    val today = LocalDate.now()

    LoadedList(events, courses) {
        val now = Format.now()
        val all = events.data.orEmpty()
        val byDay = all.groupBy { Format.date(it.time) }
        item(key = "title") { TabTitle(if (session.firstName.isEmpty()) "Szia!" else "Szia, ${session.firstName}!") { if (unread != null) Bell(unread) } }
        item(key = "weeks") { TwoWeeks(byDay, today, picked?.let(LocalDate::ofEpochDay)) { picked = if (picked == it.toEpochDay()) null else it.toEpochDay() } }

        val day = picked?.let(LocalDate::ofEpochDay)
        if (day != null) {
            val list = byDay[day].orEmpty()
            item(key = "picked") { SectionTitle(Format.longDay(day, today)) }
            if (list.isEmpty()) item(key = "none") { Quiet("Erre a napra nincs határidő.") }
            items(list.size, key = { "p${list[it].id}" }) { EventRow(list[it], now) }
            return@LoadedList
        }

        val (late, coming) = all.partition { it.time < now }
        if (late.isNotEmpty()) {
            item(key = "late") { SectionTitle("Lejárt, még nincs kész", color = Bm.colors.danger) }
            items(late.size, key = { "l${late[it].id}" }) { EventRow(late[it], now, showDay = true) }
        }
        for ((date, list) in coming.groupBy { Format.date(it.time) }) {
            item(key = "d$date") { SectionTitle(Format.longDay(date, today)) }
            items(list.size, key = { "e${list[it].id}" }) { EventRow(list[it], now) }
        }
        if (coming.isEmpty()) item(key = "clear") { Quiet(if (late.isEmpty()) "Nincs közelgő határidőd." else "Más határidőd nincs.") }

        val recent = courses.data.orEmpty().filter { !it.isPast(now) && it.lastAccess > 0 }.sortedByDescending { it.lastAccess }.take(3)
        if (recent.isNotEmpty()) {
            item(key = "recent") { SectionTitle("Legutóbb megnyitott kurzusok") }
            items(recent.size, key = { "c${recent[it].id}" }) { CourseRow(recent[it]) }
        }
    }
}

@Composable
private fun Bell(unread: Int) {
    val nav = LocalNav.current
    BadgedBox({ if (unread > 0) Badge(Modifier.offset((-10).dp, 8.dp), containerColor = Bm.colors.danger, contentColor = Bm.colors.canvas) { Text(if (unread > 9) "9+" else "$unread") } }) {
        IconAction(Icons.Bell, if (unread > 0) "Értesítések, $unread olvasatlan" else "Értesítések") { nav.go("notifications") }
    }
}

@Composable
fun Quiet(text: String) = Text(text, Modifier.padding(horizontal = 16.dp, vertical = 10.dp), style = Bm.type.bodyMedium, color = Bm.colors.muted)

/** This week and the next as a timetable. Each deadline is a block of its course's colour under its day. */
@Composable
private fun TwoWeeks(byDay: Map<LocalDate, List<Event>>, today: LocalDate, picked: LocalDate?, onPick: (LocalDate) -> Unit) {
    val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    DayGrid(2) { n, modifier ->
        val date = monday.plusDays(n.toLong())
        DayCell(date, today, byDay[date].orEmpty(), date == picked, date < today, 66, modifier) { onPick(date) }
    }
}

/** Weekday names over rows of seven days, with a strong line on top as on a printed timetable. */
@Composable
fun DayGrid(weeks: Int, day: @Composable (Int, Modifier) -> Unit) = Column(Modifier.padding(horizontal = 16.dp)) {
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp)) {
        for (name in Format.weekdays) Text(name, Modifier.weight(1f), style = Bm.type.labelMedium, color = Bm.colors.muted, textAlign = TextAlign.Center)
    }
    HorizontalDivider(thickness = 2.dp, color = Bm.colors.text)
    val line = Bm.colors.line
    Column(Modifier.drawBehind { drawRect(line, size = Size(1.dp.toPx(), size.height)) }) {
        for (week in 0 until weeks) Row(Modifier.fillMaxWidth()) {
            for (d in 0..6) day(week * 7 + d, Modifier.weight(1f).drawBehind {
                val w = 1.dp.toPx()
                drawRect(line, Offset(size.width - w, 0f), Size(w, size.height))
                drawRect(line, Offset(0f, size.height - w), Size(size.width, w))
            })
        }
    }
}

/** A day's height in the grid; it grows with the phone's text size. */
@Composable
fun dayHeight(height: Int) = with(LocalDensity.current) { maxOf(height.dp, height.sp.toDp()) }

@Composable
fun DayCell(date: LocalDate, today: LocalDate, events: List<Event>, selected: Boolean, dim: Boolean, height: Int, modifier: Modifier, onClick: () -> Unit) {
    val colors = Bm.colors
    val label = Format.longDay(date, today) + if (events.isEmpty()) ", nincs esemény" else ", ${events.size} esemény"
    Column(
        modifier.height(dayHeight(height)).clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = label; this.selected = selected }
            .then(if (selected) Modifier.border(3.dp, colors.text) else Modifier).padding(if (selected) 4.dp else 2.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Box(Modifier.fillMaxWidth().background(if (date == today) colors.accentFill else Color.Transparent), Alignment.Center) {
            Text("${date.dayOfMonth}", style = dayNumber(), color = if (date == today) colors.onAccent else if (dim) colors.muted else colors.text)
        }
        val shown = events.take(3)
        for (e in shown) Box(Modifier.fillMaxWidth().weight(1f).clip(RoundedCornerShape(2.dp)).background(colors.course(e.courseId)), Alignment.Center) {
            // Three in a day leave no room for letters; the row below the grid has them.
            if (shown.size < 3 && e.courseName.isNotEmpty()) Text(
                Format.letter(e.courseName), Modifier.wrapContentHeight(unbounded = true),
                style = if (shown.size == 1) dayNumber() else Bm.type.labelSmall.copy(fontWeight = FontWeight.ExtraBold), color = Palette.onCourse,
            )
        }
    }
}

@Composable
private fun dayNumber() = Bm.type.displaySmall.copy(fontSize = 16.sp, lineHeight = 19.sp)

@Composable
fun EventRow(event: Event, now: Long, showDay: Boolean = false) {
    val nav = LocalNav.current
    TimeBlock(event.courseId, event.name, event.courseName, time = Format.time(event.time), day = if (showDay) Format.shortDay(Format.date(event.time)) else "", state = if (event.time < now) "Lejárt" else "") {
        when {
            event.cmid != null -> nav.go("module/${event.courseId}/${event.cmid}")
            event.url != null -> nav.link(event.url)
        }
    }
}
