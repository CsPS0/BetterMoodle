package io.github.csps0.bettermoodle.data

import android.content.SharedPreferences
import androidx.core.content.edit
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.Tokens
import io.github.csps0.bettermoodle.core.flag
import io.github.csps0.bettermoodle.core.objects
import io.github.csps0.bettermoodle.core.text
import org.json.JSONObject

/** The signed-in account. A password the user lets the app keep is in [SavedLogin]. */
data class Session(
    val site: String, val token: String, val privateToken: String?, val userId: Long,
    val siteName: String, val firstName: String, val fullName: String, val version: Long,
    val canDownload: Boolean, val canUpload: Boolean, val functions: Set<String>,
) {
    fun has(function: String) = function in functions
    fun sameAccount(other: Session) = site == other.site && userId == other.userId

    fun save(prefs: SharedPreferences) = prefs.edit {
        putString("site", site); putString("token", token); putString("privateToken", privateToken)
        putLong("userId", userId); putString("siteName", siteName); putString("firstName", firstName)
        putString("fullName", fullName); putLong("version", version); putBoolean("canDownload", canDownload)
        putBoolean("canUpload", canUpload); putStringSet("functions", functions)
    }

    companion object {
        fun from(site: String, tokens: Tokens, info: Any): Session {
            val i = info as? JSONObject ?: JSONObject()
            return Session(
                site = site, token = tokens.token, privateToken = tokens.privateToken, userId = i.optLong("userid"),
                siteName = Html.toText(i.text("sitename")), firstName = i.text("firstname").orEmpty(),
                fullName = i.text("fullname").orEmpty(), version = i.optString("version").substringBefore('.').toLongOrNull() ?: 0,
                canDownload = i.flag("downloadfiles"), canUpload = i.flag("uploadfiles"),
                functions = i.optJSONArray("functions").objects().map { it.optString("name") }.toSet(),
            )
        }

        fun load(prefs: SharedPreferences): Session? {
            val site = prefs.getString("site", null) ?: return null
            val token = prefs.getString("token", null) ?: return null
            return Session(
                site, token, prefs.getString("privateToken", null), prefs.getLong("userId", 0),
                prefs.getString("siteName", "").orEmpty(), prefs.getString("firstName", "").orEmpty(),
                prefs.getString("fullName", "").orEmpty(), prefs.getLong("version", 0),
                prefs.getBoolean("canDownload", false), prefs.getBoolean("canUpload", false),
                prefs.getStringSet("functions", emptySet()).orEmpty(),
            )
        }

        /** Signs out. The site address stays, so signing back in does not start from nothing. */
        fun clear(prefs: SharedPreferences) = prefs.edit {
            listOf("token", "privateToken", "userId", "firstName", "fullName", "functions").forEach(::remove)
        }
    }
}
