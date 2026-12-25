package io.github.csps0.bettermoodle.ui

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.graphics.Bitmap
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Site
import io.github.csps0.bettermoodle.core.tr
import kotlinx.coroutines.launch
import java.io.ByteArrayInputStream

/** Without this, Android closes the whole app when a page's process crashes or runs out of memory. */
private open class PageClient : WebViewClient() {
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        (view.parent as? ViewGroup)?.removeView(view)
        return true
    }
}

private fun WebView.basics(dark: Boolean) {
    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    settings.apply {
        allowFileAccess = false
        allowContentAccess = false
        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        setSupportZoom(true)
        builtInZoomControls = true
        displayZoomControls = false
        if (dark && WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(this, true)
        }
    }
}

/**
 * The Moodle website, for activities that have no screen of their own (quizzes, workshops, ...).
 * When the site asks for a sign-in, the app's own sign-in is used once.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebScreen(url: String, title: String) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val site = app.session?.site ?: return
    // Checked here, so no way of reaching this screen can show another site as if it were Moodle.
    if (Site.pathOn(site, url) == null) return Screen(title.ifEmpty { "Moodle" }) {
        Empty(tr("Ez az oldal nem a Moodle-oldalad része"), tr("A böngészőben megnyithatod."), tr("Megnyitás a böngészőben")) { nav.external(url) }
    }
    val dark = Bm.colors.dark
    val canvas = Bm.colors.canvas.toArgb()
    var progress by remember { mutableIntStateOf(0) }
    var canGoBack by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf<String?>(null) }
    var web by remember { mutableStateOf<WebView?>(null) }
    var fullView by remember { mutableStateOf<View?>(null) }
    var pending by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        pending?.onReceiveValue(uris.toTypedArray().ifEmpty { null })
        pending = null
    }

    BackHandler(canGoBack && fullView == null) { web?.goBack() }
    DisposableEffect(Unit) {
        onDispose {
            app.fullscreen = false
            CookieManager.getInstance().flush()
        }
    }

    val pane: @Composable () -> Unit = {
        Box(Modifier.fillMaxSize()) {
            AndroidView(modifier = Modifier.fillMaxSize(), onRelease = { it.destroy() }, factory = { context ->
                WebView(context).apply {
                    basics(dark)
                    setBackgroundColor(canvas)
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true) // embedded players and school sign-ins
                    var signedIn = false
                    var arriving = false
                    webViewClient = object : PageClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                            val target = request.url.toString()
                            if (!request.isForMainFrame) return false
                            if (request.url.scheme != "https") {
                                nav.external(target)
                                return true
                            }
                            // Redirects and scripts stay here so school sign-in pages work; a tapped link that
                            // leaves the site opens outside.
                            if (Site.pathOn(site, target) != null || request.isRedirect || !request.hasGesture()) return false
                            nav.external(target)
                            return true
                        }

                        override fun onPageStarted(view: WebView, address: String, icon: Bitmap?) {
                            failed = null
                            if (signedIn || Site.pathOn(site, address) != "/login/index.php") return
                            signedIn = true
                            arriving = true
                            view.stopLoading()
                            scope.launch { view.loadUrl(app.signedInUrl(url) ?: address) }
                        }

                        override fun onPageCommitVisible(view: WebView, address: String) = tidy(view, address)

                        override fun onPageFinished(view: WebView, address: String) {
                            tidy(view, address)
                            // Back must leave this screen, not return to the sign-in page it came through.
                            val path = Site.pathOn(site, address)
                            if (arriving && path != null && !path.startsWith("/login/") && !path.startsWith("/admin/tool/mobile/")) {
                                arriving = false
                                view.clearHistory()
                                canGoBack = false
                            }
                        }

                        // The app has its own title bar and navigation; the website's would double them.
                        private fun tidy(view: WebView, address: String) {
                            if (Site.pathOn(site, address) == null) return
                            view.evaluateJavascript(
                                "(function(){if(document.getElementById('bm-app'))return;var s=document.createElement('style');s.id='bm-app';" +
                                    "s.textContent='nav.navbar.fixed-top,#page-footer,.drawer-toggles,.drawer,.breadcrumb,.secondary-navigation{display:none!important}" +
                                    "#page{margin-top:0!important;padding-left:0!important;padding-right:0!important}';document.documentElement.appendChild(s)})()", null,
                            )
                        }

                        override fun doUpdateVisitedHistory(view: WebView, address: String?, reload: Boolean) {
                            canGoBack = view.canGoBack()
                        }

                        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                            // A link that becomes a download aborts its page load; that is not a failure.
                            if (request.isForMainFrame && "ERR_ABORTED" !in error.description) failed = request.url.toString()
                        }
                    }
                    webChromeClient = object : WebChromeClient() {
                        private var callback: CustomViewCallback? = null

                        override fun onProgressChanged(view: WebView, value: Int) {
                            progress = value
                        }

                        override fun onShowFileChooser(view: WebView, result: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                            pending?.onReceiveValue(null)
                            pending = result
                            return try {
                                pick.launch("*/*")
                                true
                            } catch (e: ActivityNotFoundException) {
                                pending = null
                                false
                            }
                        }

                        override fun onShowCustomView(view: View, done: CustomViewCallback) {
                            callback = done
                            fullView = view
                            app.fullscreen = true
                        }

                        override fun onHideCustomView() {
                            fullView = null
                            app.fullscreen = false
                            callback?.onCustomViewHidden()
                            callback = null
                        }
                    }
                    setDownloadListener { address, agent, disposition, mime, size ->
                        if (!URLUtil.isNetworkUrl(address)) return@setDownloadListener
                        val name = URLUtil.guessFileName(address, disposition, mime)
                        val cookie = CookieManager.getInstance().getCookie(address)
                        app.downloads.start(address, address, name, mime.orEmpty(), size, listOfNotNull(cookie?.let { "Cookie" to it }, "User-Agent" to agent).toMap())
                        nav.message(tr("Letöltés: {1}", name))
                    }
                    loadUrl(url)
                    web = this
                }
            })
            if (progress in 1..99) LinearProgressIndicator({ progress / 100f }, Modifier.fillMaxWidth())
            failed?.let { address ->
                Box(Modifier.fillMaxSize().background(Bm.colors.canvas)) {
                    Empty(tr("Az oldal nem tölthető be"), tr("Ellenőrizd az internetkapcsolatot."), tr("Újra")) { failed = null; web?.loadUrl(address) }
                }
            }
        }
    }

    Box(Modifier.fillMaxSize()) {
        Screen(title.ifEmpty { app.session?.siteName ?: "Moodle" }, actions = {
            IconAction(Icons.External, tr("Megnyitás a böngészőben")) { nav.external(web?.url ?: url) }
        }) { pane() }
        fullView?.let { view ->
            BackHandler { (web?.webChromeClient)?.onHideCustomView() }
            AndroidView({ c -> FrameLayout(c).apply { setBackgroundColor(android.graphics.Color.BLACK) } }, Modifier.fillMaxSize(), update = {
                if (view.parent !== it) {
                    (view.parent as? ViewGroup)?.removeView(view)
                    it.addView(view)
                }
            }, onRelease = { it.removeAllViews() })
        }
    }
}

/**
 * Teacher-written HTML with its pictures and tables. Scripts stay off, and files of the site are
 * fetched by the app, so the page itself never sees the access token. The page's policy also stops
 * forms: sending one would open its address here, past the link handling below.
 */
@Composable
fun HtmlView(html: String, modifier: Modifier = Modifier) {
    val app = LocalApp.current
    val nav = LocalNav.current
    val c = Bm.colors
    fun css(color: androidx.compose.ui.graphics.Color) = "#%06X".format(color.toArgb() and 0xFFFFFF)
    val page = remember(html, c) {
        """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src https: data:;media-src https:;style-src 'unsafe-inline';form-action 'none';base-uri 'none'">
        <style>:root{color-scheme:${if (c.dark) "dark" else "light"}}
        body{margin:0;padding:8px 20px 40px;background:${css(c.canvas)};color:${css(c.text)};font:16px/1.55 sans-serif;overflow-wrap:break-word}
        body *{color:inherit!important;background-color:transparent!important;max-width:100%}
        a{color:${css(c.accent)}!important}img,video{height:auto;border-radius:4px}audio{width:100%}
        table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid ${css(if (c.dark) c.hover else c.lineStrong)};padding:6px 10px;text-align:left}
        pre{overflow-x:auto}</style><body>${Html.framesToLinks(html)}</body>"""
    }
    AndroidView(
        modifier = modifier.fillMaxSize(), onRelease = { it.destroy() },
        factory = { context ->
            WebView(context).apply {
                basics(false)
                setBackgroundColor(c.canvas.toArgb())
                settings.javaScriptEnabled = false
                webViewClient = object : PageClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        nav.link(request.url.toString())
                        return true
                    }

                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                        val address = request.url.toString()
                        if (app.session == null || app.api.fileUrl(address) == null) return null
                        return try {
                            val file = app.api.openFile(address)
                            WebResourceResponse(file.type?.substringBefore(';'), null, file.stream)
                        } catch (e: MoodleException) {
                            WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                        }
                    }
                }
            }
        },
        update = {
            if (it.tag != page) {
                it.tag = page
                it.loadDataWithBaseURL(app.session?.site?.plus("/"), page, "text/html", "utf-8", null)
            }
        },
    )
}

/** A Drive, YouTube or Vimeo player on its own page. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun EmbedView(src: String, modifier: Modifier = Modifier) {
    val app = LocalApp.current
    val nav = LocalNav.current
    AndroidView(modifier = modifier, onRelease = { it.destroy() }, factory = { context ->
        WebView(context).apply {
            basics(false)
            setBackgroundColor(android.graphics.Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webViewClient = object : PageClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (!request.isForMainFrame) return false
                    nav.external(request.url.toString())
                    return true
                }
            }
            webChromeClient = WebChromeClient()
            // The players refuse to run without a page around them that says where it is from.
            // On a phone held sideways the Drive player scatters its controls over the picture; told that
            // it has a 1280 px wide window, it lines them up at the bottom.
            loadDataWithBaseURL(
                app.session?.site?.plus("/"),
                """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000;overflow:hidden}</style>
                <iframe src="${Html.escape(src)}" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>
                <script>(onresize=function(){var s=document.querySelector('iframe').style,k=innerWidth/1280,wide=innerWidth>=600&&innerWidth>innerHeight&&k<1;
                s.width=wide?'1280px':'';s.height=wide?innerHeight/k+'px':'';s.transformOrigin='0 0';s.transform=wide?'scale('+k+')':''})()</script>""",
                "text/html", "utf-8", null,
            )
        }
    })
}
