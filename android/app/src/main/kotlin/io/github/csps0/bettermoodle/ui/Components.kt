package io.github.csps0.bettermoodle.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.fromHtml
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Assignment
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.tr
import io.github.csps0.bettermoodle.data.Deadlines
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.data.Query
import io.github.csps0.bettermoodle.data.Session
import io.github.csps0.bettermoodle.data.TaskLoader
import io.github.csps0.bettermoodle.ui.screens.webRoute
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
    /** With a button, for instance to undo what the message is about. */
    fun message(text: String, action: String, onAction: () -> Unit)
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

/** Every assignment of every course, which takes more than one read. With [toGrade] only of those courses where the user grades. */
@Composable
fun rememberTasks(session: Session, toGrade: Boolean = false): Loaded<List<Task>> {
    val repo = LocalApp.current.repo
    val loader = remember(repo, session) { TaskLoader(repo, session) }
    return rememberLoaded(session.site to session.userId, { loader.inMemory(toGrade) }) { self, force ->
        self.refreshing = force
        loader.load(force, toGrade) { self.data = it }
    }
}

/** What is due, which can take more than one read too. */
@Composable
fun rememberDeadlines(session: Session): Loaded<List<Event>> {
    val repo = LocalApp.current.repo
    val loader = remember(repo, session) { Deadlines(repo, session) }
    return rememberLoaded(session.site to session.userId, { loader.inMemory() }) { self, force ->
        self.refreshing = force
        loader.load(force) { self.data = it }
    }
}

/** How the user stands with one assignment. This too can take more than one read, for those who grade only some groups. */
@Composable
fun rememberSubmission(session: Session, a: Assignment?): Loaded<Submission> {
    val repo = LocalApp.current.repo
    val loader = remember(repo, session) { TaskLoader(repo, session) }
    return rememberLoaded(a?.id, { a?.let { loader.inMemory(it) } }) { self, force ->
        if (a == null) return@rememberLoaded
        if (self.data == null) self.data = loader.saved(a)
        self.refreshing = force
        loader.load(a, force) { self.data = it }
    }
}

/** The user's courses. Their names are kept: they decide what the covers show. */
@Composable
fun rememberCourses(session: Session): Loaded<List<Course>> {
    val app = LocalApp.current
    val courses = rememberLoaded(remember(session.userId) { Queries.courses(session) }, Parse::courses)
    LaunchedEffect(courses.data) { courses.data?.let(app::learnNames) }
    return courses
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
            // On the main thread whatever the scope runs on: a list must not change while it is being measured.
            job = scope.launch(Dispatchers.Main.immediate) {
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

/** A list screen with pull to refresh and the loading, failed and offline states. With [band] the list itself opens with the dark band. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoadedList(
    vararg sources: Loaded<*>,
    modifier: Modifier = Modifier,
    state: LazyListState = rememberLazyListState(),
    band: Boolean = false,
    content: LazyListScope.() -> Unit,
) {
    val main = sources.first()
    PullToRefreshBox(
        isRefreshing = sources.any { it.refreshing },
        onRefresh = { sources.forEach { it.refresh() } },
        modifier = modifier.fillMaxSize(),
    ) {
        val error = main.error
        // What Moodle only refuses to tell for another part of the screen is no news: that part is not there.
        val trouble = error ?: sources.firstNotNullOfOrNull { source -> source.error?.takeIf { !it.refused } }
        val nav = LocalNav.current
        val session = LocalApp.current.session
        val toSite = if (trouble?.onSite == true && session != null) ({ nav.go(webRoute("${session.site}/my/", session.siteName)) }) else null // Moodle leads on to the right page
        Column {
            // Above the list, not in it: a list keeps its place when something is added at the top, out of sight.
            if (main.data != null && trouble != null) {
                val notice = @Composable { Notice(if (trouble.network) tr("Nincs kapcsolat. A legutóbb mentett adatokat látod.") else "${trouble.message.orEmpty()} ${tr("A legutóbb mentett adatokat látod.")}", toSite = toSite) }
                if (band) OnShell { Box(Modifier.background(Bm.colors.canvas)) { notice() } } else notice()
            }
            // Room below the last item, so a message at the bottom of the screen never hides a button there.
            LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(bottom = 96.dp)) {
                when {
                    main.data != null -> content()
                    error != null -> item(key = "failed") {
                        val title = if (error.network) tr("Nem érem el a Moodle-t") else if (toSite != null) tr("Egy lépés még hátravan") else tr("Ezt nem sikerült betölteni")
                        Empty(title, error.message.orEmpty(), tr("Újra"), toSite) { sources.forEach { it.refresh() } }
                    }
                    else -> item(key = "loading") { Skeleton() }
                }
            }
        }
    }
}

@Composable
private fun Skeleton() = Column(Modifier.padding(vertical = 12.dp).semantics { contentDescription = tr("Betöltés|folyamatban") }) {
    val bar = RoundedCornerShape(4.dp)
    repeat(6) { i ->
        CardRow(i == 0, i == 5) {
            Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(38.dp, 50.dp).background(Bm.colors.elevated, coverShape))
                Column(Modifier.padding(start = 13.dp)) {
                    Box(Modifier.fillMaxWidth(if (i % 2 == 0) 0.7f else 0.5f).height(14.dp).background(Bm.colors.elevated, bar))
                    Spacer(Modifier.height(8.dp))
                    Box(Modifier.fillMaxWidth(0.35f).height(11.dp).background(Bm.colors.elevated, bar))
                }
            }
        }
    }
}

// ---- Structure --------------------------------------------------------------------------------

/** The course a screen belongs to; its title bar shows the course's cover. */
val LocalCourse = compositionLocalOf { 0L }

/** A pushed screen: title bar with a way back. [cover] is off where the screen itself opens with a larger one. */
@Composable
fun Screen(title: String, cover: Boolean = true, actions: @Composable RowScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().background(Bm.colors.canvas)) {
        TitleBar(title, cover, actions)
        content()
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TitleBar(title: String, cover: Boolean = true, actions: @Composable RowScope.() -> Unit = {}) = OnShell {
    val nav = LocalNav.current
    val course = LocalCourse.current
    TopAppBar(
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (cover && course > 0 && !Bm.original) CourseCover(course, Modifier.padding(end = 12.dp).size(30.dp, 40.dp))
                Text(title, style = if (Bm.original) Bm.type.titleMedium else Bm.type.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        },
        navigationIcon = { IconAction(Icons.Back, tr("Vissza")) { nav.back() } },
        actions = actions,
        colors = TopAppBarDefaults.topAppBarColors(containerColor = Bm.colors.canvas, scrolledContainerColor = Bm.colors.canvas, titleContentColor = Bm.colors.text),
    )
}

/** The large title that opens each main tab, on the band. [below] stands on the band too. */
@Composable
fun TabTitle(text: String, trailing: @Composable RowScope.() -> Unit = {}, below: @Composable ColumnScope.() -> Unit = {}) = OnShell {
    Column(Modifier.fillMaxWidth().background(Bm.colors.canvas).padding(top = 14.dp, bottom = if (Bm.original) 10.dp else 18.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(start = 20.dp, end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(text, Modifier.weight(1f).semantics { heading() }, style = Bm.type.headlineMedium, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
            trailing()
        }
        below()
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, color: Color = Bm.colors.text, trailing: String? = null) =
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) { heading() }.padding(start = 20.dp, end = 20.dp, top = 22.dp, bottom = if (Bm.original) 6.dp else 10.dp)) {
        Text(text, Modifier.alignByBaseline().weight(1f, fill = Bm.original), style = Bm.type.titleMedium, color = color)
        if (trailing != null) Text(trailing, Modifier.alignByBaseline().padding(start = 8.dp), style = if (Bm.original) Bm.type.bodySmall else Bm.type.bodyMedium, color = Bm.colors.muted)
    }

/** One row of a card. The rows of a long list are laid out one by one, so each draws its own piece of the card. The original look has plain rows. */
@Composable
fun CardRow(first: Boolean = true, last: Boolean = true, content: @Composable ColumnScope.() -> Unit) {
    if (Bm.original) return Column(Modifier.fillMaxWidth(), content = content)
    val top = if (first) 12.dp else 0.dp
    val bottom = if (last) 12.dp else 0.dp
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp).clip(RoundedCornerShape(top, top, bottom, bottom)).background(Bm.colors.surface)) {
        content()
        if (!last) Line(0)
    }
}

/** List items that together look like one card. */
fun LazyListScope.cardItems(count: Int, key: ((Int) -> Any)? = null, row: @Composable ColumnScope.(Int) -> Unit) =
    items(count, key) { i -> CardRow(i == 0, i == count - 1) { row(i) } }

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
        .heightIn(min = 60.dp).padding(start = Bm.inset, end = 12.dp, top = 10.dp, bottom = 10.dp),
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
fun IconAction(icon: ImageVector, label: String, tint: Color = Bm.colors.secondary, enabled: Boolean = true, onClick: () -> Unit) =
    IconButton(onClick, enabled = enabled) { Icon(icon, LocalApp.current.names.say(label), Modifier.size(22.dp), tint = if (enabled) tint else Bm.colors.muted) }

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

/** [toSite], where only Moodle's website helps, adds a button that opens it. */
@Composable
fun Notice(text: String, icon: ImageVector = Icons.Alert, tint: Color = Bm.colors.warning, toSite: (() -> Unit)? = null) = Row(
    Modifier.fillMaxWidth().padding(horizontal = Bm.edge, vertical = 8.dp)
        .background(Bm.colors.elevated, Bm.shape).padding(14.dp),
) {
    Icon(icon, null, Modifier.size(18.dp).padding(top = 1.dp), tint = tint)
    Spacer(Modifier.width(10.dp))
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(text, style = Bm.type.bodySmall, color = Bm.colors.secondary)
        if (toSite != null) SideButton(tr("Megnyitás a weboldalon"), icon = Icons.Globe, onClick = toSite)
    }
}

/** [toSite] is as in [Notice]. */
@Composable
fun Empty(title: String, text: String, action: String? = null, toSite: (() -> Unit)? = null, onAction: () -> Unit = {}) = Column(
    Modifier.fillMaxWidth().padding(horizontal = 40.dp, vertical = 48.dp),
    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    Text(title, style = Bm.type.titleMedium, color = Bm.colors.text, textAlign = TextAlign.Center)
    if (text.isNotEmpty()) Text(text, style = Bm.type.bodyMedium, color = Bm.colors.secondary, textAlign = TextAlign.Center)
    if (toSite != null) SideButton(tr("Megnyitás a weboldalon"), Modifier.padding(top = 8.dp), Icons.Globe, onClick = toSite)
    if (action != null) SideButton(action, Modifier.padding(top = 8.dp), onClick = onAction)
}

/** Material's text, with the shorter names that the user gave to what stands in it. */
@Composable
fun Text(
    text: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified, autoSize: TextAutoSize? = null, fontSize: TextUnit = TextUnit.Unspecified, fontWeight: FontWeight? = null,
    fontFamily: FontFamily? = null, letterSpacing: TextUnit = TextUnit.Unspecified, textDecoration: TextDecoration? = null, textAlign: TextAlign? = null, lineHeight: TextUnit = TextUnit.Unspecified,
    overflow: TextOverflow = TextOverflow.Clip, maxLines: Int = Int.MAX_VALUE, minLines: Int = 1, style: TextStyle = LocalTextStyle.current,
) = androidx.compose.material3.Text(
    LocalApp.current.names.say(text), modifier, color, autoSize = autoSize, fontSize = fontSize, fontWeight = fontWeight, fontFamily = fontFamily, letterSpacing = letterSpacing, textDecoration = textDecoration,
    textAlign = textAlign, lineHeight = lineHeight, overflow = overflow, maxLines = maxLines, minLines = minLines, style = style,
)

private val coverShape = RoundedCornerShape(2.dp, 5.dp, 5.dp, 2.dp)

/** Text on a cover's label is dark in every theme, as the label is always white. */
val coverInk = Color(0xFF12201F)

/**
 * A course's textbook: its picture with a darker spine, and its name on a white strip when it is large enough to read.
 * The [name] is only needed where the course may not be in the user's list.
 */
@Composable
fun CourseCover(courseId: Long, modifier: Modifier = Modifier, name: String = "", labelled: Boolean = false) {
    val app = LocalApp.current
    val known = app.courseNames[courseId] ?: name
    val cover = remember(courseId, known, app.settings) { if (courseId > 0) Cover.of(courseId, known, app.settings) else null }
    val named = labelled && app.settings.coverNames
    BookCover(cover, modifier, named) {
        val (plate, letters) = cover?.plate ?: (Color.White to coverInk)
        // The edge is for where the page is white too.
        if (named) Text(
            app.names.course(courseId, known), Modifier.fillMaxWidth().background(plate).border(1.dp, Color.Black.copy(alpha = 0.12f)).padding(start = 14.dp, end = 8.dp, top = 11.dp, bottom = 9.dp),
            style = Bm.type.labelLarge, fontSize = 14.5.sp, lineHeight = 16.sp, fontWeight = FontWeight.Bold, color = letters, maxLines = 3, overflow = TextOverflow.Ellipsis,
        )
    }
}

/** A book from the front, with a darker spine. Without a [cover] it is an empty place. */
@Composable
fun BookCover(cover: Cover?, modifier: Modifier = Modifier, labelled: Boolean = false, content: @Composable ColumnScope.() -> Unit = {}) {
    val blank = Bm.colors.hover
    Column(
        modifier.clip(coverShape).drawWithCache {
            val picture = cover?.takeIf { !it.plain && size.width >= 1 && size.height >= 1 }?.picture(size.width.toInt(), size.height.toInt(), labelled, this)
            onDrawWithContent {
                when {
                    cover == null -> drawRect(blank)
                    picture != null -> drawImage(picture)
                    else -> with(cover) { draw(labelled) }
                }
                drawContent()
                drawRect(Color.Black.copy(alpha = 0.16f), size = Size(minOf(5.dp.toPx(), size.width / 7), size.height))
            }
        },
        content = content,
    )
}

/** A row that begins with a course's cover; [name] is the course's. In the original look it begins with a bar. */
@Composable
fun CoverRow(courseId: Long, name: String, title: String, subtitle: String, onClick: () -> Unit, trailing: @Composable RowScope.() -> Unit) = if (Bm.original) BarRow(courseId, title, subtitle, onClick, trailing = trailing) else Row(
    Modifier.fillMaxWidth().clickable(onClick = onClick).padding(start = 10.dp, end = 14.dp, top = 10.dp, bottom = 10.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    CourseCover(courseId, Modifier.size(38.dp, 50.dp), name)
    Column(Modifier.weight(1f).padding(horizontal = 13.dp)) {
        Text(title, style = Bm.type.titleSmall, color = Bm.colors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (subtitle.isNotEmpty()) Text(subtitle, Modifier.padding(top = 1.dp), style = Bm.type.bodySmall, color = Bm.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
    trailing()
}

/** One deadline: what and where on the left, when on the right. */
@Composable
fun DeadlineRow(courseId: Long, title: String, course: String, main: String, small: String, tone: Color = Bm.colors.text, onClick: () -> Unit) =
    CoverRow(courseId, course, title, LocalApp.current.names.course(courseId, course), onClick) {
        Column(Modifier.widthIn(max = 132.dp), horizontalAlignment = Alignment.End) {
            if (main.isNotEmpty()) Text(main, style = Bm.type.labelLarge, color = tone, textAlign = TextAlign.End)
            if (small.isNotEmpty()) Text(small, style = Bm.type.bodySmall, color = Bm.colors.muted, textAlign = TextAlign.End)
        }
    }

@Composable
fun dueTone(side: Format.DueSide) = if (side.late) Bm.colors.danger else if (side.soon) Bm.colors.warning else Bm.colors.text

/** One choice out of a few, side by side. */
@Composable
fun <T> Choice(options: List<Pair<T, String>>, chosen: T, modifier: Modifier = Modifier, onChoose: (T) -> Unit) =
    if (Bm.original) Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((value, label) in options) FilterChip(
            value == chosen, { onChoose(value) }, { Text(label, style = Bm.type.bodySmall) },
            colors = FilterChipDefaults.filterChipColors(labelColor = Bm.colors.secondary, selectedContainerColor = Bm.colors.accentFill, selectedLabelColor = Bm.colors.onAccent),
        )
    } else Row(modifier.background(Bm.colors.surface, Bm.shape).clip(Bm.shape).selectableGroup()) {
        for ((value, label) in options) {
            val on = value == chosen
            Box(
                Modifier.clip(Bm.shape).background(if (on) Bm.colors.accentFill else Color.Transparent).selectable(on, role = Role.Tab) { onChoose(value) }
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
    val names = app.names
    val text = remember(linked, link, names) {
        AnnotatedString.fromHtml(
            names.inHtml(linked).replace(Regex("<img\\b[^>]*>", RegexOption.IGNORE_CASE), ""),
            TextLinkStyles(SpanStyle(color = link, textDecoration = TextDecoration.Underline)),
        ) { a -> (a as? LinkAnnotation.Url)?.let { nav.link(it.url) } }.trimmed()
    }
    Column(modifier) {
        if (text.isNotEmpty()) androidx.compose.material3.Text(text, style = Bm.type.bodyMedium, color = Bm.colors.secondary)
        if (Html.hasMedia(linked)) {
            Text(
                tr("Megnyitás képekkel és táblázatokkal"),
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
        Downloads.State.Running -> if (item.waiting) tr("Wifire vár") else item.progress?.let { tr("Letöltés, {1}%", (it * 100).toInt()) } ?: tr("Letöltés|folyamatban")
        Downloads.State.Failed -> tr("A letöltés nem sikerült. Koppints az újrapróbáláshoz.")
        else -> listOfNotNull(subtitle, Format.size(file.size).ifEmpty { null }).joinToString(", ")
    }
    fun act() {
        when {
            item?.state == Downloads.State.Done -> nav.openDownload(item)
            item?.state == Downloads.State.Running -> if (item.waiting) nav.message(tr("Wifire vár. A Kezdőlap és menü beállításainál kikapcsolhatod."))
            !allowed || !app.download(file) -> nav.message(tr("Ez a Moodle-oldal nem engedi a letöltést az alkalmazásokból."))
        }
    }
    ItemRow(title, subtitle = status, icon = icon, onClick = ::act) {
        extra()
        when (item?.state) {
            Downloads.State.Running -> {
                val p = item.progress
                if (!item.waiting) Box(Modifier.size(48.dp), Alignment.Center) {
                    if (p != null) CircularProgressIndicator({ p }, Modifier.size(20.dp), strokeWidth = 2.dp) else CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                }
            }
            Downloads.State.Done -> IconAction(Icons.Check, tr("Megnyitás: {1}", file.name), Bm.colors.success, onClick = ::act)
            else -> if (allowed) IconAction(Icons.Download, tr("Letöltés: {1}", file.name), onClick = ::act)
        }
    }
}

/** Runs something the user asked for and turns Moodle's refusals into a message. An open dialog hides one at the bottom of the screen, so it can [tell] it itself. */
suspend fun attempt(app: AppState, nav: Nav, tell: (String) -> Unit = nav::message, block: suspend () -> Unit): Boolean = try {
    block()
    true
} catch (e: CancellationException) {
    throw e
} catch (e: MoodleException) {
    if (e.auth) app.signOut(e.message) else tell(e.message.orEmpty())
    false
}
