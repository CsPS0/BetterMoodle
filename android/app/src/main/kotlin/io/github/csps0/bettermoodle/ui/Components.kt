package io.github.csps0.bettermoodle.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.fromHtml
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Query
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.TaskLoader
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

val LocalApp = staticCompositionLocalOf<AppState> { error("no app") }
val LocalNav = staticCompositionLocalOf<Nav> { error("no navigation") }

/** What screens can ask of the shell. */
interface Nav {
    fun go(route: String)
    fun back()

    /** Opens any address the best way: an app screen, the signed-in website view, or another app. */
    fun link(url: String)
    fun external(url: String)
    fun message(text: String)
    fun openDownload(item: Downloads.Item)
}

// ---- Loading ----------------------------------------------------------------------------------

/** One piece of Moodle data on a screen: the saved answer first, then the fresh one. */
@Stable
class Loaded<T>(internal val start: (Boolean) -> Unit) {
    var data by mutableStateOf<T?>(null)
        internal set
    var error by mutableStateOf<MoodleException?>(null)
        internal set
    var refreshing by mutableStateOf(false)
        internal set

    fun refresh() = start(true)

    companion object {
        /** For screens whose data came with the previous one. */
        fun <T> of(value: T) = Loaded<T> {}.apply { data = value }
    }
}

private const val FRESH_MS = 60_000L

@Composable
fun <T> rememberLoaded(query: Query?, parse: (Any) -> T): Loaded<T> {
    val repo = LocalApp.current.repo
    return rememberLoaded(query, { query?.let { repo.inMemory(it) }?.let { parse(it.data) } }) { self, force ->
        if (query == null) return@rememberLoaded
        val saved = repo.saved(query)
        if (saved != null && self.data == null) self.data = withContext(Dispatchers.Default) { parse(saved.data) }
        if (force || saved == null || System.currentTimeMillis() - saved.time > FRESH_MS) {
            self.refreshing = force
            val fresh = repo.fetch(query)
            self.data = withContext(Dispatchers.Default) { parse(fresh.data) }
        }
    }
}

/** Every assignment of every course, which takes more than one read. */
@Composable
fun rememberTasks(session: Session): Loaded<List<Task>> {
    val repo = LocalApp.current.repo
    val loader = remember(repo) { TaskLoader(repo) }
    return rememberLoaded(session.site to session.userId, loader::inMemory) { self, force ->
        self.refreshing = force
        loader.load(force) { self.data = it }
    }
}

@Composable
private fun <T> rememberLoaded(key: Any?, inMemory: () -> T?, load: suspend (Loaded<T>, Boolean) -> Unit): Loaded<T> {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val loaded = remember(key) {
        lateinit var self: Loaded<T>
        var job: Job? = null
        self = Loaded { force ->
            job?.cancel()
            job = scope.launch {
                try {
                    load(self, force)
                    self.error = null
                } catch (e: MoodleException) {
                    if (e.auth) app.signOut(e.message) else self.error = e
                } finally {
                    self.refreshing = false
                }
            }
        }
        // Coming back to a screen must not flash empty: take what is in memory right away.
        inMemory()?.let { self.data = it }
        self
    }
    LaunchedEffect(loaded) { loaded.start(false) }
    return loaded
}

/** A list screen with pull to refresh and the loading, failed and offline states. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoadedList(
    vararg sources: Loaded<*>,
    modifier: Modifier = Modifier,
    state: LazyListState = rememberLazyListState(),
    content: LazyListScope.() -> Unit,
) {
    val main = sources.first()
    PullToRefreshBox(
        isRefreshing = sources.any { it.refreshing },
        onRefresh = { sources.forEach { it.refresh() } },
        modifier = modifier.fillMaxSize(),
    ) {
        val error = main.error
        Column {
            // Above the list, not in it: a list keeps its place when something is added at the top, out of sight.
            if (main.data != null && error != null) Notice(if (error.network) "Nincs kapcsolat. A legutóbb mentett adatokat látod." else error.message.orEmpty(), Icons.Alert)
            // Room below the last item, so a message at the bottom of the screen never hides a button there.
            LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(bottom = 96.dp)) {
                when {
                    main.data != null -> content()
                    error != null -> item(key = "failed") {
                        Empty(if (error.network) "Nem érem el a Moodle-t" else "Ezt nem sikerült betölteni", error.message.orEmpty(), "Újra") {
                            sources.forEach { it.refresh() }
                        }
                    }
                    else -> item(key = "loading") { Skeleton() }
                }
            }
        }
    }
}

@Composable
private fun Skeleton() = Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp).semantics { contentDescription = "Betöltés" }) {
    repeat(6) { i ->
        Row(Modifier.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).background(Bm.colors.elevated, Bm.shape))
            Spacer(Modifier.width(14.dp))
            Column {
                Box(Modifier.fillMaxWidth(if (i % 2 == 0) 0.7f else 0.5f).height(14.dp).background(Bm.colors.elevated, Bm.shape))
                Spacer(Modifier.height(8.dp))
                Box(Modifier.fillMaxWidth(0.35f).height(11.dp).background(Bm.colors.elevated, Bm.shape))
            }
        }
    }
}

// ---- Structure --------------------------------------------------------------------------------

/** The course a screen belongs to; its title bar takes the course's colour. */
val LocalCourse = compositionLocalOf { 0L }
private val LocalIconTint = compositionLocalOf<Color?> { null }

/** A pushed screen: title bar with a way back. */
@Composable
fun Screen(title: String, actions: @Composable RowScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().background(Bm.colors.canvas)) {
        TitleBar(title, actions)
        content()
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TitleBar(title: String, actions: @Composable RowScope.() -> Unit = {}) {
    val nav = LocalNav.current
    val course = LocalCourse.current
    val coloured = course > 0
    if (coloured) {
        val app = LocalApp.current
        // The phone's own icons stand on the bar too, and need to be dark there in every theme.
        DisposableEffect(app) {
            app.colouredBars++
            onDispose { app.colouredBars-- }
        }
    }
    val ground = if (coloured) Bm.colors.course(course) else Bm.colors.canvas
    val ink = if (coloured) Palette.onCourse else Bm.colors.text
    CompositionLocalProvider(LocalIconTint provides if (coloured) ink else null) {
        TopAppBar(
            title = { Text(title, style = Bm.type.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            navigationIcon = { IconAction(Icons.Back, "Vissza") { nav.back() } },
            actions = actions,
            colors = TopAppBarDefaults.topAppBarColors(containerColor = ground, scrolledContainerColor = ground, titleContentColor = ink),
        )
    }
}

/** The large title that opens each main tab. */
@Composable
fun TabTitle(text: String, trailing: @Composable RowScope.() -> Unit = {}) = Row(
    Modifier.fillMaxWidth().padding(start = 16.dp, end = 12.dp, top = 20.dp, bottom = 12.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    Text(text, Modifier.weight(1f).semantics { heading() }, style = Bm.type.headlineMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
    trailing()
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, color: Color = Bm.colors.text, trailing: String? = null) = Row(
    modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 22.dp, bottom = 6.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    Text(text, Modifier.weight(1f).semantics { heading() }, style = Bm.type.titleMedium, color = color)
    if (trailing != null) Text(trailing, style = Bm.type.bodySmall, color = Bm.colors.muted)
}

@Composable
fun Line(start: Int = 16) = HorizontalDivider(Modifier.padding(start = start.dp), color = Bm.colors.line)

/** The standard list row: icon, one or two lines, something at the end. */
@Composable
fun ItemRow(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    icon: ImageVector? = null,
    tint: Color = Bm.colors.secondary,
    enabled: Boolean = true,
    titleLines: Int = 2,
    onClick: (() -> Unit)? = null,
    trailing: @Composable RowScope.() -> Unit = {},
) = Row(
    modifier.fillMaxWidth()
        .then(if (onClick != null && enabled) Modifier.clickable(onClick = onClick) else Modifier)
        .heightIn(min = 60.dp).padding(start = 16.dp, end = 12.dp, top = 10.dp, bottom = 10.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    if (icon != null) {
        Icon(icon, null, Modifier.size(22.dp), tint = if (enabled) tint else Bm.colors.muted)
        Spacer(Modifier.width(16.dp))
    }
    Column(Modifier.weight(1f)) {
        Text(title, style = Bm.type.titleSmall, color = if (enabled) Bm.colors.text else Bm.colors.muted, maxLines = titleLines, overflow = TextOverflow.Ellipsis)
        if (!subtitle.isNullOrEmpty()) {
            Text(subtitle, Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
    Spacer(Modifier.width(8.dp))
    trailing()
}

@Composable
fun RowScope.Chevron() = Icon(Icons.Right, null, Modifier.size(18.dp), tint = Bm.colors.muted)

@Composable
fun IconAction(icon: ImageVector, label: String, tint: Color = LocalIconTint.current ?: Bm.colors.secondary, enabled: Boolean = true, onClick: () -> Unit) =
    IconButton(onClick, enabled = enabled) { Icon(icon, label, Modifier.size(22.dp), tint = if (enabled) tint else Bm.colors.muted) }

@Composable
fun MainButton(text: String, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true, busy: Boolean = false, onClick: () -> Unit) =
    Button(onClick, modifier.heightIn(min = 48.dp), enabled = enabled && !busy, shape = Bm.shape) {
        when {
            busy -> CircularProgressIndicator(Modifier.size(18.dp), color = Bm.colors.secondary, strokeWidth = 2.dp)
            icon != null -> Icon(icon, null, Modifier.size(18.dp))
        }
        if (busy || icon != null) Spacer(Modifier.width(8.dp))
        Text(text, style = Bm.type.labelLarge)
    }

@Composable
fun SideButton(text: String, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true, onClick: () -> Unit) =
    OutlinedButton(onClick, modifier.heightIn(min = 48.dp), enabled = enabled, shape = Bm.shape, border = BorderStroke(1.dp, if (enabled) Bm.colors.lineStrong else Bm.colors.line), contentPadding = PaddingValues(horizontal = 16.dp)) {
        if (icon != null) {
            Icon(icon, null, Modifier.size(18.dp), tint = if (enabled) Bm.colors.secondary else Bm.colors.muted)
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = Bm.type.labelLarge, color = if (enabled) Bm.colors.text else Bm.colors.muted)
    }

@Composable
fun Notice(text: String, icon: ImageVector = Icons.Alert, tint: Color = Bm.colors.warning) = Row(
    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
        .background(Bm.colors.elevated, Bm.shape).padding(14.dp),
) {
    Icon(icon, null, Modifier.size(18.dp).padding(top = 1.dp), tint = tint)
    Spacer(Modifier.width(10.dp))
    Text(text, style = Bm.type.bodySmall, color = Bm.colors.secondary)
}

@Composable
fun Empty(title: String, text: String, action: String? = null, onAction: () -> Unit = {}) = Column(
    Modifier.fillMaxWidth().padding(horizontal = 40.dp, vertical = 48.dp),
    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    Text(title, style = Bm.type.titleMedium, color = Bm.colors.text, textAlign = TextAlign.Center)
    if (text.isNotEmpty()) Text(text, style = Bm.type.bodyMedium, color = Bm.colors.secondary, textAlign = TextAlign.Center)
    if (action != null) SideButton(action, Modifier.padding(top = 8.dp), onClick = onAction)
}

/** A course as a square of its colour with its first letter. */
@Composable
fun CourseTile(courseId: Long, name: String, modifier: Modifier = Modifier) =
    Box(modifier.size(40.dp).background(Bm.colors.course(courseId), Bm.shape), Alignment.Center) {
        Text(Format.letter(name), Modifier.clearAndSetSemantics {}, style = Bm.type.titleLarge, color = Palette.onCourse)
    }

/**
 * One deadline as a block of the timetable. It is filled with the course's colour while there is
 * something to do; what is [done] keeps only the outline. The words carry the same, for eyes that
 * cannot tell the colours apart.
 */
@Composable
fun TimeBlock(
    courseId: Long, title: String, course: String, modifier: Modifier = Modifier, time: String = "",
    day: String = "", state: String = "", stateColour: Color = Bm.colors.text, done: Boolean = false, onClick: () -> Unit,
) {
    val colour = Bm.colors.course(courseId)
    val ink = if (done) Bm.colors.text else Palette.onCourse
    Row(
        modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 2.5.dp).clip(Bm.shape)
            .then(if (done) Modifier.border(2.dp, colour, Bm.shape) else Modifier.background(colour))
            .clickable(onClick = onClick).heightIn(min = 60.dp).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (time.isNotEmpty()) Text(time, Modifier.widthIn(min = 62.dp).padding(end = 12.dp), style = Bm.type.displaySmall, color = ink, maxLines = 1)
        Column(Modifier.weight(1f)) {
            Text(title, style = Bm.type.labelLarge, color = ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (course.isNotEmpty()) Text(course, Modifier.padding(top = 2.dp), style = Bm.type.bodySmall, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (day.isNotEmpty() || state.isNotEmpty()) FlowRow(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (day.isNotEmpty()) Text(day, style = Bm.type.bodySmall, color = ink)
                if (state.isNotEmpty()) Text(state, style = Bm.type.bodySmall, fontWeight = FontWeight.Bold, color = if (done) stateColour else ink)
            }
        }
    }
}

/** One choice out of a few, side by side. */
@Composable
fun <T> Choice(options: List<Pair<T, String>>, chosen: T, modifier: Modifier = Modifier, onChoose: (T) -> Unit) =
    Row(modifier.border(2.dp, Bm.colors.accentFill, Bm.shape).clip(Bm.shape).selectableGroup()) {
        for ((value, label) in options) {
            val on = value == chosen
            Box(
                Modifier.background(if (on) Bm.colors.accentFill else Color.Transparent).selectable(on, role = Role.Tab) { onChoose(value) }
                    .heightIn(min = 48.dp).padding(horizontal = 14.dp),
                Alignment.Center,
            ) { Text(label, style = Bm.type.labelLarge, color = if (on) Bm.colors.onAccent else Bm.colors.text, maxLines = 1) }
        }
    }

/** Teacher-written HTML as text with working links, also to embedded pages. Pictures and tables open in the page view. */
@Composable
fun RichText(html: String, title: String, modifier: Modifier = Modifier) {
    val nav = LocalNav.current
    val app = LocalApp.current
    val link = Bm.colors.accent
    val linked = remember(html) { Html.framesToLinks(html) }
    val text = remember(linked, link) {
        AnnotatedString.fromHtml(
            linked.replace(Regex("<img\\b[^>]*>", RegexOption.IGNORE_CASE), ""),
            TextLinkStyles(SpanStyle(color = link, textDecoration = TextDecoration.Underline)),
        ) { a -> (a as? LinkAnnotation.Url)?.let { nav.link(it.url) } }.trimmed()
    }
    Column(modifier) {
        if (text.isNotEmpty()) Text(text, style = Bm.type.bodyMedium, color = Bm.colors.secondary)
        if (Html.hasMedia(linked)) {
            Text(
                "Megnyitás képekkel és táblázatokkal",
                Modifier.clickable { nav.go("html/${app.keepPage(title, html)}") }.padding(vertical = 10.dp),
                style = Bm.type.bodySmall, color = link, textDecoration = TextDecoration.Underline,
            )
        }
    }
}

private fun AnnotatedString.trimmed(): AnnotatedString {
    val start = text.indexOfFirst { !it.isWhitespace() }
    return if (start < 0) AnnotatedString("") else subSequence(start, text.indexOfLast { !it.isWhitespace() } + 1)
}

// ---- Files ------------------------------------------------------------------------------------

@Composable
fun FileRow(file: RemoteFile, subtitle: String? = null, icon: ImageVector = Icons.File, title: String = file.name, extra: @Composable RowScope.() -> Unit = {}) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val item = app.downloads.items[app.downloadKey(file)]
    val allowed = app.session?.canDownload == true
    val status = when (item?.state) {
        Downloads.State.Running -> item.progress?.let { "Letöltés, ${(it * 100).toInt()}%" } ?: "Letöltés"
        Downloads.State.Failed -> "A letöltés nem sikerült. Koppints az újrapróbáláshoz."
        else -> listOfNotNull(subtitle, Format.size(file.size).ifEmpty { null }).joinToString(", ")
    }
    fun act() {
        when {
            item?.state == Downloads.State.Done -> nav.openDownload(item)
            item?.state == Downloads.State.Running -> Unit
            !allowed || !app.download(file) -> nav.message("Ez a Moodle-oldal nem engedi a letöltést az alkalmazásokból.")
        }
    }
    ItemRow(title, subtitle = status, icon = icon, onClick = ::act) {
        extra()
        when (item?.state) {
            Downloads.State.Running -> {
                val p = item.progress
                Box(Modifier.size(48.dp), Alignment.Center) {
                    if (p != null) CircularProgressIndicator({ p }, Modifier.size(20.dp), strokeWidth = 2.dp) else CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                }
            }
            Downloads.State.Done -> IconAction(Icons.Check, "Megnyitás: ${file.name}", Bm.colors.success, onClick = ::act)
            else -> if (allowed) IconAction(Icons.Download, "Letöltés: ${file.name}", onClick = ::act)
        }
    }
}

/** Runs something the user asked for and turns Moodle's refusals into a message. */
suspend fun attempt(app: AppState, nav: Nav, block: suspend () -> Unit): Boolean = try {
    block()
    true
} catch (e: CancellationException) {
    throw e
} catch (e: MoodleException) {
    if (e.auth) app.signOut(e.message) else nav.message(e.message.orEmpty())
    false
}
