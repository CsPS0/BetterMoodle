package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CourseBar
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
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
fun Quiet(text: String) = Text(text, Modifier.padding(horizontal = 20.dp, vertical = 10.dp), style = Bm.type.bodyMedium, color = Bm.colors.muted)

/** This week and the next. Each deadline is a bar in its course's colour under its day. */
@Composable
private fun TwoWeeks(byDay: Map<LocalDate, List<Event>>, today: LocalDate, picked: LocalDate?, onPick: (LocalDate) -> Unit) {
    val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    Column(Modifier.padding(horizontal = 16.dp).background(Bm.colors.surface, RoundedCornerShape(20.dp)).border(1.dp, Bm.colors.line, RoundedCornerShape(20.dp)).padding(horizontal = 8.dp, vertical = 12.dp)) {
        WeekdayNames()
        for (week in 0L..1L) Row(Modifier.fillMaxWidth()) {
            for (d in 0L..6L) {
                val date = monday.plusDays(week * 7 + d)
                DayCell(date, today, byDay[date].orEmpty(), date == picked, date < today, Modifier.weight(1f)) { onPick(date) }
            }
        }
    }
}

@Composable
fun WeekdayNames() = Row(Modifier.fillMaxWidth().padding(bottom = 4.dp)) {
    for (name in Format.weekdays) Text(name, Modifier.weight(1f), style = Bm.type.labelMedium, color = Bm.colors.muted, textAlign = TextAlign.Center)
}

@Composable
fun DayCell(date: LocalDate, today: LocalDate, events: List<Event>, selected: Boolean, dim: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val colors = Bm.colors
    val label = Format.longDay(date, today) + if (events.isEmpty()) ", nincs esemény" else ", ${events.size} esemény"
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
            for (e in events.take(3)) Box(Modifier.width(20.dp).height(4.dp).background(colors.course(e.courseId).copy(alpha = if (dim) 0.45f else 1f), CircleShape))
        }
    }
}

@Composable
fun EventRow(event: Event, now: Long, showDay: Boolean = false) {
    val nav = LocalNav.current
    val late = event.time < now
    Row(
        Modifier.fillMaxWidth()
            .clickable {
                when {
                    event.cmid != null -> nav.go("module/${event.courseId}/${event.cmid}")
                    event.url != null -> nav.link(event.url)
                }
            }
            .padding(start = 20.dp, end = 16.dp, top = 9.dp, bottom = 9.dp).height(IntrinsicSize.Min),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.width(if (showDay) 78.dp else 46.dp)) {
            if (showDay) Text(Format.shortDay(Format.date(event.time)), style = Bm.type.bodySmall, color = Bm.colors.danger, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(Format.time(event.time), style = Bm.type.bodySmall, color = if (late && showDay) Bm.colors.danger else Bm.colors.secondary)
        }
        CourseBar(event.courseId)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f).padding(vertical = 2.dp)) {
            Text(event.name, style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (event.courseName.isNotEmpty()) Text(event.courseName, style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (event.module.isNotEmpty()) Icon(Icons.module(event.module), null, Modifier.padding(start = 8.dp).size(18.dp), tint = Bm.colors.muted)
    }
}
