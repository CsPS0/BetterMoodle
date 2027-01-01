package io.github.csps0.bettermoodle.data

import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.edit
import io.github.csps0.bettermoodle.BuildConfig
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.ReleaseInfo
import io.github.csps0.bettermoodle.core.UpdateCheck
import io.github.csps0.bettermoodle.core.Version
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate

/**
 * Is there a newer version? The app is not in a store that would tell, so it asks GitHub once a day. Nothing goes along
 * with the question; when there is no answer, nobody hears of it.
 */
object Updates {
    /** What the user opens to get it. */
    const val PAGE = "https://github.com/CsPS0/BetterMoodle/releases/latest"
    internal var address = "https://api.github.com/repos/CsPS0/BetterMoodle/releases/latest"
    private const val DAY = 86400L
    private const val AGAIN = 4 * 3600L

    private fun prefs(context: Context) = context.getSharedPreferences("updates", Context.MODE_PRIVATE)

    /** The newer version that was found, if any. */
    fun known(context: Context): String? = prefs(context).getString("version", null)?.takeIf { Version.isNewer(it, BuildConfig.VERSION_NAME) }

    /** The APK size in bytes for the known newer version, or 0 when not known yet. */
    fun knownSize(context: Context): Long {
        val version = known(context) ?: return 0L
        val p = prefs(context)
        return if (p.getString("version", null) == version) p.getLong("size", 0L).coerceAtLeast(0L) else 0L
    }

    /** Asks when a day has passed since the last answer, or in any case when told to [ask]. */
    suspend fun check(context: Context, ask: Boolean = false, now: Long = Format.now()): String? {
        val next = prefs(context).getLong("next", 0)
        if (ask || now >= next || next > now + DAY) {
            prefs(context).edit { putLong("next", now + AGAIN) } // for when there is no answer
            latest()?.let { found ->
                prefs(context).edit {
                    putString("version", found.version)
                    putLong("size", found.apk?.size ?: 0L)
                    putLong("next", now + DAY)
                }
            }
        }
        return known(context)
    }

    private suspend fun latest(): ReleaseInfo? = withContext(Dispatchers.IO) {
        runCatching {
            val c = URL(address).openConnection() as HttpURLConnection
            try {
                c.connectTimeout = 15_000
                c.readTimeout = 15_000
                c.setRequestProperty("Accept", "application/vnd.github+json")
                c.setRequestProperty("User-Agent", "BetterMoodle")
                if (c.responseCode == 200) UpdateCheck.parseRelease(JSONObject(c.inputStream.use { it.readBytes().decodeToString() })) else null
            } finally {
                c.disconnect()
            }
        }.getOrNull()
    }

    /** The user does not want to hear of this version again. */
    fun leave(context: Context, version: String) = prefs(context).edit { putString("left", version) }
    fun isLeft(context: Context, version: String) = prefs(context).getString("left", null) == version

    /** True once for each version: for the notification. */
    fun tellOnce(context: Context, version: String): Boolean {
        if (isLeft(context, version) || prefs(context).getString("told", null) == version) return false
        prefs(context).edit { putString("told", version) }
        return true
    }

    /**
     * Without a key of its own a release is signed with a new one each time (.github/workflows/release.yml). Android
     * installs an update only with the same key, so then the old app has to be removed first.
     */
    fun mustReinstall(context: Context): Boolean = runCatching {
        val signers = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners.orEmpty()
        signers.any { isThrowaway((CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(it.toByteArray())) as X509Certificate).subjectX500Principal.name) }
    }.getOrDefault(false)
    internal fun isThrowaway(signer: String) = signer.contains("throwaway", ignoreCase = true)
}
