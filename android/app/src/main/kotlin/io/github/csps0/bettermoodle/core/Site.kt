package io.github.csps0.bettermoodle.core

import java.net.URI

/** Moodle site addresses. Accepts what people paste and never assumes a particular school. */
object Site {
    private val pageDirs = Regex(
        "/(login|my|course|mod|user|calendar|grade|message|admin|pluginfile\\.php|webservice)(/.*)?$",
        RegexOption.IGNORE_CASE,
    )
    private val scheme = Regex("^[a-z][a-z0-9+.-]*://.*", RegexOption.IGNORE_CASE)

    /** Returns the site root ("https://host[:port][/path]", no trailing slash) or null. HTTPS only. */
    fun normalise(raw: String?): String? {
        var s = raw?.trim().orEmpty()
        if (s.isEmpty()) return null
        if (!scheme.matches(s)) s = "https://$s"
        // Only the origin and path matter; a query with odd characters must not make the paste invalid.
        val u = runCatching { URI(s.substringBefore('?').substringBefore('#')) }.getOrNull() ?: return null
        val host = u.host?.lowercase() ?: return null
        if (!u.scheme.equals("https", ignoreCase = true) || u.userInfo != null || '.' !in host) return null
        val path = u.rawPath.orEmpty()
            .replace(pageDirs, "")
            .replace(Regex("/index\\.php$", RegexOption.IGNORE_CASE), "")
            .trimEnd('/')
        val port = if (u.port > 0 && u.port != 443) ":${u.port}" else ""
        return "https://$host$port$path"
    }

    /** The path of [url] below [site], or null when the URL is not part of that Moodle. */
    fun pathOn(site: String, url: String?): String? {
        val base = runCatching { URI(site) }.getOrNull() ?: return null
        val u = runCatching { URI(url.orEmpty().substringBefore('?').substringBefore('#')) }.getOrNull() ?: return null
        if (!u.scheme.equals(base.scheme, true) || !u.host.equals(base.host, true) || port(u) != port(base)) return null
        val root = base.rawPath.orEmpty().trimEnd('/')
        val path = u.rawPath.orEmpty()
        return if (path == root || path.startsWith("$root/")) path.removePrefix(root) else null
    }

    fun query(url: String?, name: String): String? =
        url.orEmpty().substringAfter('?', "").substringBefore('#').split('&')
            .firstOrNull { it.startsWith("$name=") }?.substringAfter('=')

    private fun port(u: URI) = if (u.port > 0) u.port else if (u.scheme.equals("http", true)) 80 else 443
}
