package io.github.csps0.bettermoodle

import com.sun.net.httpserver.HttpServer
import io.github.csps0.bettermoodle.core.ApkMeta
import io.github.csps0.bettermoodle.core.DownloadResult
import io.github.csps0.bettermoodle.core.UpdateCheck
import io.github.csps0.bettermoodle.core.UpdateProblem
import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.nio.file.Files
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Tests for choosing the update asset, URL rules, hash checks, APK checks, and cleanup on refusal. */
class UpdateTest {
    private val dir: File = Files.createTempDirectory("bm-update-test").toFile()
    private val pool = Executors.newCachedThreadPool()
    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply { executor = pool; start() }
    private val base = "http://127.0.0.1:${server.address.port}"
    private val apiUrl = "$base/releases/latest"

    private val apkBytes = ByteArray(4096) { (it * 31 + 7).toByte() }
    private val apkHash = UpdateCheck.sha256Hex(apkBytes)
    private val otherHash = UpdateCheck.sha256Hex("something else".toByteArray())

    private val installed = ApkMeta("io.github.csps0.bettermoodle", 10500L, setOf("aa".repeat(32)))
    private val validApk = ApkMeta("io.github.csps0.bettermoodle", 10600L, setOf("aa".repeat(32)))

    @Volatile private var releaseBody = ""
    @Volatile private var releaseStatus = 200
    @Volatile private var apkBody = apkBytes
    @Volatile private var apkStatus = 200
    @Volatile private var apkRedirect: String? = null
    @Volatile private var sumsBody = ""
    @Volatile private var sumsStatus = 200

    init {
        server.createContext("/releases/latest") { x ->
            val bytes = releaseBody.toByteArray()
            x.responseHeaders.add("Content-Type", "application/json; charset=utf-8")
            x.sendResponseHeaders(releaseStatus, bytes.size.toLong())
            x.responseBody.use { it.write(bytes) }
        }
        server.createContext("/files/BetterMoodle-android.apk") { x ->
            val redirect = apkRedirect
            if (redirect != null) {
                x.responseHeaders.add("Location", redirect)
                x.sendResponseHeaders(302, -1)
                x.close()
            } else {
                val bytes = apkBody
                x.responseHeaders.add("Content-Type", "application/vnd.android.package-archive")
                x.sendResponseHeaders(apkStatus, bytes.size.toLong())
                x.responseBody.use { it.write(bytes) }
            }
        }
        server.createContext("/files/redirected.apk") { x ->
            val bytes = apkBody
            x.responseHeaders.add("Content-Type", "application/vnd.android.package-archive")
            x.sendResponseHeaders(200, bytes.size.toLong())
            x.responseBody.use { it.write(bytes) }
        }
        server.createContext("/files/SHA256SUMS.txt") { x ->
            val bytes = sumsBody.toByteArray()
            x.responseHeaders.add("Content-Type", "text/plain; charset=utf-8")
            x.sendResponseHeaders(sumsStatus, bytes.size.toLong())
            x.responseBody.use { it.write(bytes) }
        }
    }

    @After fun tearDown() {
        server.stop(0)
        pool.shutdownNow()
        dir.deleteRecursively()
    }

    private fun releaseJson(
        version: String = "99.1.0",
        apkUrl: String = "$base/files/BetterMoodle-android.apk",
        digest: String? = "sha256:$apkHash",
        includeApk: Boolean = true,
        includeSums: Boolean = false,
        sumsUrl: String = "$base/files/SHA256SUMS.txt",
    ): String {
        val assets = mutableListOf(
            """{"name":"BetterMoodle.zip","size":50000,"browser_download_url":"$base/files/BetterMoodle.zip"}""",
            """{"name":"BetterMoodle-android.apk.idsig","size":1234,"digest":"sha256:$otherHash","browser_download_url":"$base/files/BetterMoodle-android.apk.idsig"}""",
            """{"name":"BetterMoodle-webapp.zip","size":40000,"browser_download_url":"$base/files/BetterMoodle-webapp.zip"}""",
        )
        if (includeApk) {
            val digestPart = if (digest != null) ""","digest":"$digest"""" else ""
            assets += """{"name":"BetterMoodle-android.apk","size":${apkBytes.size}$digestPart,"browser_download_url":"$apkUrl"}"""
        }
        if (includeSums) {
            assets += """{"name":"SHA256SUMS.txt","size":200,"browser_download_url":"$sumsUrl"}"""
        }
        return """{"tag_name":"v$version","assets":[${assets.joinToString(",")}]}"""
    }

    private fun assertDirClean() {
        val files = dir.listFiles().orEmpty()
        assertTrue("refused update must leave no files behind, found: ${files.map { it.name }}", !dir.exists() || files.isEmpty())
    }

    private fun runFetch(
        url: String = apiUrl,
        installedMeta: ApkMeta? = installed,
        apkMeta: ApkMeta? = validApk,
        cancelled: () -> Boolean = { false },
    ): DownloadResult = UpdateCheck.fetchAndVerify(
        apiAddress = url,
        dir = dir,
        installed = { installedMeta },
        inspectApk = { apkMeta },
        cancelled = cancelled,
        timeoutMs = 3_000,
    )

    @Test fun choosesExactApkAndIgnoresIdsigAndZips() {
        val parsed = UpdateCheck.parseRelease(JSONObject(releaseJson(includeSums = true)))
        assertNotNull(parsed)
        assertEquals("99.1.0", parsed!!.version)
        assertEquals(UpdateCheck.APK_NAME, parsed.apk?.name)
        assertEquals("$base/files/BetterMoodle-android.apk", parsed.apk?.url)
        assertEquals(apkBytes.size.toLong(), parsed.apk?.size)
        assertEquals("sha256:$apkHash", parsed.apk?.digest)
        assertEquals(UpdateCheck.SUMS_NAME, parsed.sums?.name)

        // Release with only .idsig and ZIPs has no APK asset.
        val missing = UpdateCheck.parseRelease(JSONObject(releaseJson(includeApk = false)))
        assertNotNull(missing)
        assertNull(missing!!.apk)

        releaseBody = releaseJson(includeApk = false)
        assertEquals(DownloadResult.Refused(UpdateProblem.NoAsset), runFetch())
        assertDirClean()
    }

    @Test fun parsesDigestAndSha256Sums() {
        assertEquals(apkHash, UpdateCheck.parseDigest("sha256:${apkHash.uppercase()}"))
        for (bad in listOf(null, "", "   ", "md5:$apkHash", "sha256:1234", apkHash)) {
            assertNull("should reject digest $bad", UpdateCheck.parseDigest(bad))
        }
        val sums = """
            $otherHash  BetterMoodle-android.apk.idsig
            $otherHash  BetterMoodle.zip
            ${apkHash.uppercase()} *./BetterMoodle-android.apk
        """.trimIndent().replace("\n", "\r\n")
        assertEquals(apkHash, UpdateCheck.parseSha256Sums(sums))
        assertNull(UpdateCheck.parseSha256Sums("$otherHash  BetterMoodle-android.apk.idsig\n$otherHash  BetterMoodle.zip\n"))
    }

    @Test fun succeedsWithDigestAndWithSha256SumsFallback() {
        // 1. Direct digest on APK asset
        releaseBody = releaseJson()
        val progress = mutableListOf<Long>()
        val first = UpdateCheck.fetchAndVerify(
            apiAddress = apiUrl,
            dir = dir,
            installed = { installed },
            inspectApk = { validApk },
            onProgress = { got, _ -> progress += got },
        )
        assertTrue(first is DownloadResult.Ready)
        val ready = first as DownloadResult.Ready
        assertTrue(ready.file.isFile)
        assertEquals(apkBytes.size.toLong(), ready.size)
        assertEquals(apkBytes.size.toLong(), progress.last())

        // 2. Fallback to SHA256SUMS.txt when digest is missing
        releaseBody = releaseJson(digest = null, includeSums = true)
        sumsBody = "$otherHash  BetterMoodle-android.apk.idsig\n$apkHash  BetterMoodle-android.apk\n"
        val second = runFetch()
        assertTrue(second is DownloadResult.Ready)
        assertTrue((second as DownloadResult.Ready).file.isFile)

        // 3. Same-origin 302 redirect succeeds
        apkRedirect = "$base/files/redirected.apk"
        releaseBody = releaseJson()
        val third = runFetch()
        assertTrue(third is DownloadResult.Ready)
    }

    @Test fun refusesWrongHashAndDeletesFile() {
        releaseBody = releaseJson(digest = "sha256:$otherHash")
        assertEquals(DownloadResult.Refused(UpdateProblem.WrongHash), runFetch())
        assertDirClean()

        // Also via SHA256SUMS.txt
        releaseBody = releaseJson(digest = null, includeSums = true)
        sumsBody = "$otherHash  BetterMoodle-android.apk\n"
        assertEquals(DownloadResult.Refused(UpdateProblem.WrongHash), runFetch())
        assertDirClean()
    }

    @Test fun refusesNoHashAndDeletesFile() {
        dir.mkdirs()
        File(dir, "stale.apk").writeText("old")

        // No digest and no SHA256SUMS.txt asset
        releaseBody = releaseJson(digest = null, includeSums = false)
        assertEquals(DownloadResult.Refused(UpdateProblem.NoHash), runFetch())
        assertDirClean()

        // SHA256SUMS.txt present, but does not contain BetterMoodle-android.apk
        releaseBody = releaseJson(digest = null, includeSums = true)
        sumsBody = "$apkHash  BetterMoodle-android.apk.idsig\n$apkHash  BetterMoodle.zip\n"
        assertEquals(DownloadResult.Refused(UpdateProblem.NoHash), runFetch())
        assertDirClean()

        // Direct verifyApk check with null hash
        val temp = File.createTempFile("bm-nohash", ".apk", dir.apply { mkdirs() }).apply { writeBytes(apkBytes) }
        assertEquals(UpdateProblem.NoHash, UpdateCheck.verifyApk(temp, null, installed, validApk))
    }

    @Test fun refusesOtherSignerAndDeletesFile() {
        releaseBody = releaseJson()
        val otherSigner = validApk.copy(signerDigests = setOf("bb".repeat(32)))
        assertEquals(DownloadResult.Refused(UpdateProblem.WrongSigner), runFetch(apkMeta = otherSigner))
        assertDirClean()
    }

    @Test fun refusesUnreadableSignerAndDeletesFile() {
        releaseBody = releaseJson()
        // Archive read succeeded but no signing certificates could be extracted
        assertEquals(DownloadResult.Refused(UpdateProblem.UnreadableSigner), runFetch(apkMeta = validApk.copy(signerDigests = emptySet())))
        assertDirClean()

        // Archive itself could not be parsed by PackageManager
        assertEquals(DownloadResult.Refused(UpdateProblem.UnreadableSigner), runFetch(apkMeta = null))
        assertDirClean()

        // Installed app signers unreadable
        assertEquals(DownloadResult.Refused(UpdateProblem.UnreadableSigner), runFetch(installedMeta = installed.copy(signerDigests = emptySet())))
        assertDirClean()
    }

    @Test fun refusesOtherAppIdAndDeletesFile() {
        releaseBody = releaseJson()
        val wrongId = validApk.copy(packageName = "com.example.other")
        assertEquals(DownloadResult.Refused(UpdateProblem.WrongAppId), runFetch(apkMeta = wrongId))
        assertDirClean()
    }

    @Test fun refusesOlderOrEqualVersionCodeAndDeletesFile() {
        releaseBody = releaseJson()
        assertEquals(DownloadResult.Refused(UpdateProblem.NotNewer), runFetch(apkMeta = validApk.copy(versionCode = installed.versionCode)))
        assertDirClean()

        assertEquals(DownloadResult.Refused(UpdateProblem.NotNewer), runFetch(apkMeta = validApk.copy(versionCode = installed.versionCode - 1)))
        assertDirClean()
    }

    @Test fun refusesBrokenOrCutOffDownloadAndDeletesFile() {
        for (response in listOf(
            "HTTP/1.1 200 OK\r\nContent-Length: 10000\r\n\r\nhalf-body",
            "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n64\r\nhalf",
        )) {
            ServerSocket(0).use { raw ->
                val rawBase = "http://127.0.0.1:${raw.localPort}"
                val rawJson = """{"tag_name":"v${"99.1.0"}","assets":[{"name":"BetterMoodle-android.apk","size":10000,"digest":"sha256:$apkHash","browser_download_url":"$rawBase/apk"}]}"""
                val t = Thread {
                    repeat(2) { i ->
                        runCatching {
                            raw.accept().use { s ->
                                s.getInputStream().read(ByteArray(4096))
                                val out = s.getOutputStream()
                                if (i == 0) {
                                    val body = rawJson.toByteArray()
                                    out.write("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray())
                                    out.write(body)
                                } else {
                                    out.write(response.toByteArray())
                                }
                                out.flush()
                            }
                        }
                    }
                }.apply { start() }
                assertEquals(DownloadResult.Refused(UpdateProblem.DownloadBroken), runFetch(url = "$rawBase/releases"))
                assertDirClean()
                t.join(3_000)
            }
        }
    }

    @Test fun refusesWhenServerGivesNoAnswerAndDeletesOldFiles() {
        dir.mkdirs()
        File(dir, "old.apk").writeText("old")

        // Unreachable port
        assertEquals(DownloadResult.Refused(UpdateProblem.NoAnswer), runFetch(url = "http://127.0.0.1:1/releases"))
        assertDirClean()

        // HTTP 500
        releaseStatus = 500
        releaseBody = "error"
        assertEquals(DownloadResult.Refused(UpdateProblem.NoAnswer), runFetch())
        assertDirClean()

        // Non-JSON response
        releaseStatus = 200
        releaseBody = "<html>maintenance</html>"
        assertEquals(DownloadResult.Refused(UpdateProblem.NoAnswer), runFetch())
        assertDirClean()

        // Release JSON ok, but APK download returns 404
        releaseBody = releaseJson()
        apkStatus = 404
        assertEquals(DownloadResult.Refused(UpdateProblem.NoAnswer), runFetch())
        assertDirClean()
    }

    @Test fun refusesAssetUrlOnAnotherHttpHost() {
        val prodApi = "https://api.github.com/repos/CsPS0/BetterMoodle/releases/latest"
        assertTrue(UpdateCheck.isAllowedUrl("https://github.com/CsPS0/BetterMoodle/releases/download/x/BetterMoodle-android.apk", prodApi))
        assertTrue(UpdateCheck.isAllowedUrl("https://objects.githubusercontent.com/file.apk", prodApi))
        assertFalse(UpdateCheck.isAllowedUrl("http://api.github.com/file.apk", prodApi))
        assertFalse(UpdateCheck.isAllowedUrl("http://evil.example/BetterMoodle-android.apk", prodApi))
        assertFalse(UpdateCheck.isAllowedUrl("http://127.0.0.1:8080/BetterMoodle-android.apk", prodApi))
        assertFalse(UpdateCheck.isAllowedUrl("file:///data/local/tmp/BetterMoodle-android.apk", prodApi))
        assertFalse(UpdateCheck.isAllowedUrl("https://" + listOf("user", "pass").joinToString(":") + "@github.com/BetterMoodle-android.apk", prodApi))

        // Local test origin allows only exact same scheme, host and port
        assertTrue(UpdateCheck.isAllowedUrl("$base/files/BetterMoodle-android.apk", apiUrl))
        assertFalse(UpdateCheck.isAllowedUrl("http://127.0.0.1:${server.address.port + 1}/files/BetterMoodle-android.apk", apiUrl))
        assertFalse(UpdateCheck.isAllowedUrl("http://other.example/BetterMoodle-android.apk", apiUrl))

        // Asset URL on another http host is refused
        releaseBody = releaseJson(apkUrl = "http://evil.example/BetterMoodle-android.apk")
        assertEquals(DownloadResult.Refused(UpdateProblem.BadUrl), runFetch())
        assertDirClean()

        // Same host, different port is refused
        releaseBody = releaseJson(apkUrl = "http://127.0.0.1:${server.address.port + 1}/files/BetterMoodle-android.apk")
        assertEquals(DownloadResult.Refused(UpdateProblem.BadUrl), runFetch())
        assertDirClean()

        // Redirect from allowed origin to another http host is refused
        apkRedirect = "http://evil.example/BetterMoodle-android.apk"
        releaseBody = releaseJson()
        assertEquals(DownloadResult.Refused(UpdateProblem.BadUrl), runFetch())
        assertDirClean()
        apkRedirect = null

        // SHA256SUMS.txt on another http host is refused
        releaseBody = releaseJson(digest = null, includeSums = true, sumsUrl = "http://evil.example/SHA256SUMS.txt")
        assertEquals(DownloadResult.Refused(UpdateProblem.BadUrl), runFetch())
        assertDirClean()
    }

    @Test fun cancelDeletesPartialFile() {
        releaseBody = releaseJson()
        val stop = AtomicBoolean(false)
        try {
            UpdateCheck.fetchAndVerify(
                apiAddress = apiUrl,
                dir = dir,
                installed = { installed },
                inspectApk = { validApk },
                onProgress = { got, _ -> if (got > 0L) stop.set(true) },
                cancelled = { stop.get() },
            )
            fail("expected CancellationException")
        } catch (_: CancellationException) {
            assertDirClean()
        }
    }
}
