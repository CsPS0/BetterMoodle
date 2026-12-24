package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.DeadlineRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.Nav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.dueTone
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rememberLoaded
import java.time.LocalDate

/** The courses as books on a shelf, then what is due. [unread] is null where Moodle has no notifications for apps. */
@Composable
fun HomeScreen(unread: Int?) {
    val app = LocalApp.current
    val session = app.session ?: return
    val events = rememberLoaded(remember { Queries.deadlines() }, Parse::events)
    val courses = rememberCourses(session)
    val today = LocalDate.now()
    val original = Bm.original
    var picked by rememberSaveable { mutableStateOf<Long?>(null) }

    LoadedList(events, courses, band = true) {
        val now = Format.now()
        val all = events.data.orEmpty()
        if (original) {
            item(key = "title") { TabTitle(greeting(session), { if (unread != null) Bell(unread) }) }
            return@LoadedList originalHome(all, courses.data.orEmpty(), now, today, picked?.let(LocalDate::ofEpochDay)) { d -> picked = d.toEpochDay().takeIf { it != picked } }
        }
        item(key = "title") {
            TabTitle(greeting(session), { if (unread != null) Bell(unread) }) {
                val shelf = courses.data?.filter { !it.isPast(now) }?.sortedByDescending { it.lastAccess }
                if (shelf?.isEmpty() != true && (shelf != null || courses.error == null)) Shelf(shelf, all)
            }
        }

        val (late, coming) = all.partition { it.time < now }
        fun part(name: String, title: String, list: List<Event>, colour: @Composable () -> Color = { Bm.colors.text }, date: String? = null) {
            if (list.isEmpty()) return
            item(key = name) { SectionTitle(title, color = colour(), trailing = date) }
            cardItems(list.size, key = { "$name${list[it].id}" }) { EventRow(list[it], now) }
        }
        part("late", "Lejárt", late, { Bm.colors.danger })
        val byDay = coming.groupBy { Format.date(it.time) }
        val tomorrow = today.plusDays(1)
        part("today", "Ma", byDay[today].orEmpty(), date = Format.plainDay(today))
        part("tomorrow", "Holnap", byDay[tomorrow].orEmpty(), date = Format.plainDay(tomorrow))
        part("later", "Később", coming.filter { Format.date(it.time) > tomorrow })
        if (coming.isEmpty()) item(key = "clear") { Quiet(if (late.isEmpty()) "Nincs közelgő határidőd." else "Más határidőd nincs.") }
    }
}

private fun greeting(session: Session) = if (session.firstName.isEmpty()) "Szia!" else "Szia, ${session.firstName}!"

/** Null [courses] are still on their way: empty places keep the list below from jumping. */
@Composable
private fun Shelf(courses: List<Course>?, events: List<Event>) = LazyRow(
    Modifier.padding(top = 10.dp), contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp),
) {
    if (courses == null) items(3) { Box(Modifier.size(118.dp, 156.dp).background(Bm.colors.elevated, Bm.shape)) }
    else items(courses.size, key = { courses[it].id }) { i ->
        val nav = LocalNav.current
        val c = courses[i]
        val open = events.count { it.courseId == c.id }
        Column(Modifier.width(118.dp).clickable { nav.go("course/${c.id}") }) {
            CourseCover(c.id, Modifier.size(118.dp, 156.dp), c.name, labelled = true)
            // Under the book, not on it: it would cover the picture.
            Text(if (open > 0) "$open teendő" else "", Modifier.padding(start = 2.dp, top = 6.dp), style = Bm.type.labelLarge, color = Bm.colors.text)
        }
    }
}

@Composable
private fun Bell(unread: Int) {
    val nav = LocalNav.current
    BadgedBox({ if (unread > 0) Badge(Modifier.offset((-10).dp, 8.dp), containerColor = if (Bm.original) Bm.colors.danger else Bm.colors.text, contentColor = Bm.colors.canvas) { Text(if (unread > 9) "9+" else "$unread") } }) {
        IconAction(Icons.Bell, if (unread > 0) "Értesítések, $unread olvasatlan" else "Értesítések") { nav.go("notifications") }
    }
}

@Composable
fun Quiet(text: String) = Text(text, Modifier.padding(horizontal = 20.dp, vertical = 10.dp), style = Bm.type.bodyMedium, color = Bm.colors.muted)

@Composable
fun EventRow(event: Event, now: Long) {
    val nav = LocalNav.current
    val side = Format.dueSide(event.time, now)
    DeadlineRow(event.courseId, event.name, event.courseName, side.main, side.small, dueTone(side)) { nav.open(event) }
}

internal fun Nav.open(event: Event) = when {
    event.cmid != null -> go("module/${event.courseId}/${event.cmid}")
    event.url != null -> link(event.url)
    else -> Unit
}
