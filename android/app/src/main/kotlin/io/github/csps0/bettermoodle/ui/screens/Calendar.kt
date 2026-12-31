package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.core.CalendarMonth
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberLoaded
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId

@Composable
fun CalendarScreen() {
    val today = LocalDate.now()
    var day by rememberSaveable { mutableLongStateOf(today.toEpochDay()) }
    val selected = LocalDate.ofEpochDay(day)
    val month = YearMonth.from(selected)
    val zone = ZoneId.systemDefault()
    val own = rememberMonth(month, zone)
    val beside = listOf(-1L, 1L).map { rememberMonth(if (own.data?.shifted == true) month.plusMonths(it) else null, zone) }
    val parts = (listOf(own) + beside).mapNotNull { it.data }
    val events = remember(month, parts) { CalendarMonth.days(month, parts, zone) }

    fun move(months: Long) {
        val target = month.plusMonths(months)
        day = (if (target == YearMonth.from(today)) today else target.atDay(1)).toEpochDay()
    }

    Column {
        // Outside the list, so changing month works while a month is loading or failed.
        val original = Bm.original
        TabTitle(Format.month(selected).replaceFirstChar { it.uppercase() }, {
            if (month != YearMonth.from(today)) TextButton({ day = today.toEpochDay() }) { Text(tr("Ma"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
            IconAction(Icons.Left, tr("Előző hónap")) { move(-1) }
            IconAction(Icons.Right, tr("Következő hónap")) { move(1) }
        })
        val lead = month.atDay(1).dayOfWeek.value - 1
        DayGrid((lead + month.lengthOfMonth() + 6) / 7) { cell, modifier ->
            val n = cell - lead + 1
            if (n in 1..month.lengthOfMonth()) {
                val date = month.atDay(n)
                val list = events[n].orEmpty()
                if (original) BarDay(date, today, list, date == selected, false, modifier) { day = date.toEpochDay() }
                else DayCell(date, today, list, date == selected, modifier) { day = date.toEpochDay() }
            } else {
                Spacer(modifier.height(dayHeight()))
            }
        }
        LoadedList(own, *beside.toTypedArray()) {
            val now = Format.now()
            val list = events[selected.dayOfMonth].orEmpty()
            item(key = "day") {
                val name = Format.day(selected, today)
                if (original) SectionTitle(Format.longDay(selected, today)) else SectionTitle(name, trailing = Format.plainDay(selected).takeIf { !name.contains(it, true) })
            }
            if (list.isEmpty()) item(key = "none") { Quiet(tr("Ezen a napon nincs esemény.")) }
            cardItems(list.size) { if (original) TimeRow(list[it], now) else DayEventRow(list[it]) }
        }
    }
}

@Composable
private fun rememberMonth(month: YearMonth?, zone: ZoneId) = rememberLoaded(remember(month) { month?.let(Queries::month) }) { Parse.month(it, zone) }

/** Weekday names over rows of seven days. */
@Composable
private fun DayGrid(weeks: Int, day: @Composable (Int, Modifier) -> Unit) = Column(
    if (Bm.original) Modifier.padding(horizontal = 16.dp)
    else Modifier.padding(start = 12.dp, end = 12.dp, top = 12.dp).background(Bm.colors.surface, RoundedCornerShape(12.dp)).padding(horizontal = 6.dp, vertical = 10.dp),
) {
    WeekdayNames()
    for (week in 0 until weeks) Row(Modifier.fillMaxWidth()) {
        for (d in 0..6) day(week * 7 + d, Modifier.weight(1f))
    }
}

/** A day's height in the grid; it grows with the phone's text size. */
@Composable
private fun dayHeight() = with(LocalDensity.current) { maxOf(52.dp, 52.sp.toDp()) }

/** A day with its courses as small books: the first three; the rows below the grid have them all. */
@Composable
private fun DayCell(date: LocalDate, today: LocalDate, events: List<Event>, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val colors = Bm.colors
    val label = Format.longDay(date, today) + if (events.isEmpty()) tr(", nincs esemény") else tr(", {1} esemény", events.size)
    Column(
        modifier.height(dayHeight()).padding(1.dp).clip(Bm.shape).background(if (selected) colors.hover else Color.Transparent).clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = label; this.selected = selected }.padding(top = 3.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val now = date == today
        Text(
            "${date.dayOfMonth}", Modifier.background(if (now) colors.accentFill else Color.Transparent, CircleShape).widthIn(min = 26.dp).padding(horizontal = 4.dp, vertical = 3.dp),
            style = Bm.type.labelLarge, fontWeight = if (now || selected) FontWeight.Bold else FontWeight.Medium, color = if (now) colors.onAccent else colors.text, textAlign = TextAlign.Center,
        )
        Row(Modifier.padding(top = 1.dp), horizontalArrangement = Arrangement.spacedBy(1.dp)) {
            for (e in events.take(3)) CourseCover(e.courseId, Modifier.size(14.dp, 18.dp), e.courseName)
        }
    }
}
