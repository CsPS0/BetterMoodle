package io.github.csps0.bettermoodle.data

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.csps0.bettermoodle.core.ApkMeta
import io.github.csps0.bettermoodle.core.DownloadResult
import io.github.csps0.bettermoodle.core.UpdateCheck
import io.github.csps0.bettermoodle.core.UpdateProblem
import io.github.csps0.bettermoodle.core.tr
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.coroutineContext

/** UI state for the in-app update card. */
sealed class UpdateUi {
    data object Idle : UpdateUi()
    data object NeedPermission : UpdateUi()
    data object Checking : UpdateUi()
    data class Downloading(val progress: Float?, val downloaded: Long, val total: Long) : UpdateUi()
    data object Verifying : UpdateUi()
    data class Installing(val confirm: Intent? = null) : UpdateUi()
    data class Failed(val problem: UpdateProblem) : UpdateUi()
}

fun UpdateProblem.message(): String = when (this) {
    UpdateProblem.NoAnswer -> tr("Nem sikerült elérni a frissítést. Ellenőrizd a kapcsolatot.")
    UpdateProblem.NoAsset -> tr("Ebben a kiadásban nincs Android-csomag.")
    UpdateProblem.BadUrl -> tr("A letöltési cím nem biztonságos, ezért a frissítés leállt.")
    UpdateProblem.DownloadBroken -> tr("A letöltés megszakadt. Próbáld újra.")
    UpdateProblem.NoHash -> tr("A kiadáshoz nem tartozik ellenőrző összeg, ezért nem telepíthető.")
    UpdateProblem.WrongHash -> tr("A letöltött fájl sérült vagy megváltozott, ezért nem telepíthető.")
    UpdateProblem.WrongAppId -> tr("A letöltött csomag egy másik alkalmazáshoz tartozik.")
    UpdateProblem.NotNewer -> tr("A letöltött változat nem újabb a telepítettnél.")
    UpdateProblem.WrongSigner -> tr("A csomag aláírása nem egyezik a telepített alkalmazáséval.")
    UpdateProblem.UnreadableSigner -> tr("A csomag aláírását nem sikerült ellenőrizni.")
    UpdateProblem.InstallAborted -> tr("A telepítést megszakítottad.")
    UpdateProblem.InstallStorage -> tr("Nincs elég szabad hely a frissítéshez.")
    UpdateProblem.InstallFailed -> tr("A telepítés nem sikerült.")
}

/** Reads package id, versionCode and signing certificates for the installed app and for a downloaded APK. */
object ApkInspect {
    fun installed(context: Context): ApkMeta? = runCatching {
        toMeta(installedInfo(context.packageManager, context.packageName))
    }.getOrNull()

    fun archive(context: Context, file: File): ApkMeta? = runCatching {
        val info = archiveInfo(context.packageManager, file.absolutePath) ?: return null
        toMeta(info)
    }.getOrNull()

    internal fun toMeta(info: PackageInfo): ApkMeta? {
        val pkg = info.packageName?.takeIf { it.isNotEmpty() } ?: return null
        return ApkMeta(pkg, info.longVersionCode, signerDigests(info))
    }

    @Suppress("DEPRECATION")
    internal fun signerDigests(info: PackageInfo): Set<String> {
        val fromSigningInfo = info.signingInfo?.let { si ->
            si.apkContentsSigners?.takeIf { it.isNotEmpty() }
                ?: si.signingCertificateHistory?.takeLast(1)?.toTypedArray()
        }
        val raw = fromSigningInfo?.takeIf { it.isNotEmpty() } ?: info.signatures
        return raw.orEmpty().map { UpdateCheck.sha256Hex(it.toByteArray()) }.toSet()
    }

    @Suppress("DEPRECATION")
    private fun archiveInfo(pm: PackageManager, path: String): PackageInfo? {
        val flags = PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_SIGNATURES
        return if (Build.VERSION.SDK_INT >= 33) pm.getPackageArchiveInfo(path, PackageManager.PackageInfoFlags.of(flags.toLong()))
        else pm.getPackageArchiveInfo(path, flags)
    }

    @Suppress("DEPRECATION")
    private fun installedInfo(pm: PackageManager, packageName: String): PackageInfo {
        val flags = PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_SIGNATURES
        return if (Build.VERSION.SDK_INT >= 33) pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
        else pm.getPackageInfo(packageName, flags)
    }
}

/** Small seam around Android's PackageInstaller so update flows can be tested without a phone. */
interface ApkInstaller {
    fun canInstall(): Boolean
    fun abandonStale()
    fun install(apkFile: File, onSession: (Int) -> Unit)
}

class AndroidApkInstaller(private val context: Context) : ApkInstaller {
    override fun canInstall(): Boolean = runCatching {
        context.packageManager.canRequestPackageInstalls()
    }.getOrDefault(false)

    override fun abandonStale() {
        runCatching {
            val installer = context.packageManager.packageInstaller
            for (info in installer.mySessions) {
                runCatching { installer.abandonSession(info.sessionId) }
            }
        }
    }

    override fun install(apkFile: File, onSession: (Int) -> Unit) {
        val installer = context.packageManager.packageInstaller
        val length = apkFile.length()
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            setSize(length)
        }
        val sessionId = installer.createSession(params)
        var committed = false
        try {
            installer.openSession(sessionId).use { session ->
                session.openWrite(UpdateCheck.APK_NAME, 0, length).use { out ->
                    apkFile.inputStream().use { input -> input.copyTo(out) }
                    session.fsync(out)
                }
                val intent = Intent(context, UpdateReceiver::class.java).apply {
                    action = UpdateReceiver.ACTION
                    putExtra(UpdateReceiver.EXTRA_SESSION, sessionId)
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                val pending = PendingIntent.getBroadcast(context, sessionId, intent, flags)
                onSession(sessionId)
                session.commit(pending.intentSender)
                committed = true
            }
        } finally {
            if (!committed) runCatching { installer.abandonSession(sessionId) }
        }
    }
}

/**
 * Runs an in-app update: checks permission, downloads into private cache (cacheDir/update/),
 * verifies SHA-256 + package id + versionCode + signers, and installs via PackageInstaller.
 */
class Updater(
    private val context: Context,
    private val scope: CoroutineScope,
    private val installer: ApkInstaller = AndroidApkInstaller(context),
    private val installedMeta: () -> ApkMeta? = { ApkInspect.installed(context) },
    private val inspectApk: (File) -> ApkMeta? = { ApkInspect.archive(context, it) },
    private val address: () -> String = { Updates.address },
    private val updateDir: File = File(context.cacheDir, "update"),
) {
    var state by mutableStateOf<UpdateUi>(UpdateUi.Idle)
        private set

    var size by mutableLongStateOf(Updates.knownSize(context))
        private set

    private var job: Job? = null
    private var runId = 0L
    private val cancelled = AtomicBoolean(false)
    private val activeConn = AtomicReference<HttpURLConnection?>(null)
    @Volatile private var activeSession = -1
    private val ioLock = Mutex()

    fun syncSize(bytes: Long) {
        if (bytes > 0L) size = bytes
    }

    /** Deletes leftover update files and abandons stale installer sessions on app start. */
    fun cleanUpAtStart() {
        scope.launch(Dispatchers.IO) {
            ioLock.withLock {
                if (state is UpdateUi.Idle) {
                    updateDir.deleteRecursively()
                    installer.abandonStale()
                }
            }
        }
    }

    fun start() {
        if (state is UpdateUi.Checking || state is UpdateUi.Downloading || state is UpdateUi.Verifying || state is UpdateUi.Installing) return
        if (!installer.canInstall()) {
            state = UpdateUi.NeedPermission
            return
        }
        val myRun = ++runId
        cancelled.set(false)
        activeSession = -1
        active = this
        state = UpdateUi.Checking
        job?.cancel()
        job = scope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    val scopeJob = coroutineContext[Job]
                    ioLock.withLock {
                        updateDir.deleteRecursively()
                        installer.abandonStale()
                        var lastReport = 0L
                        UpdateCheck.fetchAndVerify(
                            apiAddress = address(),
                            dir = updateDir,
                            installed = installedMeta,
                            inspectApk = inspectApk,
                            onRelease = { info ->
                                val s = info.apk?.size ?: 0L
                                if (s > 0L) scope.launch(Dispatchers.Main.immediate) { if (runId == myRun) size = s }
                            },
                            onProgress = { downloaded, total ->
                                val now = System.currentTimeMillis()
                                if (downloaded == 0L || now - lastReport >= 100L || (total > 0L && downloaded >= total)) {
                                    lastReport = now
                                    val p = if (total > 0L) (downloaded.toFloat() / total).coerceIn(0f, 1f) else null
                                    scope.launch(Dispatchers.Main.immediate) {
                                        if (runId == myRun && !cancelled.get()) state = UpdateUi.Downloading(p, downloaded, total)
                                    }
                                }
                            },
                            onVerifying = {
                                scope.launch(Dispatchers.Main.immediate) {
                                    if (runId == myRun && !cancelled.get()) state = UpdateUi.Verifying
                                }
                            },
                            cancelled = { cancelled.get() || scopeJob?.isActive == false },
                            onConnection = { activeConn.set(it) },
                        )
                    }
                }
                if (runId != myRun) return@launch
                when (result) {
                    is DownloadResult.Refused -> state = UpdateUi.Failed(result.problem)
                    is DownloadResult.Ready -> {
                        if (!installer.canInstall()) {
                            withContext(Dispatchers.IO) { ioLock.withLock { updateDir.deleteRecursively() } }
                            state = UpdateUi.NeedPermission
                            return@launch
                        }
                        state = UpdateUi.Installing()
                        try {
                            withContext(Dispatchers.IO) {
                                ioLock.withLock {
                                    try {
                                        installer.install(result.file) { sid -> activeSession = sid }
                                    } finally {
                                        updateDir.deleteRecursively()
                                    }
                                }
                            }
                        } catch (e: CancellationException) {
                            throw e
                        } catch (_: Exception) {
                            if (runId == myRun) {
                                activeSession = -1
                                state = UpdateUi.Failed(UpdateProblem.InstallFailed)
                            }
                        }
                    }
                }
            } catch (_: CancellationException) {
                withContext(NonCancellable + Dispatchers.IO) {
                    ioLock.withLock { updateDir.deleteRecursively() }
                }
                if (runId == myRun) state = UpdateUi.Idle
            } finally {
                activeConn.set(null)
            }
        }
    }

    /** Continues automatically when the user returns from Settings with install permission granted. */
    fun onResume() {
        if (state is UpdateUi.NeedPermission && installer.canInstall()) start()
    }

    fun cancel() {
        runId++
        cancelled.set(true)
        job?.cancel()
        job = null
        val conn = activeConn.getAndSet(null)
        activeSession = -1
        state = UpdateUi.Idle
        scope.launch(Dispatchers.IO) {
            runCatching { conn?.disconnect() }
            ioLock.withLock {
                updateDir.deleteRecursively()
                installer.abandonStale() // also one that was handed over while this was waiting
            }
        }
    }

    fun consumeConfirm() {
        val current = state as? UpdateUi.Installing ?: return
        if (current.confirm != null) state = UpdateUi.Installing(null)
    }

    fun confirmFailed() {
        activeSession = -1
        state = UpdateUi.Failed(UpdateProblem.InstallFailed)
    }

    internal fun onInstallResult(sessionId: Int, status: Int, confirm: Intent?) {
        scope.launch(Dispatchers.Main.immediate) {
            if (state is UpdateUi.Idle) return@launch // cancelled
            if (activeSession >= 0 && sessionId >= 0 && sessionId != activeSession) return@launch
            when (status) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    if (confirm != null) {
                        state = UpdateUi.Installing(confirm)
                    } else {
                        activeSession = -1
                        state = UpdateUi.Failed(UpdateProblem.InstallFailed)
                    }
                }
                PackageInstaller.STATUS_SUCCESS -> {
                    activeSession = -1
                    state = UpdateUi.Idle
                }
                PackageInstaller.STATUS_FAILURE_ABORTED -> {
                    activeSession = -1
                    state = UpdateUi.Failed(UpdateProblem.InstallAborted)
                }
                PackageInstaller.STATUS_FAILURE_STORAGE -> {
                    activeSession = -1
                    state = UpdateUi.Failed(UpdateProblem.InstallStorage)
                }
                else -> {
                    activeSession = -1
                    state = UpdateUi.Failed(UpdateProblem.InstallFailed)
                }
            }
        }
    }

    companion object {
        @Volatile internal var active: Updater? = null
    }
}

/** Receives the PackageInstaller session result (not exported; reached via an explicit mutable PendingIntent). */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, intent.getIntExtra(EXTRA_SESSION, -1))
        val confirm = if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_INTENT)
        }
        Updater.active?.onInstallResult(sessionId, status, confirm)
    }

    companion object {
        const val ACTION = "io.github.csps0.bettermoodle.INSTALL_RESULT"
        const val EXTRA_SESSION = "session_id"
    }
}
