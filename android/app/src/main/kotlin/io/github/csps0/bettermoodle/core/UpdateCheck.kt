package io.github.csps0.bettermoodle.core

import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.security.MessageDigest

/** One file attached to a GitHub release. */
data class ReleaseAsset(
    val name: String,
    val url: String,
    val size: Long,
    val digest: String?,
)

/** What the app needs from GitHub's latest-release JSON. */
data class ReleaseInfo(
    val version: String,
    val apk: ReleaseAsset?,
    val sums: ReleaseAsset?,
)

/** The identity of an installed app or a downloaded APK. */
data class ApkMeta(
    val packageName: String,
    val versionCode: Long,
    val signerDigests: Set<String>,
)

/** Why an in-app update could not go through. */
enum class UpdateProblem {
    NoAnswer,
    NoAsset,
    BadUrl,
    DownloadBroken,
    NoHash,
    WrongHash,
    WrongAppId,
    NotNewer,
    WrongSigner,
    UnreadableSigner,
    InstallAborted,
    InstallStorage,
    InstallFailed,
}

sealed class DownloadResult {
    data class Ready(val file: File, val version: String, val size: Long) : DownloadResult()
    data class Refused(val problem: UpdateProblem) : DownloadResult()
}

/**
 * Pure release parsing, URL checks, download and APK verification for in-app updates.
 * Android-specific calls stay behind small lambdas so every refusal can be tested without a phone.
 */
object UpdateCheck {
    const val APK_NAME = "BetterMoodle-android.apk"
    const val SUMS_NAME = "SHA256SUMS.txt"

    private const val MAX_TEXT_BYTES = 1024 * 1024
    private const val MAX_REDIRECTS = 5
    private val HEX_64 = Regex("^[0-9a-f]{64}$")
    private val SUM_LINE = Regex("^([0-9a-fA-F]{64})\\s+\\*?(.+)$")

    private class BadUrlException : IOException("Disallowed URL")

    /** Picks the exact APK asset (never .idsig or ZIPs) and SHA256SUMS.txt if present. */
    fun parseRelease(json: JSONObject): ReleaseInfo? {
        val version = Version.of(json.optString("tag_name")) ?: return null
        val assets = json.optJSONArray("assets")
        var apk: ReleaseAsset? = null
        var sums: ReleaseAsset? = null
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val item = assets.optJSONObject(i) ?: continue
                val name = item.optString("name")
                if (name != APK_NAME && name != SUMS_NAME) continue
                val url = item.optString("browser_download_url")
                val size = item.optLong("size", 0L).coerceAtLeast(0L)
                val digest = if (item.isNull("digest")) null else item.optString("digest").takeIf { it.isNotBlank() }
                val asset = ReleaseAsset(name, url, size, digest)
                if (name == APK_NAME && apk == null) apk = asset
                if (name == SUMS_NAME && sums == null) sums = asset
            }
        }
        return ReleaseInfo(version, apk, sums)
    }

    /** Reads GitHub's asset digest ("sha256:<hex>") into a lowercase 64-char hex string, or null. */
    fun parseDigest(raw: String?): String? {
        val trimmed = raw?.trim() ?: return null
        if (!trimmed.startsWith("sha256:", ignoreCase = true)) return null
        val hex = trimmed.substring(7).trim().lowercase()
        return hex.takeIf { HEX_64.matches(it) }
    }

    /** Reads the SHA-256 line for [fileName] from a SHA256SUMS.txt body, or null if absent. */
    fun parseSha256Sums(text: String, fileName: String = APK_NAME): String? {
        for (line in text.lineSequence()) {
            val match = SUM_LINE.matchEntire(line.trim()) ?: continue
            val name = match.groupValues[2].trim().removePrefix("./")
            if (name == fileName) return match.groupValues[1].lowercase()
        }
        return null
    }

    /**
     * Accepts only https URLs, or URLs with the exact same scheme, host and port as [apiAddress] (for local tests).
     * Never accepts userinfo, missing hosts, or other schemes.
     */
    fun isAllowedUrl(url: String, apiAddress: String): Boolean {
        val target = runCatching { URI(url) }.getOrNull() ?: return false
        val scheme = target.scheme?.lowercase() ?: return false
        val host = target.host?.takeIf { it.isNotEmpty() } ?: return false
        if (target.userInfo != null) return false
        if (scheme == "https") return true
        val base = runCatching { URI(apiAddress) }.getOrNull() ?: return false
        val baseScheme = base.scheme?.lowercase() ?: return false
        val baseHost = base.host?.takeIf { it.isNotEmpty() } ?: return false
        if (scheme != baseScheme || !host.equals(baseHost, ignoreCase = true)) return false
        return effectivePort(target, scheme) == effectivePort(base, baseScheme)
    }

    private fun effectivePort(uri: URI, scheme: String): Int =
        if (uri.port != -1) uri.port else when (scheme) { "https" -> 443; "http" -> 80; else -> -1 }

    fun sha256Hex(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    fun sha256File(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(16_384)
        file.inputStream().use { input ->
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                digest.update(buffer, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    /**
     * Checks hash, application id, versionCode and signing certificates before an APK may be installed.
     * Returns null when every check passes, or the [UpdateProblem] describing the refusal.
     */
    fun verifyApk(file: File, expectedSha256: String?, installed: ApkMeta?, apk: ApkMeta?): UpdateProblem? {
        val want = expectedSha256?.trim()?.lowercase()?.takeIf { HEX_64.matches(it) } ?: return UpdateProblem.NoHash
        if (!file.isFile) return UpdateProblem.DownloadBroken
        val actual = runCatching { sha256File(file) }.getOrNull() ?: return UpdateProblem.DownloadBroken
        if (!MessageDigest.isEqual(want.toByteArray(), actual.toByteArray())) return UpdateProblem.WrongHash
        if (installed == null || installed.signerDigests.isEmpty()) return UpdateProblem.UnreadableSigner
        if (apk == null) return UpdateProblem.UnreadableSigner
        if (apk.packageName != installed.packageName) return UpdateProblem.WrongAppId
        if (apk.versionCode <= installed.versionCode) return UpdateProblem.NotNewer
        if (apk.signerDigests.isEmpty()) return UpdateProblem.UnreadableSigner
        if (apk.signerDigests != installed.signerDigests) return UpdateProblem.WrongSigner
        return null
    }

    /**
     * Fetches the latest-release JSON from [apiAddress], picks [APK_NAME], resolves its SHA-256 hash,
     * downloads the APK into [dir], and verifies it. Any file written to [dir] is deleted on refusal or cancellation.
     */
    fun fetchAndVerify(
        apiAddress: String,
        dir: File,
        installed: () -> ApkMeta?,
        inspectApk: (File) -> ApkMeta?,
        onRelease: (ReleaseInfo) -> Unit = {},
        onProgress: (downloaded: Long, total: Long) -> Unit = { _, _ -> },
        onVerifying: () -> Unit = {},
        cancelled: () -> Boolean = { false },
        onConnection: (HttpURLConnection?) -> Unit = {},
        timeoutMs: Int = 15_000,
    ): DownloadResult {
        dir.deleteRecursively()
        if (cancelled()) throw CancellationException("Cancelled")

        val release = try {
            val body = fetchText(apiAddress, apiAddress, "application/vnd.github+json", timeoutMs, cancelled, onConnection)
                ?: return DownloadResult.Refused(UpdateProblem.NoAnswer)
            parseRelease(JSONObject(body)) ?: return DownloadResult.Refused(UpdateProblem.NoAnswer)
        } catch (e: CancellationException) {
            throw e
        } catch (_: BadUrlException) {
            return DownloadResult.Refused(UpdateProblem.BadUrl)
        } catch (_: Exception) {
            if (cancelled()) throw CancellationException("Cancelled")
            return DownloadResult.Refused(UpdateProblem.NoAnswer)
        }
        onRelease(release)

        val apk = release.apk ?: return DownloadResult.Refused(UpdateProblem.NoAsset)
        if (!isAllowedUrl(apk.url, apiAddress)) return DownloadResult.Refused(UpdateProblem.BadUrl)

        var expectedHash = parseDigest(apk.digest)
        if (expectedHash == null) {
            val sums = release.sums ?: return DownloadResult.Refused(UpdateProblem.NoHash)
            if (!isAllowedUrl(sums.url, apiAddress)) return DownloadResult.Refused(UpdateProblem.BadUrl)
            val sumsText = try {
                fetchText(sums.url, apiAddress, null, timeoutMs, cancelled, onConnection)
                    ?: return DownloadResult.Refused(UpdateProblem.NoAnswer)
            } catch (e: CancellationException) {
                throw e
            } catch (_: BadUrlException) {
                return DownloadResult.Refused(UpdateProblem.BadUrl)
            } catch (_: Exception) {
                if (cancelled()) throw CancellationException("Cancelled")
                return DownloadResult.Refused(UpdateProblem.NoAnswer)
            }
            expectedHash = parseSha256Sums(sumsText, APK_NAME) ?: return DownloadResult.Refused(UpdateProblem.NoHash)
        }

        if (cancelled()) throw CancellationException("Cancelled")

        dir.mkdirs()
        val target = File(dir, APK_NAME)
        val downloadError = try {
            downloadFile(apk.url, apiAddress, target, apk.size, timeoutMs, onProgress, cancelled, onConnection)
        } catch (e: CancellationException) {
            target.delete()
            dir.deleteRecursively()
            throw e
        }
        if (downloadError != null) {
            target.delete()
            dir.deleteRecursively()
            return DownloadResult.Refused(downloadError)
        }

        onVerifying()
        if (cancelled()) {
            target.delete()
            dir.deleteRecursively()
            throw CancellationException("Cancelled")
        }

        val problem = verifyApk(target, expectedHash, installed(), inspectApk(target))
        if (problem != null) {
            target.delete()
            dir.deleteRecursively()
            return DownloadResult.Refused(problem)
        }

        return DownloadResult.Ready(target, release.version, target.length())
    }

    private fun downloadFile(
        url: String,
        apiAddress: String,
        target: File,
        expectedSize: Long,
        timeoutMs: Int,
        onProgress: (downloaded: Long, total: Long) -> Unit,
        cancelled: () -> Boolean,
        onConnection: (HttpURLConnection?) -> Unit,
    ): UpdateProblem? {
        var conn: HttpURLConnection? = null
        try {
            conn = openChecked(url, apiAddress, null, timeoutMs, onConnection)
            if (cancelled()) throw CancellationException("Cancelled")
            if (conn.responseCode != 200) return UpdateProblem.NoAnswer
            val contentLength = conn.contentLengthLong
            val total = if (contentLength > 0L) contentLength else expectedSize
            onProgress(0L, total)
            var written = 0L
            val buffer = ByteArray(16_384)
            conn.inputStream.use { input ->
                FileOutputStream(target).use { output ->
                    while (true) {
                        if (cancelled()) throw CancellationException("Cancelled")
                        val n = input.read(buffer)
                        if (n < 0) break
                        output.write(buffer, 0, n)
                        written += n
                        onProgress(written, total)
                    }
                }
            }
            if (written == 0L || (contentLength > 0L && written != contentLength)) {
                return UpdateProblem.DownloadBroken
            }
            return null
        } catch (e: CancellationException) {
            throw e
        } catch (_: BadUrlException) {
            return UpdateProblem.BadUrl
        } catch (_: IOException) {
            if (cancelled()) throw CancellationException("Cancelled")
            return UpdateProblem.DownloadBroken
        } finally {
            onConnection(null)
            conn?.disconnect()
        }
    }

    private fun fetchText(
        url: String,
        apiAddress: String,
        accept: String?,
        timeoutMs: Int,
        cancelled: () -> Boolean,
        onConnection: (HttpURLConnection?) -> Unit,
    ): String? {
        var conn: HttpURLConnection? = null
        try {
            conn = openChecked(url, apiAddress, accept, timeoutMs, onConnection)
            if (cancelled()) throw CancellationException("Cancelled")
            if (conn.responseCode != 200) return null
            return conn.inputStream.use { readLimitedText(it) }
        } finally {
            onConnection(null)
            conn?.disconnect()
        }
    }

    private fun openChecked(
        url: String,
        apiAddress: String,
        accept: String?,
        timeoutMs: Int,
        onConnection: (HttpURLConnection?) -> Unit,
    ): HttpURLConnection {
        var current = url
        for (hop in 0..MAX_REDIRECTS) {
            if (!isAllowedUrl(current, apiAddress)) throw BadUrlException()
            val conn = URL(current).openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = timeoutMs
            conn.readTimeout = timeoutMs
            conn.setRequestProperty("User-Agent", "BetterMoodle")
            if (accept != null) conn.setRequestProperty("Accept", accept)
            onConnection(conn)
            val code = try {
                conn.responseCode
            } catch (e: IOException) {
                conn.disconnect()
                throw e
            }
            if (code in setOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) throw IOException("Redirect without location")
                current = URL(URL(current), location).toString()
                continue
            }
            return conn
        }
        throw IOException("Too many redirects")
    }

    private fun readLimitedText(input: InputStream, maxBytes: Int = MAX_TEXT_BYTES): String {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var total = 0
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            total += n
            if (total > maxBytes) throw IOException("Response too large")
            out.write(buf, 0, n)
        }
        return out.toByteArray().decodeToString()
    }
}
