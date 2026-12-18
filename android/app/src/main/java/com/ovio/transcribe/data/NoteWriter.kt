package com.ovio.transcribe.data

import java.util.Locale
import kotlin.math.max

/**
 * Builds a clean, structured note from a raw transcript on the device.
 *
 * It is not a copy of the transcript. It removes filler lines, ranks the
 * sentences by meaning (repeated topic words, decision words), removes
 * near-duplicates, then writes:
 *   - a short title from the main keywords
 *   - a Summary with the single best sentence (two only for long talks)
 *   - Key points (the other important sentences, no fillers)
 *   - Decisions and next steps (only when the talk has them)
 *   - Details (the remaining talk, grouped into short paragraphs)
 *
 * The result is one long note with no checkboxes or action-item buttons.
 */
object NoteWriter {

    private val STOP = setOf(
        "the", "a", "an", "and", "or", "but", "so", "to", "of", "in", "on", "for",
        "with", "at", "by", "from", "is", "are", "was", "were", "be", "been", "being",
        "it", "its", "this", "that", "these", "those", "i", "you", "he", "she", "we",
        "they", "me", "him", "her", "us", "them", "my", "your", "his", "our", "their",
        "as", "if", "then", "than", "about", "into", "over", "after", "before", "up",
        "down", "out", "not", "no", "yes", "do", "does", "did", "have", "has", "had",
        "will", "would", "can", "could", "should", "may", "might", "just", "also",
        "very", "really", "like", "okay", "ok", "um", "uh", "hmm", "yeah", "well",
        "there", "here", "what", "when", "where", "which", "who", "how", "why", "all",
        "some", "any", "more", "most", "one", "two", "get", "got", "go", "going",
        "think", "know", "mean", "thing", "things", "stuff", "kind", "sort", "lot",
        "right", "basically", "actually", "literally", "something", "anything",
        // Common Hindi / Hinglish filler words
        "yaar", "matlab", "bhi", "hai", "hain", "ki", "ke", "ka", "ko", "se", "me",
        "mein", "aur", "toh", "tha", "thi", "the", "kya", "kar", "karna", "karo",
        "raha", "rahi", "rahe", "na", "ho", "hu", "hun", "ek", "jo", "yeh", "woh",
        "hum", "aap", "tum", "iss", "us", "abhi", "phir", "bas", "accha", "achha",
    )

    /** Short lines that carry no meaning on their own. */
    private val FILLER_LINES = setOf(
        "yeah", "yeah.", "yes", "no", "okay", "ok", "okay.", "hmm", "um", "uh",
        "right", "right.", "sure", "thanks", "thank you", "thank you.", "hello",
        "hi", "so", "and", "but", "well", "alright", "got it", "mm", "huh",
        "thank you for watching", "thanks for watching", "thanks for watching.",
        "thank you for watching.", "bye", "bye.", "good", "nice", "cool",
    )

    private val CUE_WORDS = listOf(
        "decided", "decision", "agree", "agreed", "will", "should", "must", "need to",
        "next step", "next steps", "action", "plan", "important", "remember",
        "conclusion", "deadline", "schedule", "assign", "assigned", "follow up",
        "make sure", "due", "todo", "review", "send", "share", "book", "finish",
        "karna", "karenge", "karna hai", "dena", "bhejna", "next week", "tomorrow",
    )

    fun write(text: String): RecNote {
        val clean = text.replace(Regex("\\s+"), " ").trim()
        if (clean.isEmpty()) return RecNote()

        val all = splitSentences(clean)
            .map { tidySentence(it) }
            .filter { it.isNotBlank() }
            .ifEmpty { listOf(clean) }
        val substantive = all.filter { isMeaningful(it) }
        val sentences = if (substantive.isEmpty()) all.take(1) else substantive
        val freq = wordFrequency(sentences)
        val title = makeTitle(sentences, freq)

        if (sentences.size == 1) {
            return RecNote(title = title, body = "Summary\n" + sentences[0])
        }

        val sets = sentences.map { contentWords(it).toSet() }
        val scores = sentences.indices.map { i -> scoreSentence(sentences[i], sets[i], freq, i, sentences.size) }

        // Pick the best sentences, one at a time, skipping near-duplicates.
        val ranked = sentences.indices.sortedByDescending { scores[it] }
        val chosen = mutableListOf<Int>()
        for (idx in ranked) {
            if (chosen.any { j -> jaccard(sets[idx], sets[j]) > 0.6f }) continue
            chosen.add(idx)
        }

        // Summary: one sentence for a short talk, up to two for a long one,
        // never more than about 45 words.
        val summaryIdx = mutableListOf<Int>()
        var summaryWords = 0
        val summaryLimit = if (sentences.size >= 6) 2 else 1
        for (idx in chosen) {
            val w = sentences[idx].split(" ").size
            if (summaryIdx.size >= summaryLimit) break
            if (summaryIdx.isNotEmpty() && summaryWords + w > 45) break
            summaryIdx.add(idx)
            summaryWords += w
        }
        if (summaryIdx.isEmpty()) summaryIdx.add(chosen.firstOrNull() ?: 0)
        summaryIdx.sort()
        val summarySet = summaryIdx.toSet()

        // Decisions and next steps: cue sentences not used in the summary.
        val cueIdx = chosen.filter { it !in summarySet && cueWordsIn(sentences[it]) > 0 }.take(4)
        val cueSet = cueIdx.toSet()

        // Key points: the next best meaningful sentences.
        val keyIdx = chosen.filter { it !in summarySet && it !in cueSet }
            .take(5)
            .sorted()
        val keySet = keyIdx.toSet()

        // Details: the rest of the talk.
        val detailIdx = sentences.indices.filter { it !in summarySet && it !in keySet && it !in cueSet }

        val body = StringBuilder()
        body.append("Summary\n")
        body.append(summaryIdx.joinToString(" ") { sentences[it] })
        body.append("\n\n")

        if (keyIdx.isNotEmpty()) {
            body.append("Key points\n")
            keyIdx.forEach { body.append("• ").append(sentences[it]).append("\n") }
            body.append("\n")
        }
        if (cueSet.isNotEmpty()) {
            body.append("Decisions and next steps\n")
            cueIdx.forEach { body.append("• ").append(sentences[it]).append("\n") }
            body.append("\n")
        }
        if (detailIdx.isNotEmpty()) {
            body.append("Details\n")
            detailIdx.map { sentences[it] }.chunked(3).forEachIndexed { i, chunk ->
                if (i > 0) body.append("\n\n")
                body.append(chunk.joinToString(" "))
            }
            body.append("\n")
        }
        return RecNote(title = title, body = body.toString().trim())
    }

    private fun scoreSentence(
        sentence: String,
        words: Set<String>,
        freq: Map<String, Int>,
        index: Int,
        total: Int,
    ): Double {
        if (words.isEmpty()) return 0.0
        val freqScore = words.sumOf { (freq[it] ?: 0).toDouble() } / words.size
        val cueScore = cueWordsIn(sentence) * 2.0
        val len = sentence.split(" ").size
        val lenPenalty = if (len < 4) -0.8 else 0.0
        val posBonus = when {
            index == 0 -> 0.6
            index == 1 -> 0.35
            index == total - 1 -> 0.3
            else -> 0.0
        }
        return freqScore + cueScore + lenPenalty + posBonus
    }

    private fun isMeaningful(sentence: String): Boolean {
        val s = sentence.trim().lowercase(Locale.US).trimEnd('.', '!', '?', ',', ';', ':')
        if (s.isBlank() || s in FILLER_LINES) return false
        val ws = words(sentence)
        if (ws.isEmpty()) return false
        val content = ws.filter { it.length > 1 && it !in STOP }
        // Need at least two real words, or three words with at least one real word.
        if (content.isEmpty()) return false
        if (ws.size < 3 && content.size < 2) return false
        if (ws.size <= 2 && content.any { it in setOf("yeah", "okay", "ok", "hmm", "um", "uh") }) {
            return false
        }
        return true
    }

    private fun jaccard(a: Set<String>, b: Set<String>): Float {
        if (a.isEmpty() || b.isEmpty()) return 0f
        val inter = a.count { it in b }
        val union = a.size + b.size - inter
        return if (union == 0) 0f else inter.toFloat() / union
    }

    private fun splitSentences(text: String): List<String> {
        val out = mutableListOf<String>()
        val cur = StringBuilder()
        val chars = text.toCharArray()
        var i = 0
        while (i < chars.size) {
            val c = chars[i]
            cur.append(c)
            val end = c == '.' || c == '!' || c == '?' || c == '।'
            val nextIsSpaceOrEnd = i == chars.lastIndex || chars[i + 1].isWhitespace()
            if (end && nextIsSpaceOrEnd) {
                val prev = if (i > 0) chars[i - 1] else ' '
                val isDigitDot = c == '.' && prev.isDigit() && i + 1 < chars.size && chars[i + 1].isDigit()
                if (!isDigitDot) {
                    out.add(cur.toString().trim())
                    cur.clear()
                }
            }
            i++
        }
        if (cur.isNotBlank()) out.add(cur.toString().trim())
        return out
    }

    private fun tidySentence(s: String): String {
        var out = s.trim()
        out = out.replace(
            Regex("^(?:(?:um+|uh+|hmm+|okay|ok|so|yeah|like|you know|basically|actually|matlab|accha|achha)\\b[\\s,]+)+", RegexOption.IGNORE_CASE),
            "",
        )
        out = out.replace(Regex("\\b(\\w+)(?:\\s+\\1\\b)+", RegexOption.IGNORE_CASE), "$1")
        out = out.replace(Regex("\\s+"), " ").trim()
        if (out.isEmpty()) return out
        out = out[0].uppercaseChar() + out.substring(1)
        return out
    }

    private fun words(s: String): List<String> =
        s.lowercase(Locale.US)
            .replace(Regex("[^\\p{L}\\p{N}'\\s]"), " ")
            .split(Regex("\\s+"))
            .filter { it.isNotBlank() }

    private fun contentWords(s: String): List<String> =
        words(s).filter { it.length > 2 && it !in STOP }

    private fun wordFrequency(sentences: List<String>): Map<String, Int> {
        val freq = HashMap<String, Int>()
        sentences.forEach { s -> contentWords(s).forEach { w -> freq[w] = (freq[w] ?: 0) + 1 } }
        return freq
    }

    private fun cueWordsIn(sentence: String): Int {
        val low = sentence.lowercase(Locale.US)
        return CUE_WORDS.count { cue ->
            Regex("(^|\\W)" + Regex.escape(cue) + "(\\W|$)").containsMatchIn(low)
        }
    }

    private fun makeTitle(sentences: List<String>, freq: Map<String, Int>): String {
        val top = freq.entries
            .filter { it.value >= 2 }
            .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
            .take(3)
            .map { it.key }
        if (top.isNotEmpty()) {
            val joined = when (top.size) {
                1 -> top[0]
                2 -> "${top[0]} and ${top[1]}"
                else -> "${top[0]}, ${top[1]} and ${top[2]}"
            }
            return joined.replaceFirstChar { it.uppercaseChar() }.take(60)
        }
        val first = sentences.firstOrNull().orEmpty()
        val firstWords = first.split(" ").filter { it.isNotBlank() }
        if (firstWords.size in 2..7) {
            return first.trimEnd('.', ',', ';', ':', '!', '?').take(70)
        }
        return firstWords.take(6).joinToString(" ").trimEnd('.', ',', ';', ':')
            .ifBlank { "Note" }.take(70)
    }
}
