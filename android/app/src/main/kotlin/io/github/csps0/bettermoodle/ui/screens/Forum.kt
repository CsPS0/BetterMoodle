package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Discussion
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.Module
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Post
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.Chevron
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.ItemRow
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberLoaded
import kotlinx.coroutines.launch

@Composable
fun ForumScreen(m: Module) {
    val nav = LocalNav.current
    var pages by rememberSaveable { mutableIntStateOf(1) }
    val parts = List(pages) { page -> key(page) { rememberLoaded(remember(m.instance) { Queries.discussions(m.instance, page) }, Parse::discussions) } }
    Screen(m.name, actions = {
        m.url?.let { IconAction(Icons.Globe, tr("Megnyitás a weboldalon")) { nav.go(webRoute(it, m.name)) } }
    }) {
        LoadedList(*parts.toTypedArray()) {
            if (m.description.isNotEmpty()) item { RichText(m.description, m.name, Modifier.padding(start = 20.dp, end = 20.dp, top = 14.dp)) }
            // One that got a new post meanwhile has moved to another page.
            val all = parts.flatMap { it.data?.list.orEmpty() }.distinctBy { it.id }
            if (all.isEmpty()) item { Empty(tr("Még nincs téma"), tr("Az új bejegyzések itt jelennek meg.")) }
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(all.size, key = { all[it].id }) { DiscussionRow(all[it]) }
            val last = parts.last()
            if (last.data?.more != false) item(key = "older") {
                SideButton(tr("Régebbiek"), Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 12.dp), enabled = last.data != null || last.error != null) {
                    if (last.data != null) pages++ else last.refresh()
                }
            }
        }
    }
}

@Composable
private fun DiscussionRow(d: Discussion) {
    val nav = LocalNav.current
    val about = listOf(d.author, Format.ago(d.modified), if (d.replies > 0) tr("{1} válasz", d.replies) else "").filter { it.isNotEmpty() }.joinToString(", ")
    ItemRow(d.name, subtitle = about, icon = if (d.locked) Icons.Lock else Icons.Forum, tint = if (d.unread > 0) Bm.colors.accent else Bm.colors.secondary, onClick = { nav.go("discussion/${d.id}") }) {
        if (d.unread > 0) Text(tr("{1} új", d.unread), style = Bm.type.labelMedium, color = Bm.colors.accent)
        Chevron()
    }
}

@Composable
fun DiscussionScreen(id: Long) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val loaded = rememberLoaded(remember(id) { Queries.posts(id) }, Parse::posts)
    var replyTo by remember { mutableStateOf<Post?>(null) }
    var draft by rememberSaveable { mutableStateOf("") }
    var unsure by rememberSaveable(stateSaver = attempts) { mutableStateOf<Attempt?>(null) }
    var sending by remember { mutableStateOf(false) }
    var trouble by remember { mutableStateOf("") }
    val canPost = app.session?.has("mod_forum_add_discussion_post") == true

    Screen(loaded.data?.firstOrNull()?.second?.subject ?: tr("Téma|fórum")) {
        LoadedList(loaded) {
            val posts = loaded.data.orEmpty()
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(posts.size, key = { posts[it].second.id }) { i ->
                val (depth, post) = posts[i]
                Column(Modifier.fillMaxWidth().padding(start = Bm.inset + (14 * minOf(depth, 4)).dp, end = Bm.inset, top = 14.dp, bottom = 10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (depth > 0) Icon(Icons.Reply, null, Modifier.padding(end = 6.dp).size(14.dp), tint = Bm.colors.muted)
                        Text(post.author.ifEmpty { tr("Ismeretlen") }, Modifier.weight(1f), style = Bm.type.labelLarge, color = Bm.colors.text)
                        if (post.time > 0) Text(Format.ago(post.time), style = Bm.type.bodySmall, color = Bm.colors.muted)
                    }
                    if (post.private) Text(tr("Privát válasz: a többiek nem látják."), Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
                    RichText(post.message, post.subject, Modifier.padding(top = 6.dp))
                }
                post.attachments.forEach { FileRow(it) }
                if (post.canReply && canPost) TextButton({ replyTo = post; trouble = "" }, Modifier.padding(start = (2 + 14 * minOf(depth, 4)).dp)) { Text(tr("Válasz"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
            }
        }
    }

    replyTo?.let { post ->
        AlertDialog(
            onDismissRequest = { if (!sending) replyTo = null },
            title = { Text(tr("Válasz: {1}", post.author), style = Bm.type.titleMedium) },
            text = {
                Column(Modifier.width(dialogWidth)) {
                    Text(
                        trouble.ifEmpty { tr("A válaszodat a fórum minden tagja láthatja.") }, Modifier.padding(bottom = 10.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Bm.type.bodySmall, color = if (trouble.isEmpty()) Bm.colors.secondary else Bm.colors.warning,
                    )
                    Field(draft, { draft = it; trouble = "" }, tr("Üzenet"), singleLine = false, minLines = 4)
                }
            },
            confirmButton = {
                TextButton({
                    val me = app.session?.userId ?: return@TextButton
                    sending = true
                    trouble = ""
                    scope.launch {
                        var posted = false
                        val fine = attempt(app, nav, { trouble = it }) { posted = send(app, me, id, post, draft, unsure) { unsure = it } }
                        sending = false
                        if (!fine) return@launch
                        unsure = null
                        app.repo.expire("mod_forum_get_forum_discussions")
                        loaded.refresh()
                        if (posted) {
                            draft = ""
                            replyTo = null
                        } else trouble = tr("A válaszod már az előző küldéskor megérkezett. Ha az átírt szöveget is elküldöd, mindkettő látszani fog a fórumban.")
                    }
                }, enabled = draft.isNotBlank() && !sending) { Text(if (sending) tr("Küldés|folyamatban") else tr("Válasz küldése")) }
            },
            dismissButton = { TextButton({ replyTo = null }, enabled = !sending) { Text(tr("Mégse")) } },
            containerColor = Bm.colors.elevated,
        )
    }
}

/** An answer to a [post] that left without a word about it coming back, so it may be there. [before]: the number of the user's last answer to it until then. */
private class Attempt(val post: Long, val text: String, val before: Long)

private val attempts = listSaver<Attempt?, Any>({ a -> if (a == null) emptyList() else listOf(a.post, a.text, a.before) }) { a -> if (a.isEmpty()) null else Attempt(a[0] as Long, a[1] as String, a[2] as Long) }

/**
 * Sends the user's answer to a [post]. When the connection breaks off, nobody can tell whether it got there. So it is looked for: right away
 * and, if that does not work either, before anything is sent there again. [keep] keeps the attempt in mind until then, as the [last] one. The
 * answer is known by being new, because Moodle can put something of its own into its text. False: it is there, and [text] is another one.
 */
private suspend fun send(app: AppState, me: Long, discussion: Long, post: Post, text: String, last: Attempt?, keep: (Attempt?) -> Unit): Boolean {
    suspend fun newest() = Post.lastAnswer(Parse.posts(app.repo.fetch(Queries.posts(discussion)).data).map { it.second }, post.id, me)
    // Without a connection this is where it ends, and nothing has been sent.
    val before = newest()
    if (last?.post == post.id && before > last.before) return text.trim() == last.text.trim()
    keep(Attempt(post.id, text, before))
    try {
        app.api.call("mod_forum_add_discussion_post", mapOf("postid" to post.id, "subject" to post.replySubject.ifEmpty { "Re: ${post.subject}" }, "message" to Html.fromPlain(text)))
    } catch (e: MoodleException) {
        // Only Moodle's own "no" is clear. After anything else it can still have been posted.
        if (e.refused || e.auth || e.onSite) {
            keep(null)
            throw e
        }
        val there = try { newest() > before } catch (_: MoodleException) { null }
        if (there == null) throw MoodleException("lost", tr("Küldés közben megszakadt a kapcsolat, ezért nem biztos, hogy a válaszod megérkezett. Próbáld újra: előbb megnézzük, hogy ott van-e."), network = true)
        if (!there) throw e
    }
    return true
}
