package io.github.csps0.bettermoodle.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import io.github.csps0.bettermoodle.AppState
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Site
import io.github.csps0.bettermoodle.data.Downloads
import io.github.csps0.bettermoodle.data.Queries
import io.github.csps0.bettermoodle.ui.screens.ActivityScreen
import io.github.csps0.bettermoodle.ui.screens.AllGradesScreen
import io.github.csps0.bettermoodle.ui.screens.CalendarScreen
import io.github.csps0.bettermoodle.ui.screens.CourseScreen
import io.github.csps0.bettermoodle.ui.screens.CoursesScreen
import io.github.csps0.bettermoodle.ui.screens.DeveloperScreen
import io.github.csps0.bettermoodle.ui.screens.DiscussionScreen
import io.github.csps0.bettermoodle.ui.screens.DownloadsScreen
import io.github.csps0.bettermoodle.ui.screens.HomeScreen
import io.github.csps0.bettermoodle.ui.screens.NotificationsScreen
import io.github.csps0.bettermoodle.ui.screens.ProfileScreen
import io.github.csps0.bettermoodle.ui.screens.SignInScreen
import io.github.csps0.bettermoodle.ui.screens.TasksScreen
import io.github.csps0.bettermoodle.ui.screens.webRoute
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

private class Tab(val route: String, val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab("home", "Kezdőlap", Icons.Home), Tab("calendar", "Naptár", Icons.Calendar), Tab("tasks", "Feladatok", Icons.Assign),
    Tab("courses", "Kurzusok", Icons.Book), Tab("profile", "Profil", Icons.User),
)

@Composable
fun BetterMoodleUi(app: AppState) = BmTheme(app.theme, app.look) {
    SystemBars(app)
    CompositionLocalProvider(LocalApp provides app) {
        val session = app.session
        // A new account gets a new shell: no screen of the previous one survives in the back stack.
        if (session == null) SignInScreen() else key(session.site, session.userId) { Shell(app) }
    }
}

@Composable
private fun SystemBars(app: AppState) {
    val activity = LocalActivity.current ?: return
    val dark = Bm.colors.dark
    // Every screen but the sign-in opens with the dark band, in the light theme too. The original look has no band.
    val onCanvas = (app.session == null || Bm.original) && !dark
    val full = app.fullscreen
    LaunchedEffect(dark, onCanvas, full) {
        val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        bars.isAppearanceLightStatusBars = onCanvas
        bars.isAppearanceLightNavigationBars = !dark
        bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (full) bars.hide(WindowInsetsCompat.Type.systemBars()) else bars.show(WindowInsetsCompat.Type.systemBars())
        activity.requestedOrientation = if (full) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }
}

@Composable
private fun Shell(app: AppState) {
    val controller = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val activity = LocalActivity.current
    val nav = remember(controller) { AppNav(app, controller, activity, snackbar, scope) }
    val entry by controller.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val session = app.session ?: return

    CompositionLocalProvider(LocalNav provides nav) {
        // The names from the last time, so that the covers are right before Moodle answers.
        LaunchedEffect(Unit) { app.repo.saved(Queries.courses(session))?.let { app.learnNames(Parse.courses(it.data)) } }
        // Loaded here so the bell on the first tab can show how many are unread.
        val notifications = if (session.has("message_popup_get_popup_notifications")) {
            rememberLoaded(remember(session.userId) { Queries.notifications(session) }, Parse::notifications)
        } else null
        val unread = notifications?.data.orEmpty().count { !it.read }

        val line = Bm.colors.line
        Scaffold(
            containerColor = Bm.colors.canvas,
            contentWindowInsets = WindowInsets(0),
            snackbarHost = { SnackbarHost(snackbar, Modifier.navigationBarsPadding()) },
            bottomBar = {
                if (tabs.any { it.route == route }) NavigationBar(
                    Modifier.drawBehind { drawRect(line, size = Size(size.width, 1.dp.toPx())) }.padding(top = 1.dp), Bm.colors.surface, tonalElevation = 0.dp,
                ) {
                    // Five names share the width: they grow with the phone's text size only as far as they fit.
                    val tabText = Bm.type.labelSmall.fontSize * (minOf(LocalDensity.current.fontScale, 1.15f) / LocalDensity.current.fontScale)
                    for (tab in tabs) NavigationBarItem(
                        selected = route == tab.route,
                        onClick = {
                            controller.navigate(tab.route) {
                                popUpTo(controller.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(tab.icon, null, Modifier.size(if (Bm.original) 23.dp else 24.dp)) },
                        label = { Text(tab.label, style = Bm.type.labelSmall, fontSize = tabText, fontWeight = if (route == tab.route) FontWeight.SemiBold else null, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Bm.colors.accent, selectedTextColor = if (Bm.original) Bm.colors.text else Bm.colors.accent, indicatorColor = Color.Transparent,
                            unselectedIconColor = Bm.colors.muted, unselectedTextColor = Bm.colors.muted,
                        ),
                    )
                }
            },
        ) { padding ->
            val tab = @Composable { content: @Composable () -> Unit ->
                // The dark band goes on behind the phone's own status bar.
                Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).background(Bm.colors.shell).statusBarsPadding().background(Bm.colors.canvas)) { content() }
            }
            val page = @Composable { content: @Composable () -> Unit ->
                Box(Modifier.fillMaxSize().background(Bm.colors.canvas).then(if (app.fullscreen) Modifier else Modifier.navigationBarsPadding().imePadding())) { content() }
            }
            NavHost(controller, "home", Modifier.fillMaxSize()) {
                composable("home") { tab { HomeScreen(unread.takeIf { notifications != null }) } }
                composable("calendar") { tab { CalendarScreen() } }
                composable("tasks") { tab { TasksScreen() } }
                composable("courses") { tab { CoursesScreen() } }
                composable("notifications") { page { notifications?.let { NotificationsScreen(it) } } }
                composable("profile") { tab { ProfileScreen() } }
                composable("course/{id}?tab={tab}", listOf(long("id"), navArgument("tab") { type = NavType.IntType; defaultValue = 0 })) {
                    page { CourseScreen(it.arguments!!.getLong("id"), it.arguments!!.getInt("tab")) }
                }
                composable("module/{course}/{id}", listOf(long("course"), long("id"))) {
                    page { ActivityScreen(it.arguments!!.getLong("course"), it.arguments!!.getLong("id")) }
                }
                composable("discussion/{id}", listOf(long("id"))) { page { DiscussionScreen(it.arguments!!.getLong("id")) } }
                composable("web?url={url}&title={title}") {
                    page { WebScreen(it.arguments?.getString("url").orEmpty(), it.arguments?.getString("title").orEmpty()) }
                }
                composable("html/{page}") {
                    val kept = app.pages[it.arguments?.getString("page")?.toIntOrNull()]
                    // Android closed the app in the meantime: go back to where the page was opened from.
                    if (kept == null) LaunchedEffect(Unit) { controller.popBackStack() }
                    else page { Screen(kept.first) { HtmlView(kept.second) } }
                }
                composable("grades") { page { AllGradesScreen() } }
                composable("downloads") { page { DownloadsScreen() } }
                composable("developer") { page { DeveloperScreen() } }
            }
        }
    }
}

private fun long(name: String) = navArgument(name) { type = NavType.LongType }

private class AppNav(
    private val app: AppState, private val controller: NavHostController, private val activity: Activity?,
    private val snackbar: SnackbarHostState, private val scope: CoroutineScope,
) : Nav {
    override fun go(route: String) = controller.navigate(route) { launchSingleTop = false }

    override fun back() {
        controller.popBackStack()
    }

    override fun link(url: String) {
        val site = app.session?.site ?: return
        val path = Site.pathOn(site, url)
        val id = Site.query(url, "id")?.toLongOrNull()
        val discussion = Site.query(url, "d")?.toLongOrNull()
        when {
            path == null -> external(url)
            path == "/course/view.php" && id != null -> go("course/$id")
            path == "/mod/forum/discuss.php" && discussion != null -> go("discussion/$discussion")
            path.startsWith("/mod/") && path.endsWith("/view.php") && id != null -> go("module/0/$id")
            else -> go(webRoute(url, ""))
        }
    }

    override fun external(url: String) {
        val uri = Uri.parse(url)
        // Page content decides these addresses, so only kinds that cannot reach into other apps.
        if (uri.scheme?.lowercase() !in setOf("https", "http", "mailto", "tel")) return message("Ezt a hivatkozást nem lehet megnyitni.")
        start(Intent(Intent.ACTION_VIEW, uri), "Nincs alkalmazás a hivatkozás megnyitásához.")
    }

    override fun openDownload(item: Downloads.Item) {
        val uri = app.downloads.uri(item) ?: return message("A fájl már nincs a telefonon. Töltsd le újra.").also { app.downloads.remove(item.key) }
        start(
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, app.downloads.mime(item)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),
            "Nincs alkalmazás ehhez a fájltípushoz. A fájl a Letöltések mappában van.",
        )
    }

    override fun message(text: String) {
        scope.launch {
            snackbar.currentSnackbarData?.dismiss()
            snackbar.showSnackbar(text)
        }
    }

    private fun start(intent: Intent, otherwise: String) = try {
        activity?.startActivity(intent) ?: Unit
    } catch (e: ActivityNotFoundException) {
        message(otherwise)
    }
}
