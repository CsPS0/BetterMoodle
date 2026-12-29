package io.github.csps0.bettermoodle.ui.screens

import android.animation.ValueAnimator
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.Cover
import io.github.csps0.bettermoodle.ui.DeadlineRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.Nav
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.dueTone
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rememberLoaded
import io.github.csps0.bettermoodle.ui.rememberTasks
import kotlinx.coroutines.delay
import java.time.LocalDate

/** The courses as books on a shelf, then what waits for the user's grades and what is due. [unread] is null where Moodle has no notifications for apps. */
@Composable
fun HomeScreen(unread: Int?) {
    val app = LocalApp.current
    val session = app.session ?: return
    val events = rememberLoaded(remember { Queries.deadlines() }, Parse::events)
    val courses = rememberCourses(session)
    val today = LocalDate.now()
    val original = Bm.original
    val settings = app.settings
    val update = app.update
    // They wait for the deadlines, which everybody comes for. The original look has them only among the tasks, as in the extension.
    val tasks = if (original || events.data == null) null else rememberTasks(session, toGrade = true)
    var picked by rememberSaveable { mutableStateOf<Long?>(null) }
    val same = remember(courses.data, settings, app.aside) { Cover.twins(courses.data.orEmpty().filter { !it.isPast(Format.now()) }, settings, app.aside.same) }

    LoadedList(*listOfNotNull(events, courses, tasks).toTypedArray(), band = true) {
        val now = Format.now()
        // What has opened is not over.
        val all = events.data.orEmpty().filter { it.time >= now || settings.late && !it.opens }
        if (original) {
            item(key = "title") { TabTitle(greeting(session), { if (unread != null) Bell(unread) }) }
            if (update != null) item(key = "update") { NewVersion(update) }
            return@LoadedList originalHome(all, courses.data.orEmpty(), now, today, picked?.let(LocalDate::ofEpochDay)) { d -> picked = d.toEpochDay().takeIf { it != picked } }
        }
        item(key = "title") {
            TabTitle(greeting(session), { if (unread != null) Bell(unread) }) {
                if (!settings.shelf) return@TabTitle
                val shelf = courses.data?.filter { !it.isPast(now) }?.sortedByDescending { it.lastAccess }
                if (shelf?.isEmpty() != true && (shelf != null || courses.error == null)) Shelf(shelf, all)
            }
        }

        // One at a time: the deadlines are what the user came for.
        when {
            update != null -> item(key = "update") { NewVersion(update) }
            !settings.notify && !settings.offered -> item(key = "offer") { OfferNotifications() }
            same.isNotEmpty() -> item(key = "same") { SameCovers(same) }
        }

        // The oldest first, as among the tasks, but what is left of last year's courses does not push out this year's.
        val over = courses.data.orEmpty().filter { it.isPast(now) }.map { it.id }.toSet()
        val waiting = Tasks.parts(tasks?.data.orEmpty().filter { it.waiting > 0 }, now).flatMap { it.second }.sortedBy { it.assignment.courseId in over }
        if (waiting.isNotEmpty()) {
            val rows = if (waiting.size > 4) 3 else waiting.size
            item(key = "grading") { SectionTitle(tr("Javításra vár"), trailing = "${waiting.size}") }
            cardItems(if (rows < waiting.size) rows + 1 else rows, key = { if (it < rows) "g${waiting[it].assignment.id}" else "more" }) {
                if (it < rows) TaskRow(waiting[it], Tasks.Part.Grading, now) else MoreTasks(waiting.size - rows)
            }
        }

        val (late, coming) = all.partition { it.time < now }
        fun part(name: String, title: String, list: List<Event>, colour: @Composable () -> Color = { Bm.colors.text }, date: String? = null) {
            if (list.isEmpty()) return
            item(key = name) { SectionTitle(title, color = colour(), trailing = date) }
            cardItems(list.size, key = { "$name${list[it].id}" }) { EventRow(list[it], now) }
        }
        part("late", tr("Lejárt"), late, { Bm.colors.danger })
        val byDay = coming.groupBy { Format.date(it.time) }
        val tomorrow = today.plusDays(1)
        part("today", tr("Ma"), byDay[today].orEmpty(), date = Format.plainDay(today))
        part("tomorrow", tr("Holnap"), byDay[tomorrow].orEmpty(), date = Format.plainDay(tomorrow))
        part("later", tr("Később"), coming.filter { Format.date(it.time) > tomorrow })
        if (coming.isEmpty()) item(key = "clear") { Quiet(if (late.isEmpty()) tr("Nincs közelgő határidőd.") else tr("Más határidőd nincs.")) }
    }
}

private fun greeting(session: Session) = if (session.firstName.isEmpty()) tr("Szia!") else tr("Szia, {1}!", session.firstName)

/** Null [courses] are still on their way: empty places keep the list below from jumping. */
@Composable
private fun Shelf(courses: List<Course>?, events: List<Event>) {
    val place = rememberLazyListState()
    // The list follows the book that was first. When another one takes its place, that is the one to see.
    val front = courses?.first()?.id
    var shown by rememberSaveable { mutableStateOf<Long?>(null) }
    LaunchedEffect(front) {
        // Only a request: the shelf can get its books while the list around it is being measured, and nothing may measure again then.
        if (front != null && front != shown) place.requestScrollToItem(0)
        if (front != null) shown = front
    }
    val app = LocalApp.current
    var arriving by remember { mutableStateOf(!app.shelfFilled && ValueAnimator.areAnimatorsEnabled()) }
    LaunchedEffect(courses != null) {
        if (courses == null) return@LaunchedEffect
        app.shelfFilled = true
        delay(1200) // a book that is scrolled back to later is already there
        arriving = false
    }
    // The board the books stand on. It is drawn on the row, so it stays while they scroll.
    val board = Bm.colors.hover
    val stands = Modifier.padding(top = 10.dp).drawBehind { drawRect(board, Offset(0f, 156.dp.toPx()), Size(size.width, 7.dp.toPx())) }
    LazyRow(stands, place, contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        if (courses == null) items(3) { Box(Modifier.padding(bottom = 7.dp).size(118.dp, 156.dp).background(Bm.colors.elevated, Bm.shape)) }
        else items(courses.size, key = { courses[it].id }) { i ->
            val nav = LocalNav.current
            val c = courses[i]
            val open = events.count { it.courseId == c.id }
            Column((if (arriving) Modifier.arrive(i) else Modifier).width(118.dp).clickable { nav.go("course/${c.id}") }) {
                CourseCover(c.id, Modifier.size(118.dp, 156.dp), c.name, labelled = true)
                Spacer(Modifier.height(7.dp)) // the board
                // Under the book, not on it: it would cover the picture.
                if (app.settings.counts) Text(if (open > 0) tr("{1} teendő", open) else "", Modifier.padding(start = 2.dp, top = 6.dp), style = Bm.type.labelLarge, color = Bm.colors.text)
            }
        }
    }
}

/** Two books with the same picture are easy to mix up. The user can choose another one, or say that it is fine. */
@Composable
private fun SameCovers(groups: List<List<Course>>) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val all = groups.flatten()
    Spacer(Modifier.height(16.dp))
    CardRow {
        Row(Modifier.padding(start = 12.dp, top = 12.dp, end = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(horizontalArrangement = Arrangement.spacedBy((-9).dp)) {
                for (course in groups.first().take(3)) CourseCover(course.id, Modifier.background(Bm.colors.surface, RoundedCornerShape(5.dp)).padding(2.dp).size(36.dp, 48.dp), course.name)
            }
            Text(
                when {
                    all.size == 2 -> tr("{1} és {2} borítóján ugyanaz a rajz van.", app.names.course(all[0].id, all[0].name), app.names.course(all[1].id, all[1].name))
                    groups.size == 1 -> tr("{1} kurzusod borítóján ugyanaz a rajz van.", all.size)
                    else -> tr("{1} kurzusod borítóján olyan rajz van, ami egy másikon is.", all.size)
                },
                Modifier.weight(1f).padding(start = 12.dp), style = Bm.type.bodyMedium, color = Bm.colors.text,
            )
        }
        Row(Modifier.padding(start = 12.dp, top = 10.dp, bottom = 12.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            SideButton(tr("Lecserélem")) { nav.go("settings/same") }
            TextButton({
                app.change(app.aside.copy(same = app.aside.same + groups.map { group -> group.map { it.id }.toSet() }))
                nav.message(tr("Rendben, maradnak. A beállításokban később is átállíthatod őket."))
            }, Modifier.heightIn(min = 48.dp)) { Text(tr("Maradjon így"), style = Bm.type.labelLarge, color = Bm.colors.secondary) }
        }
    }
}

/** Slides the [place]th book in from the right, leaning, one after the other. */
@Composable
private fun Modifier.arrive(place: Int): Modifier {
    val here = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay(70L * minOf(place, 8))
        here.animateTo(1f, tween(460, easing = CubicBezierEasing(0.3f, 1.25f, 0.5f, 1f)))
    }
    return graphicsLayer {
        val left = 1f - here.value
        alpha = (here.value * 1.6f).coerceIn(0f, 1f)
        translationX = left * 54.dp.toPx()
        rotationZ = left * 11f
        transformOrigin = TransformOrigin(1f, 1f)
    }
}

@Composable
private fun Bell(unread: Int) {
    val nav = LocalNav.current
    BadgedBox({ if (unread > 0) Badge(Modifier.offset((-10).dp, 8.dp), containerColor = if (Bm.original) Bm.colors.danger else Bm.colors.text, contentColor = Bm.colors.canvas) { Text(if (unread > 9) "9+" else "$unread") } }) {
        IconAction(Icons.Bell, if (unread > 0) tr("Értesítések, {1} olvasatlan", unread) else tr("Értesítések")) { nav.go("notifications") }
    }
}

@Composable
private fun MoreTasks(count: Int) {
    val nav = LocalNav.current
    Text(tr("és még {1} feladat", count), Modifier.fillMaxWidth().clickable { nav.go("tasks") }.padding(horizontal = 16.dp, vertical = 14.dp), style = Bm.type.labelLarge, color = Bm.colors.accent)
}

@Composable
fun Quiet(text: String) = Text(text, Modifier.padding(horizontal = 20.dp, vertical = 10.dp), style = Bm.type.bodyMedium, color = Bm.colors.muted)

@Composable
fun EventRow(event: Event, now: Long) {
    val nav = LocalNav.current
    val side = Format.dueSide(event.time, now)
    DeadlineRow(event.courseId, event.name, event.courseName, side.main, side.small, dueTone(side)) { nav.open(event) }
}

/** The same under a day of the calendar: the day is known, and what is over there may well have been done. */
@Composable
fun DayEventRow(event: Event) {
    val nav = LocalNav.current
    DeadlineRow(event.courseId, event.name, event.courseName, Format.time(event.time), "") { nav.open(event) }
}

internal fun Nav.open(event: Event) = when {
    event.cmid != null -> go("module/${event.courseId}/${event.cmid}")
    event.url != null -> link(event.url)
    else -> Unit
}
