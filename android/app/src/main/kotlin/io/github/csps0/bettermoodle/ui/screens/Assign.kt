package io.github.csps0.bettermoodle.ui.screens

import android.content.ActivityNotFoundException
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Assignment
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.Module
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Upload
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.core.WorkFile
import io.github.csps0.bettermoodle.core.objects
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Edit
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.CourseCover
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalCourse
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.Notice
import io.github.csps0.bettermoodle.ui.OnShell
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SectionTitle
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.rememberLoaded
import io.github.csps0.bettermoodle.ui.rememberSubmission
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

@Composable
fun AssignScreen(courseId: Long, m: Module) {
    val nav = LocalNav.current
    val assignments = rememberLoaded(remember(courseId) { Queries.assignments(courseId) }, Parse::assignments)
    val a = assignments.data?.firstOrNull { it.cmid == m.id }
    val app = LocalApp.current
    val status = rememberSubmission(app.session ?: return, a)
    val s = status.data
    // Whoever only grades has nothing to hand in.
    val edit = if (a != null && s?.own == true) remember(a.id) { app.edits.getOrPut(a.id) { Edit(s) } } else null
    if (edit != null && s != null) LaunchedEffect(edit, s) { edit.rebase(s) }

    Screen(a?.let { app.names.course(it.courseId, it.courseName) }?.ifEmpty { null } ?: tr("Feladat"), cover = a == null, actions = {
        m.url?.let { IconAction(Icons.Globe, tr("Megnyitás a weboldalon")) { nav.go(webRoute(it, m.name)) } }
    }) {
        LoadedList(assignments, status) {
            if (a == null) {
                item { Empty(tr("Ez a feladat nem érhető el"), tr("Lehet, hogy a tanár elrejtette vagy törölte.")) }
                return@LoadedList
            }
            item(key = "status") { Status(m, a, s, status.error) }
            if (s != null && (s.grade.isNotEmpty() || s.feedback.isNotEmpty() || s.feedbackFiles.isNotEmpty())) {
                item(key = "grade") {
                    SectionTitle(tr("Értékelés"))
                    if (s.grade.isNotEmpty() || s.feedback.isNotEmpty()) CardRow(last = s.feedbackFiles.isEmpty()) {
                        Column(Modifier.padding(horizontal = Bm.inset, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (s.grade.isNotEmpty()) Text(s.grade, style = Bm.type.displayMedium, color = Bm.colors.text)
                            if (s.feedback.isNotEmpty()) Text(s.feedback, style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                        }
                    }
                }
                items(s.feedbackFiles.size) { CardRow(first = it == 0 && s.grade.isEmpty() && s.feedback.isEmpty(), last = it == s.feedbackFiles.lastIndex) { FileRow(s.feedbackFiles[it]) } }
            }
            val intro = Html.toText(a.intro).isNotEmpty() || Html.hasMedia(a.intro)
            if (intro || a.introFiles.isNotEmpty()) item(key = "intro") {
                SectionTitle(tr("Leírás"))
                if (intro) CardRow(last = a.introFiles.isEmpty()) { RichText(a.intro, a.name, Modifier.padding(horizontal = Bm.inset, vertical = if (Bm.original) 0.dp else 14.dp)) }
            }
            items(a.introFiles.size) { CardRow(first = it == 0 && !intro, last = it == a.introFiles.lastIndex) { FileRow(a.introFiles[it]) } }
            if (edit != null) item(key = "work") {
                SectionTitle(tr("Beadásom"))
                CardRow { Answer(a, edit, m, onChanged = status::refresh) }
            }
        }
        // Outside the list: it must also show when the editor has scrolled away.
        if (a != null && edit != null) Confirm(a, edit, onChanged = status::refresh)
    }
}

@Composable
private fun Status(m: Module, a: Assignment, s: Submission?, error: MoodleException?) {
    val nav = LocalNav.current
    val name = m.name
    val now = Format.now()
    val grading = s?.grading
    val due = Tasks.due(a, s)
    val work = Tasks.work(a, s)
    val (headline, tone) = when {
        s == null -> (if (error != null) tr("Az állapot nem elérhető") else tr("Állapot betöltése")) to Bm.colors.secondary
        grading != null -> if (grading.waiting > 0) tr("{1} javításra vár", grading.waiting) to Bm.colors.warning else Tasks.handedIn(a, grading) to Bm.colors.text
        work == Work.None -> tr("Itt nincs mit beadnod") to Bm.colors.text
        work == Work.Graded -> tr("Értékelve") to Bm.colors.success
        work == Work.HandedIn -> tr("Beadva") to Bm.colors.success
        work == Work.Offline -> tr("Nem itt kell beadni") to Bm.colors.text
        work == Work.Draft -> tr("Piszkozat, még nincs beadva") to Bm.colors.warning
        work == Work.Reopened && due == 0L -> tr("Újranyitva") to Bm.colors.warning
        due in 1 until now -> Format.dueSide(due, now).main to Bm.colors.danger
        due > 0 -> tr("Még {1}", Format.span(due - now)) to if (due - now < 86400) Bm.colors.warning else Bm.colors.text
        work == Work.Unknown -> tr("Az állapot nem elérhető") to Bm.colors.secondary
        else -> tr("Nincs beadva") to Bm.colors.text
    }
    // Goes on where the title bar ends.
    if (Bm.original) Text(name, Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp).semantics { heading() }, style = Bm.type.titleLarge, color = Bm.colors.text)
    else OnShell {
        Row(Modifier.fillMaxWidth().background(Bm.colors.canvas).padding(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            CourseCover(LocalCourse.current, Modifier.size(76.dp, 100.dp), a.courseName)
            Text(name, Modifier.weight(1f).padding(start = 16.dp).semantics { heading() }, style = Bm.type.headlineSmall, color = Bm.colors.text)
        }
    }
    if (!Bm.original) Spacer(Modifier.height(12.dp))
    CardRow { Column(Modifier.padding(horizontal = Bm.inset, vertical = if (Bm.original) 12.dp else 14.dp)) {
        Text(headline, style = Bm.type.headlineSmall, color = tone)
        val facts = listOfNotNull(
            if (work == Work.Todo && due > 0) tr("Még nincs beadva") else null,
            if (grading != null && grading.waiting > 0) Tasks.handedIn(a, grading) else null,
            if (due > 0) tr("Határidő: {1}", Format.dateTime(due)) + (if (due > a.due) tr(" (hosszabbítva)") else "") else tr("Nincs határidő"),
            if (a.opens > now) tr("Beadható ettől: {1}", Format.dateTime(a.opens)) else null,
            if (a.cutoff > 0) tr("Eddig fogadják el: {1}", Format.dateTime(maxOf(a.cutoff, s?.extensionDue ?: 0))) else null,
        )
        facts.forEach { Text(it, Modifier.padding(top = 4.dp), style = Bm.type.bodyMedium, color = Bm.colors.secondary) }
        // Moodle has a page of them, where each work opens and gets its grade.
        if (grading != null) m.url?.let { SideButton(tr("Leadott munkák"), Modifier.padding(top = 14.dp), Icons.Globe) { nav.go(webRoute("$it&action=grading", name)) } }
    } }
}

/**
 * Editing a submission takes two steps, as in the web app. Uploading only fills a draft area on the
 * server; the submission changes when the user confirms. Moodle then replaces its files with the
 * draft's, so files that stay are uploaded again with the new ones. Final "submit for grading" on
 * assignments that use drafts is left to the website.
 */
@Composable
private fun Answer(a: Assignment, edit: Edit, m: Module, onChanged: () -> Unit) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val context = LocalContext.current
    val session = app.session ?: return
    val s = edit.base
    val files = edit.files
    val busy = edit.busy

    val websiteOnly = when {
        a.onSiteOnly -> tr("Ezt a feladatot csak a weboldalon tudod beadni.")
        !a.fileEnabled && !a.textEnabled -> tr("Ezt a feladatot nem az alkalmazásban kell beadni.")
        !session.has("mod_assign_save_submission") || a.fileEnabled && !session.canUpload -> tr("Ez a Moodle-oldal nem engedi a beadást az alkalmazásokból.")
        // Sending the text again could drop its pictures and formatting.
        a.textEnabled && (Html.toText(s.text).isNotEmpty() || Html.hasMedia(s.text)) -> tr("Ehhez a beadáshoz szöveg is tartozik. Hogy ne vesszen el, a weboldalon szerkeszd.")
        // The app hands in a flat list of files.
        s.files.any { it.folder != "/" } -> tr("A beadásodban mappák is vannak. Hogy megmaradjanak, a weboldalon szerkeszd.")
        else -> null
    }
    if (s.text.isNotEmpty()) RichText(s.text, a.name, Modifier.padding(horizontal = Bm.inset, vertical = 10.dp))
    if (websiteOnly != null || !s.canEdit) {
        s.files.forEach { FileRow(it) }
        if (s.files.isEmpty() && s.text.isEmpty()) Quiet(tr("Még nem adtál be semmit."))
        if (!s.canEdit) Quiet(if (s.locked) tr("A tanár lezárta a beadást.") else tr("A beadás most nem szerkeszthető."))
        else {
            Notice(websiteOnly.orEmpty())
            m.url?.let { SideButton(tr("Megnyitás a weboldalon"), Modifier.padding(start = Bm.inset, end = Bm.inset, bottom = 14.dp), Icons.Globe) { nav.go(webRoute(it, m.name)) } }
        }
        return
    }

    val addFiles: (List<Uri>) -> Unit = { uris ->
        edit.scope.launch {
            try {
                val added = withContext(Dispatchers.IO) { uris.map { copyIn(app, it) } }
                edit.change(edit.files + added)
            } catch (e: IOException) {
                nav.message(tr("Ezt a fájlt nem sikerült megnyitni."))
            } catch (e: SecurityException) {
                nav.message(tr("Ehhez a fájlhoz nincs hozzáférés."))
            }
        }
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents(), addFiles)
    var photo by rememberSaveable { mutableStateOf<String?>(null) }
    val shoot = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val path = photo
        if (ok && path != null) File(path).let { edit.change(edit.files + WorkFile.Added(it.name, it)) }
        photo = null
    }

    if (edit.moved) Notice(tr("A beadásod közben megváltozott a Moodle-ben. Nézd át, mielőtt beadod."))
    if (a.fileEnabled) {
        if (files.isEmpty()) Text(tr("Még nincs fájl."), Modifier.padding(horizontal = Bm.inset, vertical = 10.dp), style = Bm.type.bodyMedium, color = Bm.colors.muted)
        files.forEach { f ->
            WorkRow(f, handedIn = Tasks.work(a, s).let { it == Work.HandedIn || it == Work.Graded }, enabled = !busy) {
                edit.change(if (f is WorkFile.Existing) files.map { if (it === f) f.copy(keep = !f.keep) else it } else files - f)
            }
        }
        val limits = Upload.limits(a)
        if (limits.isNotEmpty()) Text(limits, Modifier.padding(horizontal = Bm.inset, vertical = 4.dp), style = Bm.type.bodySmall, color = Bm.colors.muted)
        Row(Modifier.padding(horizontal = Bm.inset, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SideButton(tr("Fájl"), Modifier.weight(1f), Icons.File, enabled = !busy) {
                try {
                    pick.launch("*/*")
                } catch (e: ActivityNotFoundException) {
                    nav.message(tr("Nincs fájlválasztó alkalmazás."))
                }
            }
            SideButton(tr("Fénykép"), Modifier.weight(1f), Icons.Camera, enabled = !busy) {
                val stamp = java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss"))
                val file = File(newUploadDir(app), "foto_$stamp.jpg")
                photo = file.path
                try {
                    shoot.launch(FileProvider.getUriForFile(context, "${context.packageName}.files", file))
                } catch (e: ActivityNotFoundException) {
                    nav.message(tr("Nincs kamera alkalmazás."))
                }
            }
        }
    }
    if (a.textEnabled) Column(Modifier.padding(horizontal = Bm.inset, vertical = 10.dp)) {
        Field(edit.text, { edit.change(text = it) }, tr("Szöveges megoldás"), singleLine = false, minLines = 4)
    }

    if (!edit.changed) return
    val finalSubmit = !a.draftsEnabled
    Column(Modifier.padding(horizontal = Bm.inset, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        edit.progress?.let {
            Text(tr("Feltöltés, {1}%", (it * 100).toInt()), style = Bm.type.bodySmall, color = Bm.colors.secondary)
            LinearProgressIndicator({ it }, Modifier.fillMaxWidth())
        }
        MainButton(if (finalSubmit) tr("Beadás") else tr("Mentés piszkozatként"), Modifier.fillMaxWidth(), Icons.Upload, busy = busy) {
            val problem = Upload.problem(a, files, edit.text)
            if (problem != null) return@MainButton nav.message(problem)
            edit.moved = false
            edit.progress = 0f
            edit.scope.launch {
                attempt(app, nav) {
                    checkUnchanged(app, a, edit, onChanged)
                    edit.draft = if (!a.fileEnabled) 0L else upload(app, session, edit) { p -> edit.progress = p }
                }
                edit.progress = null
            }
        }
    }
}

/** Asks before the submission changes, and saves it. */
@Composable
private fun Confirm(a: Assignment, edit: Edit, onChanged: () -> Unit) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val saving = edit.saving
    val finalSubmit = !a.draftsEnabled
    edit.draft?.let { itemId ->
        val names = Upload.kept(edit.files).map { it.name }
        AlertDialog(
            onDismissRequest = { if (!saving) edit.draft = null },
            title = { Text(if (finalSubmit) tr("Beadod a megoldást?") else tr("Mented a piszkozatot?"), style = Bm.type.titleMedium) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (names.isNotEmpty()) {
                        Text(tr("A beadásodban ezek a fájlok lesznek:"), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                        names.forEach { Text(it, style = Bm.type.bodyMedium, color = Bm.colors.text, maxLines = 1, overflow = TextOverflow.MiddleEllipsis) }
                    }
                    if (names.isEmpty() && edit.base.files.isNotEmpty()) Text(tr("A korábban beadott fájljaid törlődnek."), style = Bm.type.bodyMedium, color = Bm.colors.warning)
                    if (edit.text.isNotBlank()) Text(tr("A szöveges megoldásod is elküldjük."), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                    Text(
                        if (finalSubmit) tr("A mentés egyben be is adja a munkát értékelésre.") else tr("Értékelésre a weboldalon tudod véglegesen beadni."),
                        style = Bm.type.bodyMedium, color = if (finalSubmit) Bm.colors.warning else Bm.colors.secondary,
                    )
                    // The last one, because it can be long.
                    if (finalSubmit && a.statement.isNotEmpty()) {
                        Text(tr("A beadással ezt a nyilatkozatot is elfogadod:"), style = Bm.type.bodyMedium, color = Bm.colors.secondary)
                        Text(a.statement, style = Bm.type.bodyMedium, color = Bm.colors.text)
                    }
                }
            },
            confirmButton = {
                TextButton({
                    edit.saving = true
                    edit.scope.launch {
                        val saved = attempt(app, nav) {
                            checkUnchanged(app, a, edit, onChanged)
                            // Once sent, nothing must leave the outcome unknown.
                            withContext(NonCancellable) { save(app.api, a, itemId, edit.text) }
                        }
                        edit.saving = false
                        edit.draft = null
                        if (saved) {
                            edit.finish()
                            app.repo.expire("core_calendar_get_action_events_by_timesort", Queries.EVENT, "core_calendar_get_calendar_monthly_view", "core_course_get_contents")
                            nav.message(if (finalSubmit) tr("Beadva.") else tr("A piszkozat mentve."))
                            onChanged()
                        }
                    }
                }, enabled = !saving) { Text(if (saving) tr("Mentés") else if (finalSubmit) tr("Beadás") else tr("Mentés")) }
            },
            dismissButton = { TextButton({ edit.draft = null }, enabled = !saving) { Text(tr("Mégse")) } },
            containerColor = Bm.colors.elevated,
        )
    }
}

@Composable
private fun WorkRow(f: WorkFile, handedIn: Boolean, enabled: Boolean, onToggle: () -> Unit) {
    val removed = f is WorkFile.Existing && !f.keep
    Row(
        Modifier.fillMaxWidth().padding(start = Bm.inset, end = Bm.inset, top = 8.dp).background(if (Bm.original) Bm.colors.surface else Bm.colors.elevated, Bm.shape).padding(start = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(if (f is WorkFile.Added) Icons.Upload else Icons.File, null, Modifier.size(20.dp), tint = Bm.colors.muted)
        Column(Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 10.dp)) {
            Text(
                f.name, style = Bm.type.bodyMedium, maxLines = 1, overflow = TextOverflow.MiddleEllipsis,
                color = if (removed) Bm.colors.muted else Bm.colors.text, textDecoration = if (removed) TextDecoration.LineThrough else null,
            )
            val state = if (f is WorkFile.Added) tr("Új") else if (removed) tr("Törlődik mentéskor") else if (handedIn) tr("Beadva") else tr("Piszkozat, még nincs beadva")
            Text(listOf(state, Format.size(f.size)).filter { it.isNotEmpty() }.joinToString(", "), style = Bm.type.bodySmall, color = if (f is WorkFile.Added) Bm.colors.accent else Bm.colors.muted)
        }
        IconAction(if (removed) Icons.Undo else Icons.Close, if (removed) tr("Visszaállítás: {1}", f.name) else tr("Eltávolítás: {1}", f.name), enabled = enabled, onClick = onToggle)
    }
}

/** Refuses to go on when the submission is no longer the one the user has been editing. */
private suspend fun checkUnchanged(app: AppState, a: Assignment, edit: Edit, onChanged: () -> Unit) {
    val now = Parse.submission(app.repo.fetch(Queries.submission(a.id)).data, a.team)
    if (!edit.rebase(now)) return
    onChanged()
    throw MoodleException("changed", tr("A beadásod közben megváltozott a Moodle-ben, ezért még nem mentettünk semmit."))
}

private suspend fun upload(app: AppState, session: Session, edit: Edit, onProgress: (Float) -> Unit): Long {
    val kept = Upload.kept(edit.files)
    if (kept.isEmpty()) return when {
        edit.base.files.isEmpty() -> 0L // no draft area: Moodle leaves the files alone
        session.has(MoodleApi.UNUSED_DRAFT) -> app.api.emptyDraft()
        else -> throw MoodleException("nodraft", tr("Az összes fájlt csak a weboldalon tudod eltávolítani."))
    }
    val dir = newUploadDir(app)
    try {
        return app.api.uploadDraft(kept.mapIndexed { i, f ->
            f.name to when (f) {
                is WorkFile.Added -> f.file
                is WorkFile.Existing -> File(dir, "kept$i").also { app.api.fetchTo(f.file.url, it) }
            }
        }, onProgress)
    } finally {
        dir.deleteRecursively()
    }
}

private suspend fun save(api: MoodleApi, a: Assignment, itemId: Long, text: String) {
    val data = buildMap<String, Any> {
        if (a.fileEnabled) put("files_filemanager", itemId)
        if (a.textEnabled) put("onlinetext_editor", mapOf("text" to if (text.isBlank()) "" else Html.fromPlain(text), "format" to 1, "itemid" to 0))
    }
    val answer = api.call("mod_assign_save_submission", mapOf("assignmentid" to a.id, "plugindata" to data))
    // Refusals come back as warnings in a normal answer.
    val warnings = (answer as? JSONArray ?: (answer as? JSONObject)?.optJSONArray("warnings")).objects()
    if (warnings.isNotEmpty()) throw MoodleException("notsaved", warnings.joinToString(" ") { Html.toText(it.optString("item") + " " + it.optString("message")) })
}

private fun newUploadDir(app: AppState) = File(app.uploadDir, UUID.randomUUID().toString()).apply { mkdirs() }

/** Copies a picked file in: its permission may end, and Moodle needs to know the size up front. */
private fun copyIn(app: AppState, uri: Uri): WorkFile.Added {
    val context = app.context
    val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) it.getString(0) else null
    } ?: uri.lastPathSegment ?: "fajl"
    val target = File(newUploadDir(app), Downloads.cleanName(name))
    val input = context.contentResolver.openInputStream(uri) ?: throw IOException("no stream")
    input.use { from -> target.outputStream().use { from.copyTo(it) } }
    return WorkFile.Added(target.name, target)
}
