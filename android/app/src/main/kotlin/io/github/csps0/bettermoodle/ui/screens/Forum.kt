package io.github.csps0.bettermoodle.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.core.Discussion
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.Module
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
import io.github.csps0.bettermoodle.ui.Text
import io.github.csps0.bettermoodle.ui.attempt
import io.github.csps0.bettermoodle.ui.cardItems
import io.github.csps0.bettermoodle.ui.rememberLoaded
import kotlinx.coroutines.launch

@Composable
fun ForumScreen(m: Module) {
    val nav = LocalNav.current
    val loaded = rememberLoaded(remember(m.instance) { Queries.discussions(m.instance) }, Parse::discussions)
    Screen(m.name, actions = {
        m.url?.let { IconAction(Icons.Globe, tr("Megnyitás a weboldalon")) { nav.go(webRoute(it, m.name)) } }
    }) {
        LoadedList(loaded) {
            if (m.description.isNotEmpty()) item { RichText(m.description, m.name, Modifier.padding(start = 20.dp, end = 20.dp, top = 14.dp)) }
            val all = loaded.data.orEmpty()
            if (all.isEmpty()) item { Empty(tr("Még nincs téma"), tr("Az új bejegyzések itt jelennek meg.")) }
            item(key = "gap") { Spacer(Modifier.height(12.dp)) }
            cardItems(all.size, key = { all[it].id }) { DiscussionRow(all[it]) }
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
    var sending by remember { mutableStateOf(false) }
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
                        Text(Format.ago(post.time), style = Bm.type.bodySmall, color = Bm.colors.muted)
                    }
                    RichText(post.message, post.subject, Modifier.padding(top = 6.dp))
                }
                post.attachments.forEach { FileRow(it) }
                if (post.canReply && canPost) TextButton({ replyTo = post }, Modifier.padding(start = (2 + 14 * minOf(depth, 4)).dp)) { Text(tr("Válasz"), style = Bm.type.labelLarge, color = Bm.colors.accent) }
            }
        }
    }

    replyTo?.let { post ->
        AlertDialog(
            onDismissRequest = { if (!sending) replyTo = null },
            title = { Text(tr("Válasz: {1}", post.author), style = Bm.type.titleMedium) },
            text = {
                Column {
                    Text(tr("A válaszodat a fórum minden tagja láthatja."), Modifier.padding(bottom = 10.dp), style = Bm.type.bodySmall, color = Bm.colors.secondary)
                    Field(draft, { draft = it }, tr("Üzenet"), singleLine = false, minLines = 4)
                }
            },
            confirmButton = {
                TextButton({
                    sending = true
                    scope.launch {
                        val sent = attempt(app, nav) {
                            app.api.call("mod_forum_add_discussion_post", mapOf("postid" to post.id, "subject" to post.replySubject.ifEmpty { "Re: ${post.subject}" }, "message" to Html.fromPlain(draft)))
                        }
                        sending = false
                        if (sent) {
                            draft = ""
                            replyTo = null
                            app.repo.expire("mod_forum_get_forum_discussions")
                            loaded.refresh()
                        }
                    }
                }, enabled = draft.isNotBlank() && !sending) { Text(if (sending) tr("Küldés|folyamatban") else tr("Válasz küldése")) }
            },
            dismissButton = { TextButton({ replyTo = null }, enabled = !sending) { Text(tr("Mégse")) } },
            containerColor = Bm.colors.elevated,
        )
    }
}
