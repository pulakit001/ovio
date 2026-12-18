package com.ovio.transcribe.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class Folder(
    val id: String,
    val name: String,
    val color: String,
)

data class RecNote(
    val title: String = "",
    val body: String = "",
)

data class Recording(
    val id: String,
    val folderId: String,
    val title: String,
    val durSec: Long,
    val time: Long,
    val text: String,
    val note: RecNote? = null,
    val autoTitle: Boolean = true,
)

data class AppCfg(
    /** One of the 10 themes in OvioThemes. */
    val themeId: String = "classic",
    val theme: String = "auto",
    val font: String = "Georgia",
    val size: Int = 16,
    val weight: Int = 400,
    val align: String = "left",
    val autoNotes: Boolean = true,
    val motion: Boolean = true,
    val seenIntro: Boolean = false,
    /** True after the user finishes or skips the first-run UI tour. */
    val seenTour: Boolean = false,
    /** True when the user chose to also unpack Qwen3-ASR on the welcome screen. */
    val qwenEnabled: Boolean = false,
    /** Language hint for Qwen3-ASR: auto, en, hi or kn. */
    val asrLanguage: String = "auto",
    /** Translate each finished transcript segment into English while recording. */
    val translateToEnglish: Boolean = false,
    /** "ondevice" (ML Kit) or "openrouter" (free router with API key). */
    val translateEngine: String = "ondevice",
    /** "offline" (built-in note) or "openrouter" (free router with API key). */
    val notesEngine: String = "offline",
    val openRouterKey: String = "",
)

object LibraryStore {
    val COLORS = listOf("#d9b8f5", "#dff26b", "#3d4fd0", "#ee5a2c", "#f6b8c8", "#7fd6c2")

    private const val PREFS = "ovio_lib"
    private const val KEY_FOLDERS = "folders"
    private const val KEY_RECS = "recs"
    private const val KEY_CFG = "cfg"

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun loadFolders(c: Context): List<Folder>? {
        val raw = prefs(c).getString(KEY_FOLDERS, null) ?: return null
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                Folder(o.getString("id"), o.getString("name"), o.getString("color"))
            }
        }.getOrNull()
    }

    fun loadRecs(c: Context): List<Recording>? {
        val raw = prefs(c).getString(KEY_RECS, null) ?: return null
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                val note = if (o.has("note") && !o.isNull("note")) {
                    val n = o.getJSONObject("note")
                    RecNote(n.optString("title"), n.optString("body"))
                } else null
                Recording(
                    id = o.getString("id"),
                    folderId = o.getString("folderId"),
                    title = o.getString("title"),
                    durSec = o.optLong("durSec", 1L),
                    time = o.optLong("time", System.currentTimeMillis()),
                    text = o.optString("text"),
                    note = note,
                    autoTitle = o.optBoolean("autoTitle", true),
                )
            }
        }.getOrNull()
    }

    fun save(c: Context, folders: List<Folder>, recs: List<Recording>) {
        val fArr = JSONArray()
        folders.forEach { f ->
            fArr.put(JSONObject().put("id", f.id).put("name", f.name).put("color", f.color))
        }
        val rArr = JSONArray()
        recs.forEach { r ->
            val o = JSONObject()
                .put("id", r.id)
                .put("folderId", r.folderId)
                .put("title", r.title)
                .put("durSec", r.durSec)
                .put("time", r.time)
                .put("text", r.text)
                .put("autoTitle", r.autoTitle)
            r.note?.let { n ->
                o.put("note", JSONObject().put("title", n.title).put("body", n.body))
            }
            rArr.put(o)
        }
        prefs(c).edit()
            .putString(KEY_FOLDERS, fArr.toString())
            .putString(KEY_RECS, rArr.toString())
            .apply()
    }

    fun loadCfg(c: Context): AppCfg {
        val raw = prefs(c).getString(KEY_CFG, null) ?: return AppCfg()
        return runCatching {
            val o = JSONObject(raw)
            val d = AppCfg()
            AppCfg(
                themeId = o.optString("themeId", d.themeId),
                theme = o.optString("theme", d.theme),
                font = o.optString("font", d.font),
                size = o.optInt("size", d.size),
                weight = o.optInt("weight", d.weight),
                align = o.optString("align", d.align),
                autoNotes = o.optBoolean("autoNotes", d.autoNotes),
                motion = o.optBoolean("motion", d.motion),
                seenIntro = o.optBoolean("seenIntro", d.seenIntro),
                seenTour = o.optBoolean("seenTour", d.seenTour),
                qwenEnabled = o.optBoolean("qwenEnabled", d.qwenEnabled),
                asrLanguage = o.optString("asrLanguage", d.asrLanguage),
                translateToEnglish = o.optBoolean("translateToEnglish", d.translateToEnglish),
                translateEngine = o.optString("translateEngine", d.translateEngine),
                notesEngine = o.optString("notesEngine", d.notesEngine),
                openRouterKey = o.optString("openRouterKey", d.openRouterKey),
            )
        }.getOrDefault(AppCfg())
    }

    fun saveCfg(c: Context, cfg: AppCfg) {
        val o = JSONObject()
            .put("themeId", cfg.themeId)
            .put("theme", cfg.theme)
            .put("font", cfg.font)
            .put("size", cfg.size)
            .put("weight", cfg.weight)
            .put("align", cfg.align)
            .put("autoNotes", cfg.autoNotes)
            .put("motion", cfg.motion)
            .put("seenIntro", cfg.seenIntro)
            .put("seenTour", cfg.seenTour)
            .put("qwenEnabled", cfg.qwenEnabled)
            .put("asrLanguage", cfg.asrLanguage)
            .put("translateToEnglish", cfg.translateToEnglish)
            .put("translateEngine", cfg.translateEngine)
            .put("notesEngine", cfg.notesEngine)
            .put("openRouterKey", cfg.openRouterKey)
        prefs(c).edit().putString(KEY_CFG, o.toString()).apply()
    }

    /** Builds one long AI-style note from a transcript. */
    fun makeNote(text: String): RecNote = NoteWriter.write(text)

    /** The old note format was just the transcript split into paragraphs. */
    private fun legacyNote(text: String): RecNote {
        val clean = text.replace(Regex("\\s+"), " ").trim()
        if (clean.isEmpty()) return RecNote()
        val sentences = Regex("[^.!?]+[.!?]*").findAll(clean)
            .map { it.value.trim() }
            .filter { it.isNotEmpty() }
            .toList()
            .ifEmpty { listOf(clean) }
        val title = sentences.first().split(" ")
            .take(6)
            .joinToString(" ")
            .trim()
            .trimEnd('.', ',', ';', ':')
            .ifBlank { "Note" }
        val body = sentences.chunked(3).joinToString("\n\n") { it.joinToString(" ") }
        return RecNote(title = title, body = body)
    }

    /** Upgrades old transcript-copy notes and weak old offline notes. */
    fun upgradeLegacyNotes(recs: List<Recording>): List<Recording> =
        recs.map { r ->
            val n = r.note
            if (n == null || n.body.isBlank()) r
            else if (n.body == legacyNote(r.text).body || isWeakNote(n.body)) {
                r.copy(note = makeNote(r.text))
            } else r
        }

    /** True for old offline notes with filler bullets or a copied-transcript summary. */
    private fun isWeakNote(body: String): Boolean {
        val lines = body.lines()
        val fillerBullet = lines.any { line ->
            val t = line.trim()
            t.startsWith("•") && t.removePrefix("•").trim().trimEnd('.', '!', '?').split(" ").size <= 2
        }
        val summary = Regex("(?s)Summary\\s*\\n(.*?)\\n\\n").find(body)?.groupValues?.getOrNull(1)
        val longSummary = summary != null && summary.split(" ").size > 55
        return fillerBullet || longSummary
    }

    fun seedFolders(): List<Folder> = listOf(
        Folder("f1", "Lectures", COLORS[0]),
        Folder("f2", "Meetings", COLORS[1]),
        Folder("f3", "Ideas", COLORS[2]),
        Folder("f4", "Interviews", COLORS[3]),
    )

    fun seedRecs(): List<Recording> {
        val now = System.currentTimeMillis()
        fun d(days: Int) = now - days * 86_400_000L
        fun rec(id: String, f: String, t: String, dur: Long, days: Int, x: String): Recording {
            val note = makeNote(x)
            return Recording(id, f, t, dur, d(days), x, note, autoTitle = false)
        }
        return listOf(
            rec(
                "r1", "f1", "Cell biology, week 6", 2540, 0,
                "Mitochondria are where most of the cell's energy is produced. " +
                    "They convert glucose into ATP through oxidative phosphorylation. " +
                    "Review chapter six before the quiz on Thursday.",
            ),
            rec(
                "r2", "f1", "Intro to statistics", 3310, 2,
                "A sample mean estimates the population mean, with some error. " +
                    "Larger samples shrink that error. Finish problem set three by Monday.",
            ),
            rec(
                "r3", "f2", "Design sync", 1260, 1,
                "We agreed to cut the settings screen and ship the recorder first. " +
                    "Maya will send the updated mockups tomorrow. " +
                    "Book a review with engineering next week.",
            ),
            rec(
                "r4", "f2", "Roadmap review", 1890, 5,
                "Search and folders move up the roadmap. Sharing waits until next quarter. " +
                    "Share the revised plan with the leads.",
            ),
            rec(
                "r5", "f3", "Voice-first notes", 214, 0,
                "What if you never had to type a note again? You speak, it listens, " +
                    "and the structure appears on its own.",
            ),
            rec(
                "r6", "f4", "Candidate call, Maya", 1720, 3,
                "She described leading a migration with a team of four. " +
                    "She values clear ownership and fast feedback. " +
                    "Schedule a second round this week.",
            ),
        )
    }
}
