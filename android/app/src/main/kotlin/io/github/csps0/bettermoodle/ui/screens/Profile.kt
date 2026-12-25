package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import io.github.csps0.bettermoodle.core.Aside
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Notification
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.tr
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
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.TabTitle
import io.github.csps0.bettermoodle.ui.Text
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
    val all = loaded.data.orEmpty().filter { !app.aside.isGone(it.id) }

    /** One that is off the list is read as well: otherwise Moodle would go on counting it. */
    suspend fun markRead(function: String, params: Map<String, Any?>): Boolean {
        if (session.has(function) && !attempt(app, nav) { app.api.call(function, params) }) return false
        loaded.refresh()
        return true
    }
    fun take(message: String, to: Aside) {
        val before = app.aside
        app.change(to)
        nav.message(message, tr("Visszavonás")) { app.change(app.aside.withGoneOf(before)) }
    }
    fun delete(n: Notification) = scope.launch {
        if (n.read || markRead("core_message_mark_notification_read", mapOf("notificationid" to n.id))) take(tr("Törölve a listából."), app.aside.without(n.id))
    }
    fun clear() = scope.launch {
        // Nobody has seen the ones that came since the list was read, so those stay.
        val seen = mapOf("useridto" to session.userId, "timecreatedto" to all.maxOf { it.time })
        if (all.all { it.read } || markRead("core_message_mark_all_notifications_as_read", seen)) take(tr("A lista üres."), app.aside.withoutAllTo(all.maxOf { it.id }))
    }

    fun readAll() = scope.launch {
        attempt(app, nav) { app.api.call("core_message_mark_all_notifications_as_read", mapOf("useridto" to session.userId)) }
        loaded.refresh()
    }
    val newest = loaded.data.orEmpty().maxOfOrNull { it.id } ?: 0
    LaunchedEffect(newest) { if (newest > 0) app.sawNotifications(newest) } // the phone need not tell of these any more
    val canReadAll = all.any { !it.read } && session.has("core_message_mark_all_notifications_as_read")

    Screen(tr("Értesítések"), actions = {
        if (!Bm.original) return@Screen
        if (canReadAll) TextButton({ readAll() }) { Text(tr("Mind olvasott"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
        if (all.isNotEmpty()) IconAction(Icons.Trash, tr("Összes törlése")) { clear() }
    }) {
        LoadedList(loaded) {
            if (all.isEmpty()) item { Empty(tr("Nincs értesítésed"), tr("Az új jegyek, bejegyzések és határidők itt jelennek meg.")) }
            // Not beside the title: in German there is no room for all three.
            item(key = "gap") {
                if (Bm.original || all.isEmpty()) Spacer(Modifier.height(12.dp))
                else FlowRow(Modifier.padding(horizontal = 12.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
                    if (canReadAll) SideButton(tr("Mind olvasott"), icon = Icons.Check) { readAll() }
                    SideButton(tr("Összes törlése"), icon = Icons.Trash) { clear() }
                }
            }
            cardItems(all.size, key = { all[it].id }) { i ->
                val n = all[i]
                val expanded = open == n.id
                Row(
                    Modifier.fillMaxWidth().clickable {
                        open = if (expanded) null else n.id
                        if (!n.read && !expanded && session.has("core_message_mark_notification_read")) scope.launch {
                            if (attempt(app, nav) { app.api.call("core_message_mark_notification_read", mapOf("notificationid" to n.id)) }) loaded.refresh()
                        }
                    },
                ) {
                    Column(Modifier.weight(1f).padding(start = Bm.inset, top = 12.dp, bottom = 12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (!n.read) Box(Modifier.padding(end = 10.dp).size(8.dp).background(Bm.colors.accent, CircleShape))
                            Text(n.subject, Modifier.weight(1f), style = if (n.read) Bm.type.bodyMedium else Bm.type.labelLarge, color = Bm.colors.text, maxLines = if (expanded) 6 else 2, overflow = TextOverflow.Ellipsis)
                        }
                        Text(Format.ago(n.time), Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
                        if (expanded) {
                            if (n.text.isNotEmpty()) Text(n.text, Modifier.padding(top = 8.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                            n.url?.let { url -> TextButton({ nav.link(url) }) { Text(tr("Megnyitás"), style = Bm.type.labelLarge, color = Bm.colors.accent) } }
                        }
                    }
                    Box(Modifier.padding(top = 7.dp, start = 4.dp, end = 4.dp)) { IconAction(Icons.Trash, tr("Törlés: {1}", n.subject), Bm.colors.muted) { delete(n) } }
                }
            }
            if (all.isNotEmpty()) item(key = "note") { Quiet(tr("Amit itt törölsz, ezen a telefonon nem látszik többé. A Moodle maga törli a régieket.")) }
        }
    }
}

@Composable
fun ProfileScreen() {
    val app = LocalApp.current
    val nav = LocalNav.current
    val session = app.session ?: return
    var confirmOut by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }

    Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        TabTitle(session.fullName.ifEmpty { tr("Profil") }) {
            Text(session.siteName, Modifier.padding(horizontal = 20.dp), style = Bm.type.bodyMedium, color = Bm.colors.text)
            Text(session.site.removePrefix("https://"), Modifier.padding(horizontal = 20.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
        }
        Spacer(Modifier.height(12.dp))
        if (session.has("gradereport_overview_get_course_grades")) CardRow(last = false) { ItemRow(tr("Jegyeim"), icon = Icons.Chart, onClick = { nav.go("grades") }) { Chevron() } }
        CardRow(first = !session.has("gradereport_overview_get_course_grades"), last = false) { ItemRow(tr("Letöltött fájlok"), icon = Icons.Download, onClick = { nav.go("downloads") }) { Chevron() } }
        CardRow(first = false) { ItemRow(tr("Moodle weboldal"), subtitle = tr("Üzenetek, tesztek és minden más"), icon = Icons.Globe, onClick = { nav.go(webRoute("${session.site}/my/", session.siteName)) }) { Chevron() } }
        Spacer(Modifier.height(16.dp))
        CardRow(last = false) { ItemRow(tr("Beállítások"), subtitle = tr("Téma, borítók, értesítések és ikon"), icon = Icons.Theme, onClick = { nav.go("settings") }) { Chevron() } }
        CardRow(first = false, last = false) { ItemRow(tr("Fejlesztői beállítások"), icon = Icons.Sliders, onClick = { nav.go("developer") }) { Chevron() } }
        CardRow(first = false, last = false) { ItemRow(tr("Hibabejelentés"), icon = Icons.Alert, onClick = { reporting = true }) }
        CardRow(first = false) { ItemRow(tr("Kijelentkezés"), icon = Icons.SignOut, onClick = { confirmOut = true }) }
        Text("BetterMoodle ${BuildConfig.VERSION_NAME}", Modifier.padding(20.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
    }

    if (reporting) ReportDialog { reporting = false }
    if (confirmOut) AlertDialog(
        onDismissRequest = { confirmOut = false },
        title = { Text(tr("Kijelentkezel?"), style = Bm.type.titleMedium) },
        text = { Text(tr("A mentett jelszavad és adataid törlődnek a telefonról. A letöltött fájljaid megmaradnak."), style = Bm.type.bodyMedium) },
        confirmButton = { TextButton({ confirmOut = false; app.signOut() }) { Text(tr("Kijelentkezés"), color = Bm.colors.danger) } },
        dismissButton = { TextButton({ confirmOut = false }) { Text(tr("Mégse")) } },
        containerColor = Bm.colors.elevated,
    )
}

/** Things to try out. For now the one choice is between the textbooks and the app's first look. */
@Composable
fun DeveloperScreen() = Screen(tr("Fejlesztői beállítások")) {
    val app = LocalApp.current
    Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        SectionTitle(tr("Kinézet"))
        Column(Modifier.selectableGroup()) {
            for (look in Look.entries) CardRow(first = look == Look.entries.first(), last = look == Look.entries.last()) {
                Row(
                    Modifier.fillMaxWidth().selectable(app.look == look, role = Role.RadioButton) { app.chooseLook(look) }.heightIn(min = 60.dp).padding(horizontal = Bm.inset, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(tr(look.label), style = Bm.type.titleSmall, color = Bm.colors.text)
                        Text(if (look == Look.Tankonyv) tr("Minden kurzus egy tankönyv, saját borítóval.") else tr("Az első kinézet: kéthetes naptársáv és színes csíkok."), style = Bm.type.bodySmall, color = Bm.colors.muted)
                    }
                    RadioButton(app.look == look, null, Modifier.padding(start = 12.dp))
                }
            }
        }
    }
}

@Composable
fun AllGradesScreen() = Screen(tr("Jegyeim")) {
    val nav = LocalNav.current
    val session = LocalApp.current.session ?: return@Screen
    val grades = rememberLoaded(remember(session.userId) { Queries.allGrades(session) }, Parse::courseGrades)
    val courses = rememberCourses(session)
    LoadedList(grades, courses) {
        val rows = courses.data.orEmpty().filter { it.id in grades.data.orEmpty() }
        if (rows.isEmpty() && courses.data != null) item { Empty(tr("Még nincs jegyed"), tr("Az értékelt kurzusok itt jelennek meg.")) }
        item(key = "gap") { Spacer(Modifier.height(12.dp)) }
        cardItems(rows.size, key = { rows[it].id }) { i ->
            val grade = grades.data?.get(rows[i].id).orEmpty()
            val none = grade.isEmpty() || grade == "-"
            CoverRow(rows[i].id, rows[i].name, LocalApp.current.names.course(rows[i].id, rows[i].name), "", { nav.go("course/${rows[i].id}?tab=1") }) {
                Text(if (none) tr("Még nincs jegy") else grade, style = if (none) Bm.type.bodySmall else if (Bm.original) Bm.type.titleMedium else Bm.type.titleLarge, color = if (none) Bm.colors.muted else Bm.colors.text)
                Chevron()
            }
        }
    }
}

@Composable
fun DownloadsScreen() = Screen(tr("Letöltött fájlok")) {
    val app = LocalApp.current
    val nav = LocalNav.current
    var remove by remember { mutableStateOf<Downloads.Item?>(null) }
    val items = app.downloads.items.values.sortedByDescending { it.id }
    LoadedList(remember { Loaded.of(Unit) }) {
        if (items.isEmpty()) item { Empty(tr("Még nem töltöttél le semmit"), tr("A letöltött fájlok internet nélkül is megnyílnak. A telefon Letöltések mappájában is ott vannak.")) }
        item(key = "gap") { Spacer(Modifier.height(12.dp)) }
        cardItems(items.size, key = { items[it].key }) { i ->
            val d = items[i]
            val state = when (d.state) {
                Downloads.State.Running -> if (d.waiting) tr("Wifire vár") else d.progress?.let { tr("Letöltés, {1}%", (it * 100).toInt()) } ?: tr("Letöltés|folyamatban")
                Downloads.State.Failed -> tr("Nem sikerült")
                Downloads.State.Done -> Format.size(d.size)
            }
            ItemRow(d.name, subtitle = state, icon = Icons.File, onClick = { if (d.state == Downloads.State.Done) nav.openDownload(d) }) {
                IconAction(Icons.Trash, tr("Törlés: {1}", d.name)) { remove = d }
            }
        }
    }
    remove?.let { d ->
        AlertDialog(
            onDismissRequest = { remove = null },
            title = { Text(tr("Törlöd a fájlt?"), style = Bm.type.titleMedium) },
            text = { Text(tr("{1} a telefonról törlődik. A Moodle-ről újra letöltheted.", d.name), style = Bm.type.bodyMedium) },
            confirmButton = { TextButton({ app.downloads.remove(d.key); remove = null }) { Text(tr("Törlés"), color = Bm.colors.danger) } },
            dismissButton = { TextButton({ remove = null }) { Text(tr("Mégse")) } },
            containerColor = Bm.colors.elevated,
        )
    }
}
