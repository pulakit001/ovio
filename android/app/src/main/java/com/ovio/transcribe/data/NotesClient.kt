package com.ovio.transcribe.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Online notes and translation through OpenRouter's free router
 * ("openrouter/free"), the same router the desktop app uses.
 */
object NotesClient {

    private const val ENDPOINT = "https://openrouter.ai/api/v1/chat/completions"
    private const val MODEL = "openrouter/free"
    private const val TIMEOUT_MS = 60_000

    private val RETRYABLE = setOf(408, 409, 429, 500, 502, 503, 504)

    private const val NOTES_SYSTEM =
        "You are an expert note writer. You turn a raw voice transcript into one " +
            "clear, useful note. Never copy or repeat the transcript. Rewrite the " +
            "ideas in your own short words.\n\n" +
            "Use this exact format:\n" +
            "Title: <a short title, max 8 words>\n\n" +
            "Summary\n<1-3 short sentences that say what the talk was about and the main outcome>\n\n" +
            "Key points\n• <the most important ideas, one short line each, no fillers>\n\n" +
            "Decisions and next steps\n• <only real decisions, tasks, owners and dates; leave this section out if there are none>\n\n" +
            "Details\n<a few short paragraphs with the rest of the useful content>\n\n" +
            "Rules: keep every fact, name, date and number. Drop filler words (yeah, okay, " +
            "um) and small talk. Use plain prose. Do not use checkboxes, task lists, " +
            "action-item buttons, markdown headings with #, or emoji. Do not add a preamble. " +
            "Write in the language of the transcript, but keep the section headings in English."

    suspend fun makeNote(apiKey: String, transcript: String): RecNote {
        val prompt =
            "Write one complete AI note from this transcript. Use the exact format." +
                "\n\nTRANSCRIPT:\n$transcript"
        val raw = chat(apiKey, NOTES_SYSTEM, prompt, maxTokens = 4096)
        val note = parseNote(raw, transcript)
        // If the model just echoed the transcript or returned too little, fall
        // back to the built-in note writer instead of showing bad notes.
        if (looksLikeBadNote(note, transcript)) return LibraryStore.makeNote(transcript)
        return note
    }

    /** Returns null when the key works, or a short error message. */
    suspend fun testKey(apiKey: String): String? = try {
        val raw = chat(
            apiKey = apiKey,
            system = "Reply with the single word: OK",
            user = "Test",
            maxTokens = 16,
            temperature = 0f,
        )
        if (raw.isBlank()) "OpenRouter returned an empty reply" else null
    } catch (t: Throwable) {
        t.message ?: "OpenRouter request failed"
    }

    suspend fun translateToEnglish(apiKey: String, text: String, languageHint: String = ""): String {
        val lang = when (languageHint.lowercase()) {
            "hi" -> "Hindi (Devanagari)"
            "kn" -> "Kannada (Kannada script)"
            "en" -> "English"
            else -> ""
        }
        val system = "You are a careful translator. Translate the user's text into natural English. " +
            "The text is real speech. Keep names, places and numbers exact. " +
            "Do not guess or change the meaning. Do not add or drop words. " +
            (if (lang.isNotBlank()) "The speaker language is $lang. " else "") +
            "Return only the English translation, with no quotes or explanation."
        val raw = chat(
            apiKey = apiKey,
            system = system,
            user = text,
            maxTokens = 1024,
            temperature = 0.1f,
        )
        return raw.trim().trim('"')
    }

    private fun looksLikeBadNote(note: RecNote, transcript: String): Boolean {
        val body = note.body.trim()
        if (body.length < 20) return true
        val norm = { s: String -> s.lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), " ").replace(Regex("\\s+"), " ").trim() }
        val b = norm(body)
        val t = norm(transcript)
        if (b == t) return true
        // Summary alone is the full transcript -> not a real note.
        if (t.length > 40 && b.contains(t)) return true
        return !body.contains("Summary", ignoreCase = true) &&
            !body.contains("Key points", ignoreCase = true) &&
            !body.contains("Summary:", ignoreCase = true)
    }

    private fun parseNote(raw: String, transcript: String): RecNote {
        val clean = raw.trim()
        // Prefer JSON when the model returned it.
        val jsonStart = clean.indexOf('{')
        val jsonEnd = clean.lastIndexOf('}')
        if (jsonStart >= 0 && jsonEnd > jsonStart) {
            runCatching {
                val obj = JSONObject(clean.substring(jsonStart, jsonEnd + 1))
                val title = obj.optString("title").trim()
                val body = obj.optString("body").trim()
                if (body.isNotBlank()) {
                    val fallbackTitle = LibraryStore.makeNote(transcript).title
                    return RecNote(
                        title = title.ifBlank { fallbackTitle },
                        body = body,
                    )
                }
            }
        }
        val fallback = LibraryStore.makeNote(transcript)
        val title = clean.lineSequence().map { it.trim() }
            .firstOrNull { it.isNotBlank() && !it.startsWith("#") }
            ?.removePrefix("Title:")?.trim()
            ?.take(80)
            ?.ifBlank { fallback.title } ?: fallback.title
        val body = clean
            .replace(Regex("^#+\\s*", RegexOption.MULTILINE), "")
            .replace(Regex("^Title:.*$", RegexOption.MULTILINE), "")
            .trim()
            .ifBlank { fallback.body }
        return RecNote(title = title, body = body)
    }

    private suspend fun chat(
        apiKey: String,
        system: String,
        user: String,
        maxTokens: Int,
        temperature: Float = 0.3f,
    ): String = withContext(Dispatchers.IO) {
        if (apiKey.isBlank()) throw IllegalArgumentException("Missing OpenRouter API key")
        val body = JSONObject().apply {
            put("model", MODEL)
            put("messages", JSONArray().apply {
                put(JSONObject().put("role", "system").put("content", system))
                put(JSONObject().put("role", "user").put("content", user))
            })
            put("temperature", temperature.toDouble())
            put("max_tokens", maxTokens)
        }.toString()

        var lastError: String = "Request failed"
        for (attempt in 0..2) {
            val res = post(apiKey, body)
            if (res.first in 200..299) {
                val text = cleanOutput(extractContent(res.second))
                if (text.isNotBlank()) return@withContext text
                lastError = "OpenRouter returned an empty response"
            } else {
                val msg = runCatching {
                    JSONObject(res.second).optJSONObject("error")?.optString("message")
                }.getOrNull()
                lastError = if (res.first == 429) {
                    "OpenRouter's free model pool is busy. Try again shortly."
                } else if (!msg.isNullOrBlank()) {
                    "OpenRouter error ${res.first}: ${msg.take(180)}"
                } else {
                    "OpenRouter error ${res.first}"
                }
                if (res.first !in RETRYABLE) break
            }
            if (attempt < 2) delay(1200L * (attempt + 1))
        }
        throw IOException(lastError)
    }

    private fun post(apiKey: String, body: String): Pair<Int, String> {
        val conn = URL(ENDPOINT).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.connectTimeout = 20_000
            conn.readTimeout = TIMEOUT_MS
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Authorization", "Bearer ${apiKey.trim()}")
            conn.setRequestProperty("HTTP-Referer", "https://ovio.app")
            conn.setRequestProperty("X-Title", "Ovio Voice Notes")
            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            return code to text
        } catch (t: Throwable) {
            return 0 to (t.message ?: "Network error")
        } finally {
            conn.disconnect()
        }
    }

    private fun extractContent(raw: String): String = runCatching {
        val root = JSONObject(raw)
        val choices = root.optJSONArray("choices")
        if (choices == null || choices.length() == 0) return@runCatching ""
        val message = choices.getJSONObject(0).optJSONObject("message") ?: return@runCatching ""
        val content = message.opt("content")
        when (content) {
            is String -> content
            is JSONArray -> (0 until content.length()).joinToString("") { i ->
                val part = content.optJSONObject(i)
                part?.optString("text") ?: content.optString(i)
            }
            else -> ""
        }
    }.getOrDefault("")

    private fun cleanOutput(text: String): String =
        text.replace(Regex("<think>[\\s\\S]*?</think>", RegexOption.IGNORE_CASE), "")
            .trim()
            .replace(Regex("^```(?:markdown|md)?\\s*\\n([\\s\\S]*?)\\n```$"), "$1")
            .trim()
}
