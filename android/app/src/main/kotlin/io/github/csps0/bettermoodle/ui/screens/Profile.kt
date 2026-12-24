package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.BuildConfig
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Notification
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.CoverRow
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.Loaded
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.Look
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.ThemeChoice
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberCourses
import io.github.csps0.bettermoodle.ui.rememberLoaded
import kotlinx.coroutines.launch

@Composable
fun NotificationsScreen(loaded: Loaded<List<Notification>>) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val session = app.session ?: return
    var open by remember { mutableStateOf<Long?>(null) }

    Screen("Értesítések", actions = {
        if (loaded.data.orEmpty().any { !it.read } && session.has("core_message_mark_all_notifications_as_read")) {
            TextButton({
                scope.launch {
                    attempt(app, nav) { app.api.call("core_message_mark_all_notifications_as_read", mapOf("useridto" to session.userId)) }
                    loaded.refresh()
                }
            }) { Text("Mind olvasott", style = Bm.type.labelLarge, color = Bm.colors.accent) }
        }
    }) {
        LoadedList(loaded) {
            val all = loaded.data.orEmpty()
            if (all.isEmpty()) item { Empty("Nincs értesítésed", "Az új jegyek, bejegyzések és határidők itt jelennek meg.") }
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(all.size, key = { all[it].id }) { i ->
                val n = all[i]
                val expanded = open == n.id
                Column(
                    Modifier.fillMaxWidth().clickable {
                        open = if (expanded) null else n.id
                        if (!n.read && !expanded && session.has("core_message_mark_notification_read")) scope.launch {
                            if (attempt(app, nav) { app.api.call("core_message_mark_notification_read", mapOf("notificationid" to n.id)) }) loaded.refresh()
                        }
                    }.padding(horizontal = Bm.inset, vertical = 12.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (!n.read) Box(Modifier.padding(end = 10.dp).size(8.dp).background(Bm.colors.accent, CircleShape))
                        Text(n.subject, Modifier.weight(1f), style = if (n.read) Bm.type.bodyMedium else Bm.type.labelLarge, color = Bm.colors.text, maxLines = if (expanded) 6 else 2, overflow = TextOverflow.Ellipsis)
                    }
                    Text(Format.ago(n.time), Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
                    if (expanded) {
                        if (n.text.isNotEmpty()) Text(n.text, Modifier.padding(top = 8.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                        n.url?.let { url -> TextButton({ nav.link(url) }) { Text("Megnyitás", style = Bm.type.labelLarge, color = Bm.colors.accent) } }
                    }
                }
            }
        }
    }
}

@Composable
fun ProfileScreen() {
    val app = LocalApp.current
    val nav = LocalNav.current
    val session = app.session ?: return
    var pickTheme by remember { mutableStateOf(false) }
    var confirmOut by remember { mutableStateOf(false) }

    Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        TabTitle(session.fullName.ifEmpty { "Profil" }) {
            Text(session.siteName, Modifier.padding(horizontal = 20.dp), style = Bm.type.bodyMedium, color = Bm.colors.text)
            Text(session.site.removePrefix("https://"), Modifier.padding(horizontal = 20.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
        }
        Spacer(Modifier.height(12.dp))
        if (session.has("gradereport_overview_get_course_grades")) CardRow(last = false) { ItemRow("Jegyeim", icon = Icons.Chart, onClick = { nav.go("grades") }) { Chevron() } }
        CardRow(first = !session.has("gradereport_overview_get_course_grades"), last = false) { ItemRow("Letöltött fájlok", icon = Icons.Download, onClick = { nav.go("downloads") }) { Chevron() } }
        CardRow(first = false) { ItemRow("Moodle weboldal", subtitle = "Üzenetek, tesztek és minden más", icon = Icons.Globe, onClick = { nav.go(webRoute("${session.site}/my/", session.siteName)) }) { Chevron() } }
        Spacer(Modifier.height(16.dp))
        CardRow(last = false) { ItemRow("Megjelenés", subtitle = app.theme.label, icon = Icons.Theme, onClick = { pickTheme = true }) { Chevron() } }
        CardRow(first = false, last = false) { ItemRow("Fejlesztői beállítások", icon = Icons.Sliders, onClick = { nav.go("developer") }) { Chevron() } }
        CardRow(first = false) { ItemRow("Kijelentkezés", icon = Icons.SignOut, onClick = { confirmOut = true }) }
        Text("BetterMoodle ${BuildConfig.VERSION_NAME}", Modifier.padding(20.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
    }

    if (pickTheme) AlertDialog(
        onDismissRequest = { pickTheme = false },
        title = { Text("Megjelenés", style = Bm.type.titleMedium) },
        text = {
            Column {
                for (t in ThemeChoice.entries) Row(Modifier.fillMaxWidth().clickable { app.chooseTheme(t) }, verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(app.theme == t, { app.chooseTheme(t) })
                    Text(t.label, style = Bm.type.bodyMedium)
                }
            }
        },
        confirmButton = { TextButton({ pickTheme = false }) { Text("Kész") } },
        containerColor = Bm.colors.elevated,
    )
    if (confirmOut) AlertDialog(
        onDismissRequest = { confirmOut = false },
        title = { Text("Kijelentkezel?", style = Bm.type.titleMedium) },
        text = { Text("A mentett jelszavad és adataid törlődnek a telefonról. A letöltött fájljaid megmaradnak.", style = Bm.type.bodyMedium) },
        confirmButton = { TextButton({ confirmOut = false; app.signOut() }) { Text("Kijelentkezés", color = Bm.colors.danger) } },
        dismissButton = { TextButton({ confirmOut = false }) { Text("Mégse") } },
        containerColor = Bm.colors.elevated,
    )
}

/** Things to try out. For now the one choice is between the textbooks and the app's first look. */
@Composable
fun DeveloperScreen() = Screen("Fejlesztői beállítások") {
    val app = LocalApp.current
    Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        SectionTitle("Kinézet")
        Column(Modifier.selectableGroup()) {
            for (look in Look.entries) CardRow(first = look == Look.entries.first(), last = look == Look.entries.last()) {
                Row(
                    Modifier.fillMaxWidth().selectable(app.look == look, role = Role.RadioButton) { app.chooseLook(look) }.heightIn(min = 60.dp).padding(horizontal = Bm.inset, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(look.label, style = Bm.type.titleSmall, color = Bm.colors.text)
                        Text(if (look == Look.Tankonyv) "Minden kurzus egy tankönyv, saját borítóval." else "Az első kinézet: kéthetes naptársáv és színes csíkok.", style = Bm.type.bodySmall, color = Bm.colors.muted)
                    }
                    RadioButton(app.look == look, null, Modifier.padding(start = 12.dp))
                }
            }
        }
    }
}

@Composable
fun AllGradesScreen() = Screen("Jegyeim") {
    val nav = LocalNav.current
    val session = LocalApp.current.session ?: return@Screen
    val grades = rememberLoaded(remember(session.userId) { Queries.allGrades(session) }, Parse::courseGrades)
    val courses = rememberCourses(session)
    LoadedList(grades, courses) {
        val rows = courses.data.orEmpty().filter { it.id in grades.data.orEmpty() }
        if (rows.isEmpty() && courses.data != null) item { Empty("Még nincs jegyed", "Az értékelt kurzusok itt jelennek meg.") }
        item(key = "gap") { Spacer(Modifier.height(12.dp)) }
        cardItems(rows.size, key = { rows[it].id }) { i ->
            val grade = grades.data?.get(rows[i].id).orEmpty()
            val none = grade.isEmpty() || grade == "-"
            CoverRow(rows[i].id, rows[i].name, rows[i].name, "", { nav.go("course/${rows[i].id}?tab=1") }) {
                Text(if (none) "Még nincs jegy" else grade, style = if (none) Bm.type.bodySmall else if (Bm.original) Bm.type.titleMedium else Bm.type.titleLarge, color = if (none) Bm.colors.muted else Bm.colors.text)
                Chevron()
            }
        }
    }
}

@Composable
fun DownloadsScreen() = Screen("Letöltött fájlok") {
    val app = LocalApp.current
    val nav = LocalNav.current
    var remove by remember { mutableStateOf<Downloads.Item?>(null) }
    val items = app.downloads.items.values.sortedByDescending { it.id }
    LoadedList(remember { Loaded.of(Unit) }) {
        if (items.isEmpty()) item { Empty("Még nem töltöttél le semmit", "A letöltött fájlok internet nélkül is megnyílnak. A telefon Letöltések mappájában is ott vannak.") }
        item(key = "gap") { Spacer(Modifier.height(12.dp)) }
        cardItems(items.size, key = { items[it].key }) { i ->
            val d = items[i]
            val state = when (d.state) {
                Downloads.State.Running -> d.progress?.let { "Letöltés, ${(it * 100).toInt()}%" } ?: "Letöltés"
                Downloads.State.Failed -> "Nem sikerült"
                Downloads.State.Done -> Format.size(d.size)
            }
            ItemRow(d.name, subtitle = state, icon = Icons.File, onClick = { if (d.state == Downloads.State.Done) nav.openDownload(d) }) {
                IconAction(Icons.Trash, "Törlés: ${d.name}") { remove = d }
            }
        }
    }
    remove?.let { d ->
        AlertDialog(
            onDismissRequest = { remove = null },
            title = { Text("Törlöd a fájlt?", style = Bm.type.titleMedium) },
            text = { Text("${d.name} a telefonról törlődik. A Moodle-ről újra letöltheted.", style = Bm.type.bodyMedium) },
            confirmButton = { TextButton({ app.downloads.remove(d.key); remove = null }) { Text("Törlés", color = Bm.colors.danger) } },
            dismissButton = { TextButton({ remove = null }) { Text("Mégse") } },
            containerColor = Bm.colors.elevated,
        )
    }
}
