package io.github.csps0.bettermoodle.ui.screens

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.edit
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import io.github.csps0.bettermoodle.core.Module
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Playback
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.Bm
import io.github.csps0.bettermoodle.ui.CardRow
import io.github.csps0.bettermoodle.ui.EmbedView
import io.github.csps0.bettermoodle.ui.Empty
import io.github.csps0.bettermoodle.ui.FileRow
import io.github.csps0.bettermoodle.ui.IconAction
import io.github.csps0.bettermoodle.ui.Icons
import io.github.csps0.bettermoodle.ui.LoadedList
import io.github.csps0.bettermoodle.ui.LocalApp
import io.github.csps0.bettermoodle.ui.LocalNav
import io.github.csps0.bettermoodle.ui.MainButton
import io.github.csps0.bettermoodle.ui.RichText
import io.github.csps0.bettermoodle.ui.Screen
import io.github.csps0.bettermoodle.ui.SideButton
import io.github.csps0.bettermoodle.ui.TitleBar
import io.github.csps0.bettermoodle.ui.rememberLoaded

private val embedHosts = mapOf(
    "drive" to listOf("https://drive.google.com/"),
    "youtube" to listOf("https://www.youtube.com/", "https://www.youtube-nocookie.com/"),
    "vimeo" to listOf("https://player.vimeo.com/"),
)

@Composable
fun SuperVideoScreen(m: Module) {
    val loaded = rememberLoaded(remember(m.id) { Queries.playback(m.id) }, Parse::playback)
    val p = loaded.data
    if (p == null) Screen(m.name) { LoadedList(loaded) {} } else VideoPage(m, p)
}

@Composable
fun FileVideoScreen(m: Module, file: RemoteFile) = VideoPage(m, Playback("file", file.url, "", file, file.isAudio))

@Composable
private fun VideoPage(m: Module, p: Playback) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val full = app.fullscreen
    val embed = p.url.takeIf { url -> embedHosts[p.type].orEmpty().any(url::startsWith) }
    val direct = when {
        p.file != null -> app.api.fileUrl(p.file.url)
        p.type == "link" && p.url.startsWith("https://") -> p.url
        else -> null
    }

    DisposableEffect(Unit) { onDispose { app.fullscreen = false } }
    BackHandler(full) { app.fullscreen = false }

    // One tree for both layouts: rebuilding the player on "full screen" would restart the video.
    Column(Modifier.fillMaxSize().background(if (full) Color.Black else Bm.colors.canvas)) {
        if (!full) TitleBar(m.name)
        val shape = when {
            full -> Modifier.fillMaxSize()
            p.audio -> Modifier.fillMaxWidth().aspectRatio(3f)
            p.type == "drive" -> Modifier.fillMaxWidth().aspectRatio(1f) // Google's control bars need the height
            else -> Modifier.fillMaxWidth().aspectRatio(16f / 9f)
        }
        Box(shape.background(if (embed != null || direct != null) Color.Black else Color.Transparent)) {
            when {
                embed != null -> EmbedView(embed, Modifier.fillMaxSize())
                direct != null -> Player(direct, p, Modifier.fillMaxSize())
                else -> Empty(tr("Ez a videó csak a weboldalon játszható le"), "", tr("Megnyitás")) { m.url?.let { nav.go(webRoute(it, m.name)) } }
            }
            if (full && embed != null) Box(Modifier.align(Alignment.TopStart).padding(8.dp)) {
                IconAction(Icons.Close, tr("Kilépés a teljes képernyőből"), Color.White) { app.fullscreen = false }
            }
        }
        if (!full) Column(Modifier.verticalScroll(rememberScrollState()).padding(top = 12.dp, bottom = 32.dp)) {
            p.file?.let { CardRow { FileRow(it, title = tr("Letöltés a telefonra"), icon = Icons.Video) } }
            Column(Modifier.padding(horizontal = Bm.edge, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (embed != null) MainButton(tr("Teljes képernyő"), Modifier.fillMaxWidth(), Icons.Fullscreen) { app.fullscreen = true }
                watchPage(p)?.let { (label, url) -> SideButton(label, Modifier.fillMaxWidth(), Icons.External) { nav.external(url) } }
                if (m.description.isNotEmpty()) RichText(m.description, m.name)
            }
        }
    }
}

private fun watchPage(p: Playback): Pair<String, String>? = when {
    p.providerId.isEmpty() -> null
    p.type == "drive" -> tr("Megnyitás a Google Drive-ban") to "https://drive.google.com/file/d/${p.providerId}/view"
    p.type == "youtube" -> tr("Megnyitás a YouTube-on") to "https://www.youtube.com/watch?v=${p.providerId}"
    p.type == "vimeo" -> tr("Megnyitás a Vimeón") to "https://vimeo.com/${p.providerId}"
    else -> null
}

/** Plays the downloaded copy when there is one, and continues where it was left. */
@androidx.annotation.OptIn(UnstableApi::class)
@Composable
private fun Player(url: String, p: Playback, modifier: Modifier) {
    val app = LocalApp.current
    val context = LocalContext.current
    val positions = remember { context.getSharedPreferences("positions", Context.MODE_PRIVATE) }
    val key = p.file?.let(app::downloadKey) ?: url.substringBefore('?')
    val player = remember(key) {
        val local = app.downloads.items[key]?.takeIf { it.state == Downloads.State.Done }?.let(app.downloads::uri)
        ExoPlayer.Builder(context).setHandleAudioBecomingNoisy(true).build().apply {
            val item = MediaItem.Builder().setUri(local ?: android.net.Uri.parse(url))
            if (p.hls) item.setMimeType(MimeTypes.APPLICATION_M3U8)
            setMediaItem(item.build(), positions.getLong(key, 0))
            prepare()
        }
    }

    fun keepPosition() {
        val end = player.duration
        val at = player.currentPosition
        // Within the last ten seconds counts as finished: start over next time.
        positions.edit { if (at < 5_000 || end > 0 && at > end - 10_000) remove(key) else putLong(key, at) }
    }
    DisposableEffect(player) {
        onDispose {
            keepPosition()
            player.release()
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        keepPosition()
        player.pause()
    }
    AndroidView(modifier = modifier, onRelease = { it.player = null }, factory = { c ->
        PlayerView(c).apply {
            this.player = player
            keepScreenOn = true
            setShowNextButton(false)
            setShowPreviousButton(false)
            controllerShowTimeoutMs = if (p.audio) 0 else 3000
            if (!p.audio) setFullscreenButtonClickListener { app.fullscreen = it }
        }
    }, update = { if (!p.audio) it.setFullscreenButtonState(app.fullscreen) })
}
