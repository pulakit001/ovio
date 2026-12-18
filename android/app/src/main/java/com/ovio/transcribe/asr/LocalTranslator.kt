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
 * On-device translation to English with ML Kit. The language is detected
 * automatically. The first use of a language downloads a small ML Kit
 * language pack through Google Play services.
 */
class LocalTranslator {

    private val client by lazy { LanguageIdentification.getClient() }
    private val translators = mutableMapOf<String, Translator>()
    private var lastSource: String? = null

    suspend fun toEnglish(context: Context, text: String): String = withContext(Dispatchers.IO) {
        if (text.isBlank()) return@withContext text
        val detected = runCatching {
            Tasks.await(client.identifyLanguage(text), 12, TimeUnit.SECONDS)
        }.getOrNull()
        // Script-based hints are more reliable than the detector on short lines.
        val scriptTag = when {
            containsKannada(text) -> "kn"
            containsDevanagari(text) -> "hi"
            containsTelugu(text) -> "te"
            containsTamil(text) -> "ta"
            containsArabic(text) -> "ur"
            else -> null
        }
        val tag = scriptTag ?: when {
            detected != null && detected != "und" -> detected
            else -> lastSource
        } ?: return@withContext text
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

    private fun containsDevanagari(text: String): Boolean =
        text.any { it.code in 0x0900..0x097F }

    private fun containsKannada(text: String): Boolean =
        text.any { it.code in 0x0C80..0x0CFF }

    private fun containsTelugu(text: String): Boolean =
        text.any { it.code in 0x0C00..0x0C7F }

    private fun containsTamil(text: String): Boolean =
        text.any { it.code in 0x0B80..0x0BFF }

    private fun containsArabic(text: String): Boolean =
        text.any { it.code in 0x0600..0x06FF }

    fun close() {
        synchronized(translators) {
            translators.values.forEach { runCatching { it.close() } }
            translators.clear()
        }
        runCatching { client.close() }
    }
}
