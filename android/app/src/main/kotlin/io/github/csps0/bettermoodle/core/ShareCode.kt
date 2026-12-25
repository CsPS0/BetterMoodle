package io.github.csps0.bettermoodle.core

import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.zip.DataFormatException
import java.util.zip.Deflater
import java.util.zip.Inflater

/** What cannot be used, in words for the user. */
class CodeException(message: String) : Exception(message)

/**
 * The text codes that themes, cover packs and whole looks are shared as: "BM1-" and then the JSON, deflated, in
 * base64url. The extension and the web app read and write the same ones (extension/core/themes.js).
 */
object ShareCode {
    private const val PREFIX = "BM1-"
    private const val MAX_CODE = 400_000
    private const val MAX_JSON = 1_500_000
    private val code = Regex("BM1-([A-Za-z0-9_-]+)")
    private val spaces = Regex("\\s+")

    fun encode(kind: String, data: JSONObject): String {
        val deflater = Deflater(Deflater.DEFAULT_COMPRESSION, true)
        try {
            deflater.setInput(data.put("kind", kind).toString().toByteArray())
            deflater.finish()
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (!deflater.finished()) out.write(buffer, 0, deflater.deflate(buffer))
            return PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray())
        } finally {
            deflater.end()
        }
    }

    /** A code, or the JSON of a shared file. What it says it is stands under "kind". */
    fun decode(text: String): JSONObject {
        val input = text.trim()
        if (input.isEmpty()) throw CodeException(tr("Illessz be egy kódot."))
        if (input.length > MAX_CODE) throw CodeException(tr("A kód túl nagy."))
        val json = if (input.startsWith("{")) input else {
            // As it stands, with a word after it perhaps; or broken into lines by the app it was sent in.
            val codes = listOf(input, input.replace(spaces, "")).mapNotNull { code.find(it)?.groupValues?.get(1) }
            if (codes.isEmpty()) throw CodeException(tr("Ez nem BetterMoodle-kód. A kódok így kezdődnek: BM1-"))
            codes.firstNotNullOfOrNull(::unpack) ?: throw CodeException(tr("A kód hiányos vagy sérült. Másold ki újra az egészet."))
        }
        val data = try {
            JSONObject(json)
        } catch (e: JSONException) {
            null
        } catch (e: StackOverflowError) { // brackets in brackets in brackets
            null
        }
        if (data?.opt("kind") !is String) throw CodeException(tr("Ebben nincs BetterMoodle-téma, borítócsomag vagy beállítás."))
        return data
    }

    /** Null when it is damaged. */
    private fun unpack(packed: String): String? {
        val inflater = Inflater(true)
        try {
            // Raw deflate needs one byte more than there is.
            inflater.setInput(Base64.getUrlDecoder().decode(packed) + 0)
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (!inflater.finished()) {
                val n = inflater.inflate(buffer)
                if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) throw DataFormatException()
                out.write(buffer, 0, n)
                if (out.size() > MAX_JSON) throw CodeException(tr("A kód túl nagy."))
            }
            return out.toByteArray().decodeToString()
        } catch (e: DataFormatException) {
            return null
        } catch (e: IllegalArgumentException) {
            return null
        } finally {
            inflater.end()
        }
    }
}
