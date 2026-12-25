package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Module
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.HtmlView
import io.github.csps0.bettermoodle.ui.Loaded
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalCourse
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.WebScreen
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberLoaded
import org.json.JSONObject

/** Opens one activity. A link or notification may only know the activity, so its course is looked up. */
@Composable
fun ActivityScreen(courseId: Long, cmid: Long) {
    if (courseId > 0) return InCourse(courseId, cmid)
    val found = rememberLoaded(remember(cmid) { Queries.module(cmid) }) { ((it as? JSONObject)?.optJSONObject("cm")?.optLong("course") ?: 0) }
    val id = found.data
    if (id != null && id > 0) InCourse(id, cmid) else Screen("") { LoadedList(found) { item { Missing() } } }
}

@Composable
private fun InCourse(courseId: Long, cmid: Long) = CompositionLocalProvider(LocalCourse provides courseId) { ActivityIn(courseId, cmid) }

@Composable
private fun Missing() = Empty(tr("Ez az anyag nem érhető el"), tr("Lehet, hogy a tanár elrejtette vagy törölte."))

@Composable
private fun ActivityIn(courseId: Long, cmid: Long) {
    val app = LocalApp.current
    val session = app.session ?: return
    val contents = rememberLoaded(remember(courseId) { Queries.contents(courseId) }, Parse::sections)
    val module = contents.data?.firstNotNullOfOrNull { s -> s.modules.firstOrNull { it.id == cmid } }
    if (module == null || module.locked) {
        Screen(module?.name.orEmpty()) { LoadedList(contents) { item { Missing() } } }
        return
    }
    LaunchedEffect(module.id) { recordView(app, module) }
    val video = module.files.singleOrNull()?.takeIf { module.type == "resource" && it.isPlayable && session.canDownload }
    when {
        module.type == "assign" -> AssignScreen(courseId, module)
        module.type == "supervideo" && session.has("mod_supervideo_get_playback_data") -> SuperVideoScreen(module)
        video != null -> FileVideoScreen(module, video)
        module.type == "resource" || module.type == "folder" -> FilesScreen(module)
        module.type == "page" && module.files.any { it.name == "index.html" } -> PageScreen(module)
        module.type == "forum" && session.has("mod_forum_get_forum_discussions") -> ForumScreen(module)
        module.url != null -> WebScreen(module.url, module.name)
        else -> Screen(module.name) { LoadedList(contents) { item { RichText(module.description, module.name, Modifier.padding(20.dp)) } } }
    }
}

/** Tells Moodle the activity was opened, which is what completes "view" activities. */
private suspend fun recordView(app: AppState, m: Module) {
    val (function, parameter) = when (m.type) {
        "assign" -> "mod_assign_view_assign" to "assignid"
        "resource" -> "mod_resource_view_resource" to "resourceid"
        "folder" -> "mod_folder_view_folder" to "folderid"
        "page" -> "mod_page_view_page" to "pageid"
        "forum" -> "mod_forum_view_forum" to "forumid"
        "supervideo" -> "mod_supervideo_view_supervideo" to "supervideoid"
        else -> return
    }
    if (app.session?.has(function) != true) return
    try {
        app.api.call(function, mapOf(parameter to m.instance))
        app.repo.expire("core_course_get_contents")
    } catch (e: MoodleException) {
        // Only bookkeeping: the screen itself reports real problems.
    }
}

@Composable
private fun FilesScreen(m: Module) = Screen(m.name) {
    val app = LocalApp.current
    LoadedList(remember(m.id) { Loaded.of(m) }) {
        if (m.description.isNotEmpty()) item { RichText(m.description, m.name, Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) }
        if (m.files.isEmpty()) item { Empty(tr("Nincs benne fájl"), tr("A tanár még nem töltött fel semmit.")) }
        for ((folder, files) in m.files.groupBy { it.folder }.toSortedMap()) {
            item(key = "d$folder") { if (folder != "/") SectionTitle(folder.trim('/')) else Spacer(Modifier.height(12.dp)) }
            cardItems(files.size, key = { app.downloadKey(files[it]) }) { FileRow(files[it]) }
        }
    }
}

@Composable
private fun PageScreen(m: Module) = Screen(m.name) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val index = m.files.first { it.name == "index.html" }
    var html by remember(index) { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(index, attempt) {
        error = null
        try {
            // The exported page names its pictures by file name only; point them at their addresses.
            html = m.files.filter { it !== index }.fold(app.api.fetchText(index.url)) { text, f ->
                val encoded = java.net.URLEncoder.encode(f.name, "UTF-8").replace("+", "%20")
                val path = f.folder.trimStart('/')
                text.replace("\"$path$encoded\"", "\"${f.url}\"").replace("\"$path${f.name}\"", "\"${f.url}\"")
            }
        } catch (e: MoodleException) {
            if (e.auth) app.signOut(e.message) else error = e.message
        }
    }
    val text = html
    val problem = error
    when {
        text != null -> HtmlView(text)
        problem != null -> Column {
            Empty(tr("Ezt nem sikerült betölteni"), problem, tr("Újra")) { attempt++ }
            m.url?.let { Empty("", "", tr("Megnyitás a weboldalon")) { nav.go(webRoute(it, m.name)) } }
        }
    }
}

fun webRoute(url: String, title: String) = "web?url=${android.net.Uri.encode(url)}&title=${android.net.Uri.encode(title)}"
