package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.BuildConfig
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Notification
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.Line
import io.github.csps0.bettermoodle.ui.Loaded
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.ThemeChoice
import io.github.csps0.bettermoodle.ui.attempt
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
            items(all.size, key = { all[it].id }) { i ->
                val n = all[i]
                val expanded = open == n.id
                Column(
                    Modifier.fillMaxWidth().clickable {
                        open = if (expanded) null else n.id
                        if (!n.read && !expanded && session.has("core_message_mark_notification_read")) scope.launch {
                            if (attempt(app, nav) { app.api.call("core_message_mark_notification_read", mapOf("notificationid" to n.id)) }) loaded.refresh()
                        }
                    }.padding(horizontal = 16.dp, vertical = 12.dp),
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
                Line()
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
        TabTitle(session.fullName.ifEmpty { "Profil" })
        Text(session.siteName, Modifier.padding(horizontal = 16.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
        Text(session.site.removePrefix("https://"), Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
        if (session.has("gradereport_overview_get_course_grades")) ItemRow("Jegyeim", icon = Icons.Chart, onClick = { nav.go("grades") }) { Chevron() }
        ItemRow("Letöltött fájlok", icon = Icons.Download, onClick = { nav.go("downloads") }) { Chevron() }
        ItemRow("Moodle weboldal", subtitle = "Üzenetek, tesztek és minden más", icon = Icons.Globe, onClick = { nav.go(webRoute("${session.site}/my/", session.siteName)) }) { Chevron() }
        Line()
        ItemRow("Megjelenés", subtitle = app.theme.label, icon = Icons.Theme, onClick = { pickTheme = true }) { Chevron() }
        ItemRow("Kijelentkezés", icon = Icons.SignOut, onClick = { confirmOut = true })
        Text("BetterMoodle ${BuildConfig.VERSION_NAME}", Modifier.padding(16.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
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

@Composable
fun AllGradesScreen() = Screen("Jegyeim") {
    val nav = LocalNav.current
    val session = LocalApp.current.session ?: return@Screen
    val grades = rememberLoaded(remember(session.userId) { Queries.allGrades(session) }, Parse::courseGrades)
    val courses = rememberLoaded(remember(session.userId) { Queries.courses(session) }, Parse::courses)
    LoadedList(grades, courses) {
        val rows = courses.data.orEmpty().filter { it.id in grades.data.orEmpty() }
        if (rows.isEmpty() && courses.data != null) item { Empty("Még nincs jegyed", "Az értékelt kurzusok itt jelennek meg.") }
        items(rows.size, key = { rows[it].id }) { i ->
            val grade = grades.data?.get(rows[i].id).orEmpty()
            val none = grade.isEmpty() || grade == "-"
            ItemRow(rows[i].name, onClick = { nav.go("course/${rows[i].id}?tab=1") }) {
                Text(if (none) "Még nincs jegy" else grade, style = if (none) Bm.type.bodySmall else Bm.type.titleLarge, color = if (none) Bm.colors.muted else Bm.colors.text)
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
        items(items.size, key = { items[it].key }) { i ->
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
