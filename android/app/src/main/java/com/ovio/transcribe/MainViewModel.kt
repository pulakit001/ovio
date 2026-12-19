package com.ovio.transcribe

import android.app.Application
import android.content.ContentValues
import android.net.Uri
import android.provider.MediaStore
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.ovio.transcribe.asr.LocalTranslator
import com.ovio.transcribe.asr.StreamingRecognizer
import com.ovio.transcribe.data.AppCfg
import com.ovio.transcribe.data.DownloadProgress
import com.ovio.transcribe.data.Folder
import com.ovio.transcribe.data.LibraryStore
import com.ovio.transcribe.data.ModelCatalog
import com.ovio.transcribe.data.ModelDownloader
import com.ovio.transcribe.data.ModelOption
import com.ovio.transcribe.data.NotesClient
import com.ovio.transcribe.data.RecNote
import com.ovio.transcribe.data.Recording
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

/** Download/ready state of one speech model. */
data class ModelStatus(
    val option: ModelOption,
    val downloaded: Boolean,
    val sizeBytes: Long,
)

data class DownloadUi(
    val optionId: String,
    val label: String,
    val fraction: Float?,
    val error: String?,
)

/** First-launch copy of the bundled models out of the APK. */
data class BundledUi(
    val label: String,
    val fraction: Float?,
)

sealed interface EngineState {
    data object NotReady : EngineState
    data object Loading : EngineState
    data class Ready(val optionId: String) : EngineState
    data class Failed(val message: String) : EngineState
}

data class TranscriptUi(
    val confirmedSegments: List<String> = emptyList(),
    val pendingText: String = "",
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val downloader = ModelDownloader(application)
    private val downloadMutex = Mutex()
    private val localTranslator = LocalTranslator()
    private val translationErrorShown = AtomicBoolean(false)

    // ------------------------------------------------------------------ //
    // Setup / model state
    // ------------------------------------------------------------------ //

    private val _modelStatuses = MutableStateFlow(emptyList<ModelStatus>())
    val modelStatuses: StateFlow<List<ModelStatus>> = _modelStatuses.asStateFlow()

    private val _vadReady = MutableStateFlow(false)
    val vadReady: StateFlow<Boolean> = _vadReady.asStateFlow()

    private val _bundled = MutableStateFlow<BundledUi?>(null)
    val bundled: StateFlow<BundledUi?> = _bundled.asStateFlow()

    private val _download = MutableStateFlow<DownloadUi?>(null)
    val download: StateFlow<DownloadUi?> = _download.asStateFlow()

    private val _selectedModelId = MutableStateFlow<String?>(null)
    val selectedModelId: StateFlow<String?> = _selectedModelId.asStateFlow()

    // ------------------------------------------------------------------ //
    // Engine state
    // ------------------------------------------------------------------ //

    private val _engineState = MutableStateFlow<EngineState>(EngineState.NotReady)
    val engineState: StateFlow<EngineState> = _engineState.asStateFlow()

    private val _recording = MutableStateFlow(false)
    val recording: StateFlow<Boolean> = _recording.asStateFlow()

    private val _transcript = MutableStateFlow(TranscriptUi())
    val transcript: StateFlow<TranscriptUi> = _transcript.asStateFlow()

    private val _amplitudes = MutableStateFlow(emptyList<Float>())
    val amplitudes: StateFlow<List<Float>> = _amplitudes.asStateFlow()

    private val _elapsedSeconds = MutableStateFlow(0L)
    val elapsedSeconds: StateFlow<Long> = _elapsedSeconds.asStateFlow()

    private val _notice = MutableStateFlow<String?>(null)
    val notice: StateFlow<String?> = _notice.asStateFlow()

    // ------------------------------------------------------------------ //
    // Library & settings
    // ------------------------------------------------------------------ //

    private val _folders = MutableStateFlow(emptyList<Folder>())
    val folders: StateFlow<List<Folder>> = _folders.asStateFlow()

    private val _recs = MutableStateFlow(emptyList<Recording>())
    val recs: StateFlow<List<Recording>> = _recs.asStateFlow()

    private val _cfg = MutableStateFlow(AppCfg())
    val cfg: StateFlow<AppCfg> = _cfg.asStateFlow()

    private val _noteBusy = MutableStateFlow(emptySet<String>())
    val noteBusy: StateFlow<Set<String>> = _noteBusy.asStateFlow()

    private val confirmedSegments = mutableListOf<String>()
    private var engine: StreamingRecognizer? = null
    private var engineForOptionId: String? = null
    private var timerJob: Job? = null
    private var bundledJob: Job? = null
    private var startedAt = 0L

    init {
        loadLibrary()
        refreshStatuses()
        prepareBundled()
    }

    private fun loadLibrary() {
        val app = getApplication<Application>()
        val f = LibraryStore.loadFolders(app)
        val rawRecs = LibraryStore.loadRecs(app)
        _folders.value = f ?: LibraryStore.seedFolders()
        _recs.value = rawRecs?.let { LibraryStore.upgradeLegacyNotes(it) }
            ?: LibraryStore.seedRecs()
        _cfg.value = LibraryStore.loadCfg(app)
        persistLibrary()
    }

    private fun persistLibrary() =
        LibraryStore.save(getApplication(), _folders.value, _recs.value)

    fun addFolder(name: String, color: String) {
        val folder = Folder(
            id = "f${System.currentTimeMillis()}",
            name = name.trim().ifBlank { "Untitled" },
            color = color,
        )
        _folders.update { it + folder }
        persistLibrary()
    }

    fun moveRecording(id: String, folderId: String) {
        _recs.update { list ->
            list.map { if (it.id == id) it.copy(folderId = folderId) else it }
        }
        persistLibrary()
    }

    fun deleteRecording(id: String) {
        _recs.update { list -> list.filterNot { it.id == id } }
        persistLibrary()
    }

    /** Deletes a folder and every recording inside it. */
    fun deleteFolder(id: String) {
        _folders.update { list -> list.filterNot { it.id == id } }
        _recs.update { list -> list.filterNot { it.folderId == id } }
        persistLibrary()
    }

    fun renameRecording(id: String, title: String) {
        val clean = title.trim().take(80)
        if (clean.isBlank()) return
        _recs.update { list ->
            list.map { if (it.id == id) it.copy(title = clean, autoTitle = false) else it }
        }
        persistLibrary()
    }

    fun renameFolder(id: String, name: String) {
        val clean = name.trim().take(40)
        if (clean.isBlank()) return
        _folders.update { list ->
            list.map { if (it.id == id) it.copy(name = clean) else it }
        }
        persistLibrary()
    }

    /** Saves the current transcript into [folderId] and returns the new recording id. */
    fun saveRecording(folderId: String, durSec: Long, title: String = ""): String? {
        val text = transcriptText().trim()
        if (text.isBlank()) return null
        val cfg = _cfg.value
        val useOnline = cfg.notesEngine == "openrouter" && cfg.openRouterKey.isNotBlank()
        val customTitle = title.trim().take(80)
        val rec = Recording(
            id = "r${System.currentTimeMillis()}",
            folderId = folderId,
            title = customTitle.ifBlank {
                if (cfg.autoNotes && !useOnline) {
                    LibraryStore.makeNote(text).title.takeIf { it.isNotBlank() }
                        ?: "Recording ${_recs.value.size + 1}"
                } else "Recording ${_recs.value.size + 1}"
            },
            durSec = maxOf(1L, durSec),
            time = System.currentTimeMillis(),
            text = text,
            note = if (cfg.autoNotes && !useOnline) LibraryStore.makeNote(text) else null,
            autoTitle = customTitle.isBlank(),
        )
        _recs.update { it + rec }
        persistLibrary()
        if (cfg.autoNotes && useOnline) generateNote(rec.id)
        return rec.id
    }

    fun generateNote(id: String) {
        val rec = _recs.value.firstOrNull { it.id == id } ?: return
        val cfg = _cfg.value
        val useOnline = cfg.notesEngine == "openrouter" && cfg.openRouterKey.isNotBlank()
        if (!useOnline) {
            if (id in _noteBusy.value) return
            _noteBusy.update { it + id }
            viewModelScope.launch {
                delay(150)
                val note = runCatching { LibraryStore.makeNote(rec.text) }
                    .getOrElse { rec.note ?: RecNote() }
                updateRecNote(id, note)
                _noteBusy.update { it - id }
                _notice.value = if (cfg.notesEngine == "openrouter") {
                    "Add an OpenRouter API key in Settings for online notes."
                } else {
                    "AI notes updated"
                }
            }
            return
        }
        if (id in _noteBusy.value) return
        _noteBusy.update { it + id }
        viewModelScope.launch {
            val result = runCatching { NotesClient.makeNote(cfg.openRouterKey.trim(), rec.text) }
            result.fold(
                onSuccess = { note ->
                    updateRecNote(id, note)
                    _notice.value = "Note ready from OpenRouter free"
                },
                onFailure = { e ->
                    updateRecNote(id, LibraryStore.makeNote(rec.text))
                    _notice.value =
                        "Online notes failed, used an offline note. " +
                            (e.message ?: "Check your key and connection")
                },
            )
            _noteBusy.update { it - id }
        }
    }

    private fun updateRecNote(id: String, note: RecNote) {
        _recs.update { list ->
            list.map { r ->
                if (r.id != id) r else {
                    r.copy(
                        title = if (r.autoTitle && note.title.isNotBlank()) note.title else r.title,
                        note = note,
                        autoTitle = false,
                    )
                }
            }
        }
        persistLibrary()
    }

    fun updateCfg(transform: (AppCfg) -> AppCfg) {
        _cfg.update(transform)
        LibraryStore.saveCfg(getApplication(), _cfg.value)
    }

    /** Language hint for Qwen3-ASR. Changing it reloads the engine. */
    fun setAsrLanguage(code: String) {
        if (_cfg.value.asrLanguage == code) return
        updateCfg { it.copy(asrLanguage = code) }
        closeEngine()
    }

    /** Turns the optional Qwen3-ASR setup on or off and unpacks it if needed. */
    fun setQwenEnabled(enabled: Boolean) {
        updateCfg { it.copy(qwenEnabled = enabled) }
        if (enabled) prepareBundled()
    }

    /** Checks the saved OpenRouter key with the openrouter/free router. */
    fun testOpenRouterKey() {
        val key = _cfg.value.openRouterKey.trim()
        if (key.isBlank()) {
            _notice.value = "Add an OpenRouter API key first."
            return
        }
        viewModelScope.launch {
            _notice.value = "Testing OpenRouter key…"
            val error = runCatching { NotesClient.testKey(key) }.getOrElse { e ->
                e.message ?: "OpenRouter request failed"
            }
            _notice.value = if (error == null) {
                "OpenRouter key works with openrouter/free"
            } else {
                "OpenRouter key failed: $error"
            }
        }
    }

    private fun closeEngine() {
        viewModelScope.launch(Dispatchers.IO) {
            engine?.close()
            engine = null
            engineForOptionId = null
            _engineState.update { EngineState.NotReady }
        }
    }

    fun selectedOption(): ModelOption? =
        ModelCatalog.parakeetOptions.firstOrNull { it.id == _selectedModelId.value }

    fun selectModel(id: String) {
        _selectedModelId.value = id
        if (engineForOptionId != null && engineForOptionId != id) {
            // A different model was chosen: force a re-load before next recording.
            closeEngine()
        }
    }

    fun refreshStatuses() {
        _modelStatuses.value = ModelCatalog.parakeetOptions.map {
            ModelStatus(it, downloader.isModelComplete(it), downloader.modelSizeBytes(it))
        }
        _vadReady.value = downloader.isVadComplete()
    }

    private fun pickDefaultModel(): String? {
        val complete = ModelCatalog.parakeetOptions.filter { downloader.isModelComplete(it) }
        return complete.firstOrNull { it.id == ModelCatalog.defaultModelId }?.id
            ?: complete.firstOrNull()?.id
    }

    private fun ensureDefaultSelected() {
        val current = _selectedModelId.value
        val currentReady = current != null &&
            ModelCatalog.parakeetOptions.any { it.id == current && downloader.isModelComplete(it) }
        if (!currentReady) _selectedModelId.value = pickDefaultModel()
    }

    // ------------------------------------------------------------------ //
    // Bundled models (copied out of the APK on first launch)
    // ------------------------------------------------------------------ //

    fun prepareBundled() {
        bundledJob?.cancel()
        bundledJob = viewModelScope.launch {
            val qwen = ModelCatalog.qwen3Asr
            val enabled = _cfg.value.qwenEnabled
            val options = ModelCatalog.parakeetOptions.filter { it.bundled && (it.id != qwen.id || enabled) }
            val allReady = downloader.isVadComplete() &&
                options.all { downloader.isModelComplete(it) }
            if (allReady) {
                refreshStatuses()
                ensureDefaultSelected()
                return@launch
            }
            _bundled.value = BundledUi("Preparing bundled models", 0f)
            val result = downloader.prepareBundled(options) { label, fraction ->
                _bundled.value = BundledUi(label, fraction)
            }
            _bundled.value = null
            refreshStatuses()
            ensureDefaultSelected()
            if (result.isFailure) {
                val message = result.exceptionOrNull()?.message ?: "unknown error"
                _notice.value = "Could not prepare bundled models: $message"
            }
        }
    }

    fun restoreBundled(option: ModelOption) {
        viewModelScope.launch {
            _bundled.value = BundledUi("Restoring ${option.displayName}", 0f)
            val result = downloader.prepareBundled(listOf(option)) { label, fraction ->
                _bundled.value = BundledUi(label, fraction)
            }
            _bundled.value = null
            refreshStatuses()
            ensureDefaultSelected()
            if (result.isFailure) {
                _notice.value = result.exceptionOrNull()?.message ?: "Restore failed"
            } else {
                _notice.value = "${option.displayName} restored."
            }
        }
    }

    // ------------------------------------------------------------------ //
    // Optional network downloads
    // ------------------------------------------------------------------ //

    fun downloadModel(option: ModelOption) {
        if (option.bundled) {
            restoreBundled(option)
            return
        }
        viewModelScope.launch {
            downloadMutex.withLock {
                // 1) Silero VAD (tiny) — required before anything can work.
                if (!downloader.isVadComplete()) {
                    val vad = downloader.downloadVad { done, total ->
                        _download.value = DownloadUi(
                            optionId = option.id,
                            label = "Silero VAD (voice activity)",
                            fraction = if (total > 0) done.toFloat() / total else null,
                            error = null,
                        )
                    }
                    if (vad.isFailure) {
                        _download.value = DownloadUi(
                            optionId = option.id,
                            label = "",
                            fraction = null,
                            error = "VAD download failed: " +
                                (vad.exceptionOrNull()?.message ?: "unknown error"),
                        )
                        return@withLock
                    }
                }

                // 2) The model files.
                val result = downloader.downloadOption(option) { progress ->
                    _download.value = progress.toUi(option)
                }
                result.fold(
                    onSuccess = {
                        _download.value = null
                        ensureDefaultSelected()
                        refreshStatuses()
                        _notice.value = "${option.displayName} is ready. Transcription runs fully offline now."
                    },
                    onFailure = { e ->
                        _download.value = DownloadUi(
                            optionId = option.id,
                            label = "",
                            fraction = null,
                            error = e.message ?: "Download failed",
                        )
                        refreshStatuses()
                    },
                )
            }
        }
    }

    private fun DownloadProgress.toUi(option: ModelOption): DownloadUi = DownloadUi(
        optionId = optionId,
        label = "${currentFileName} (${fileIndex + 1}/$fileCount)",
        fraction = overallFraction(),
        error = error,
    )

    fun deleteModel(option: ModelOption) {
        if (option.bundled) return
        viewModelScope.launch(Dispatchers.IO) {
            if (engineForOptionId == option.id) {
                engine?.close()
                engine = null
                engineForOptionId = null
            }
            downloader.deleteModelDir(option)
            refreshStatuses()
            _engineState.update { EngineState.NotReady }
        }
    }

    // ------------------------------------------------------------------ //
    // Recording & transcription
    // ------------------------------------------------------------------ //

    fun toggleRecording(hasMicPermission: Boolean) {
        if (!hasMicPermission) return // the UI asks for permission first
        if (_recording.value) {
            _recording.value = false
            timerJob?.cancel()
            timerJob = null
            viewModelScope.launch(Dispatchers.IO) {
                engine?.stop()
            }
        } else {
            viewModelScope.launch {
                val option = selectedOption()
                if (option == null || !downloader.isModelComplete(option)) {
                    val preparing = _bundled.value != null
                    _notice.value = if (preparing) {
                        "Bundled models are still being prepared. Try again in a moment."
                    } else {
                        "No speech model ready yet. Open Settings to restore one."
                    }
                    return@launch
                }
                if (!downloader.isVadComplete()) {
                    _notice.value = "Voice activity model is missing. Restore models in Settings."
                    return@launch
                }
                val eng = ensureEngine(option) ?: return@launch
                startedAt = System.currentTimeMillis()
                _elapsedSeconds.value = 0
                translationErrorShown.set(false)
                if (eng.start()) {
                    _recording.value = true
                    startTimer()
                } else {
                    _engineState.value = EngineState.Failed("Microphone unavailable")
                }
            }
        }
    }

    private fun startTimer() {
        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (isActive) {
                _elapsedSeconds.value = (System.currentTimeMillis() - startedAt) / 1000
                delay(500)
            }
        }
    }

    private suspend fun ensureEngine(option: ModelOption): StreamingRecognizer? {
        engine?.let { if (engineForOptionId == option.id) return it }
        if (_engineState.value == EngineState.Loading) return null
        _engineState.value = EngineState.Loading
        return withContext(Dispatchers.IO) {
            try {
                StreamingRecognizer(
                    context = getApplication(),
                    option = option,
                    listener = listener,
                    asrThreads = 2,
                    languageHint = _cfg.value.asrLanguage,
                ).also {
                    engine = it
                    engineForOptionId = option.id
                    _engineState.value = EngineState.Ready(option.id)
                }
            } catch (t: Throwable) {
                _engineState.value = EngineState.Failed(
                    t.message ?: "Failed to load ${option.displayName}"
                )
                _notice.value = "Could not load ${option.displayName}: ${t.message ?: "out of memory"}"
                null
            }
        }
    }

    fun clearTranscript() {
        synchronized(confirmedSegments) {
            confirmedSegments.clear()
        }
        _transcript.value = TranscriptUi(emptyList(), "")
    }

    fun transcriptText(): String {
        val confirmed = synchronized(confirmedSegments) { confirmedSegments.toList() }
        val pending = _transcript.value.pendingText
        return (confirmed + listOfNotNull(pending.ifBlank { null })).joinToString(" ")
    }

    private fun publishTranscript(pending: String? = null) {
        val snapshot = synchronized(confirmedSegments) { confirmedSegments.toList() }
        _transcript.update {
            TranscriptUi(
                confirmedSegments = snapshot,
                pendingText = pending ?: it.pendingText,
            )
        }
    }

    private suspend fun translateSegment(text: String, cfg: AppCfg): String {
        val hint = if (cfg.asrLanguage == "auto") "" else cfg.asrLanguage
        if (cfg.translateEngine == "openrouter" && cfg.openRouterKey.isNotBlank()) {
            return NotesClient.translateToEnglish(cfg.openRouterKey.trim(), text, hint)
        }
        val local = runCatching { localTranslator.toEnglish(getApplication(), text, cfg.asrLanguage) }
        val localText = local.getOrNull()
        if (local.isSuccess && !localText.isNullOrBlank()) return localText
        if (cfg.openRouterKey.isNotBlank()) {
            return NotesClient.translateToEnglish(cfg.openRouterKey.trim(), text, hint)
        }
        throw local.exceptionOrNull()
            ?: IllegalStateException("Translation is not available on this phone.")
    }

    private fun cleanSegment(raw: String): String? {
        val text = raw.trim()
        if (text.isBlank()) return null
        val low = text.lowercase(Locale.US).trimEnd('.', '!', '?', ' ')
        // Only drop long, known silent-audio hallucinations. Short real words
        // ("okay", "thanks", "you") stay so the transcript keeps what was said.
        val noise = setOf(
            "thank you for watching", "thanks for watching",
            "subtitles by the amara", "subtitles by amara.org",
        )
        if (low in noise) return null
        if (low.startsWith("subtitles by") || low.startsWith("字幕")) return null
        return text
    }

    private fun onSegmentConfirmed(raw: String) {
        val text = cleanSegment(raw) ?: return
        val index = synchronized(confirmedSegments) {
            confirmedSegments.add(text)
            confirmedSegments.size - 1
        }
        _transcript.update { TranscriptUi(confirmedSegments = confirmedSegments.toList(), pendingText = "") }

        val cfg = _cfg.value
        if (!cfg.translateToEnglish) return
        viewModelScope.launch(Dispatchers.IO) {
            runCatching { translateSegment(text, cfg) }.onSuccess { english ->
                if (english.isNotBlank() && english != text) {
                    synchronized(confirmedSegments) {
                        if (index < confirmedSegments.size) confirmedSegments[index] = english
                    }
                    publishTranscript()
                }
            }.onFailure { e ->
                if (translationErrorShown.compareAndSet(false, true)) {
                    _notice.value = "Could not translate: ${e.message ?: "check Settings"}"
                }
            }
        }
    }

    fun saveTranscriptToDownloads() {
        saveTextToDownloads(transcriptText())
    }

    fun saveTextToDownloads(text: String) {
        if (text.isBlank()) {
            _notice.value = "Nothing to save yet."
            return
        }
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val stamp = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, "ovio-transcript-$stamp.txt")
                    put(MediaStore.Downloads.MIME_TYPE, "text/plain")
                }
                val resolver = getApplication<Application>().contentResolver
                val uri: Uri? = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri == null) throw IllegalStateException("Could not create file")
                resolver.openOutputStream(uri)!!.use { stream ->
                    stream.write(text.toByteArray(Charsets.UTF_8))
                }
                _notice.value = "Saved to Downloads: ovio-transcript-$stamp.txt"
            } catch (t: Throwable) {
                _notice.value = "Save failed: ${t.message}"
            }
        }
    }

    fun consumeNotice() {
        _notice.value = null
    }

    fun notify(message: String) {
        _notice.value = message
    }

    private val listener = object : StreamingRecognizer.Listener {
        override fun onPartialTranscript(text: String) {
            _transcript.update { it.copy(pendingText = text) }
        }

        override fun onConfirmedTranscript(text: String) {
            onSegmentConfirmed(text)
        }

        override fun onAmplitude(rms: Float) {
            _amplitudes.update { list ->
                (if (list.size >= BAR_COUNT) list.drop(1) else list) + rms
            }
        }

        override fun onError(message: String) {
            _notice.value = message
        }
    }

    override fun onCleared() {
        timerJob?.cancel()
        bundledJob?.cancel()
        engine?.close()
        engine = null
        localTranslator.close()
        super.onCleared()
    }

    companion object {
        const val BAR_COUNT = 28
    }
}
