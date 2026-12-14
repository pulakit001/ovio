package com.ovio.mobile.asr

/**
 * The three models the app uses. All of them are inside the APK: there is no
 * download anywhere in the app.
 *
 *   • Parakeet — English speech, fast, shows live text.
 *   • Whisper medium — Hindi speech, writes English.
 *   • Qwen3 0.6B — writes the notes from the transcript.
 *
 * The APK stays under 2 GiB on purpose: a single APK larger than that fails to
 * install on Android 9 and newer (the signature check overflows).
 */
data class SpeechModel(
    val id: String,
    val displayName: String,
    /** Folder under assets/models/ that holds the weights. */
    val bundleDirectory: String,
    val fileNames: List<String>,
    val sizeBytes: Long,
    val description: String,
    /** Whisper language code. Empty for the English model. */
    val language: String = "",
    /** "translate" turns speech into English text. */
    val task: String = "",
    /** True when the output text is English. */
    val english: Boolean = true,
    /** True for the Whisper model: slower, no live preview. */
    val whisper: Boolean = false,
)

data class LlmModel(
    val id: String,
    val displayName: String,
    /** File name inside the app storage once it is unpacked. */
    val fileName: String,
    /** Path inside the APK assets, where the GGUF ships. */
    val assetPath: String,
    val sizeBytes: Long,
    val contextTokens: Int,
    val description: String,
)

object ModelCatalog {

    /** Root of every bundled model file inside the APK assets. */
    const val ASSET_ROOT = "models"

    /** Tiny voice-activity model used to split speech into clean segments. */
    const val VAD_FILE_NAME = "silero_vad.onnx"

    /** Where the notes model is unpacked on first use. */
    const val MODEL_ROOT = "models"

    /** English speech, inside the APK. About 640 MB. */
    val parakeet = SpeechModel(
        id = "english-parakeet",
        displayName = "Parakeet TDT 0.6B v3",
        bundleDirectory = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8",
        fileNames = listOf(
            "encoder.int8.onnx",
            "decoder.int8.onnx",
            "joiner.int8.onnx",
            "tokens.txt",
        ),
        sizeBytes = 671_750_638L,
        description = "English speech. Fast, adds punctuation, shows the words while you talk.",
    )

    /** Hindi speech, English text. Inside the APK. About 900 MB. */
    val whisperHindi = SpeechModel(
        id = "hindi-whisper-medium",
        displayName = "Whisper medium — Hindi to English",
        bundleDirectory = "sherpa-onnx-whisper-medium",
        fileNames = listOf(
            "medium-encoder.int8.onnx",
            "medium-decoder.int8.onnx",
            "medium-tokens.txt",
        ),
        sizeBytes = 946_072_270L,
        description = "Understands Hindi and writes English. Needs more memory than the English model.",
        language = "hi",
        task = "translate",
        english = false,
        whisper = true,
    )

    /** The model that writes the notes. Inside the APK. About 380 MB. */
    val notesLlm = LlmModel(
        id = "notes-qwen3-0.6b",
        displayName = "Qwen3 0.6B",
        fileName = "Qwen3-0.6B-Q4_K_M.gguf",
        assetPath = "$ASSET_ROOT/llm/Qwen3-0.6B-Q4_K_M.gguf",
        sizeBytes = 396_705_472L,
        contextTokens = 3072,
        description = "Writes the notes on the phone: overview, key points, decisions, actions and questions.",
    )

    val speechModels = listOf(parakeet, whisperHindi)

    fun speech(id: String?): SpeechModel =
        speechModels.firstOrNull { it.id == id } ?: parakeet
}
