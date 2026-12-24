package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.rememberLoaded
import java.time.LocalDate
import java.time.YearMonth

@Composable
fun CalendarScreen() {
    val today = LocalDate.now()
    var day by rememberSaveable { mutableLongStateOf(today.toEpochDay()) }
    val selected = LocalDate.ofEpochDay(day)
    val month = YearMonth.from(selected)
    val events = rememberLoaded(remember(month) { Queries.month(month) }, Parse::month)

    fun move(months: Long) {
        val target = month.plusMonths(months)
        day = (if (target == YearMonth.from(today)) today else target.atDay(1)).toEpochDay()
    }

    Column {
        // Outside the list, so changing month works while a month is loading or failed.
        TabTitle(Format.month(selected).replaceFirstChar { it.uppercase() }) {
            if (month != YearMonth.from(today)) TextButton({ day = today.toEpochDay() }) { Text("Ma", style = Bm.type.labelLarge, color = Bm.colors.accent) }
            IconAction(Icons.Left, "Előző hónap") { move(-1) }
            IconAction(Icons.Right, "Következő hónap") { move(1) }
        }
        Column(Modifier.padding(horizontal = 16.dp)) {
            WeekdayNames()
            val lead = month.atDay(1).dayOfWeek.value - 1
            for (week in 0 until (lead + month.lengthOfMonth() + 6) / 7) Row(Modifier.fillMaxWidth()) {
                for (d in 0..6) {
                    val n = week * 7 + d - lead + 1
                    if (n in 1..month.lengthOfMonth()) {
                        val date = month.atDay(n)
                        DayCell(date, today, events.data?.get(n).orEmpty(), date == selected, false, Modifier.weight(1f)) { day = date.toEpochDay() }
                    } else {
                        Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
        LoadedList(events) {
            val list = events.data?.get(selected.dayOfMonth).orEmpty()
            item(key = "day") { SectionTitle(Format.longDay(selected, today)) }
            if (list.isEmpty()) item(key = "none") { Quiet("Ezen a napon nincs esemény.") }
            items(list.size) { EventRow(list[it], 0) }
        }
    }
}
