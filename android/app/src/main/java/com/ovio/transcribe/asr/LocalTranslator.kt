package com.ovio.transcribe.asr

import android.content.Context
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

/**
 * On-device translation to English with ML Kit. The language is taken from the
 * script first, then the user's language hint, then ML Kit's detector. The
 * first use of a language downloads a small ML Kit language pack through
 * Google Play services.
 */
class LocalTranslator {

    private val client by lazy { LanguageIdentification.getClient() }
    private val translators = mutableMapOf<String, Translator>()
    private var lastSource: String? = null

    suspend fun toEnglish(
        context: Context,
        text: String,
        languageHint: String = "auto",
    ): String = withContext(Dispatchers.IO) {
        if (text.isBlank()) return@withContext text

        val hint = languageHint.trim().lowercase()
        if (hint == "en") return@withContext text

        // 1) Script detection is the most reliable signal on short lines.
        val scriptTag = scriptLanguage(text)
        // 2) A pinned language from Settings beats the detector when it agrees
        //    with the script, and helps when the line is too short to guess.
        val hintTag = if (hint.isNotBlank() && hint != "auto") hint.substringBefore("-") else null
        // 3) ML Kit's own detector for Latin-script languages.
        val detected = if (scriptTag == null) runCatching {
            Tasks.await(client.identifyLanguage(text), 12, TimeUnit.SECONDS)
        }.getOrNull() else null

        val tag = scriptTag
            ?: hintTag
            ?: when {
                detected != null && detected != "und" -> detected
                else -> lastSource
            }
            ?: return@withContext text

        if (tag.startsWith("en")) return@withContext text
        val source = TranslateLanguage.fromLanguageTag(tag) ?: return@withContext text
        if (source == TranslateLanguage.ENGLISH) return@withContext text
        lastSource = tag

        val translator = synchronized(translators) {
            translators.getOrPut(source) {
                Translation.getClient(
                    TranslatorOptions.Builder()
                        .setSourceLanguage(source)
                        .setTargetLanguage(TranslateLanguage.ENGLISH)
                        .build()
                )
            }
        }
        Tasks.await(translator.downloadModelIfNeeded(), 60, TimeUnit.SECONDS)
        Tasks.await(translator.translate(text), 20, TimeUnit.SECONDS)
    }

    private fun scriptLanguage(text: String): String? {
        val counts = mutableMapOf<String, Int>()
        for (ch in text) {
            val code = when (ch.code) {
                in 0x0900..0x097F -> "hi"
                in 0x0980..0x09FF -> "bn"
                in 0x0A00..0x0A7F -> "pa"
                in 0x0A80..0x0AFF -> "gu"
                in 0x0B00..0x0B7F -> "or"
                in 0x0B80..0x0BFF -> "ta"
                in 0x0C00..0x0C7F -> "te"
                in 0x0C80..0x0CFF -> "kn"
                in 0x0D00..0x0D7F -> "ml"
                in 0x0E00..0x0E7F -> "th"
                in 0x0600..0x06FF -> "ar"
                in 0x0590..0x05FF -> "he"
                in 0x0400..0x04FF -> "ru"
                in 0x0370..0x03FF -> "el"
                in 0x3040..0x30FF -> "ja"
                in 0xAC00..0xD7AF -> "ko"
                in 0x4E00..0x9FFF -> "zh"
                else -> null
            }
            if (code != null) counts[code] = (counts[code] ?: 0) + 1
        }
        return counts.entries.maxByOrNull { it.value }?.takeIf { it.value >= 3 }?.key
    }

    fun close() {
        synchronized(translators) {
            translators.values.forEach { runCatching { it.close() } }
            translators.clear()
        }
        runCatching { client.close() }
    }
}
