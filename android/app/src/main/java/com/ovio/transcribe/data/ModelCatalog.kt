package com.ovio.transcribe.data

/**
 * Catalog of speech models used by the app.
 *
 * Two engines are bundled inside the APK (sherpa-onnx int8 models):
 *  - Qwen3-ASR 0.6B: Hindi, Hinglish and 30 languages (same model family as desktop)
 *  - Parakeet TDT 0.6B v3: English + 24 European languages (same model family as desktop)
 *
 * The desktop app uses the Python/MLX weights; Android runs the sherpa-onnx
 * ONNX exports of the same models, since phones cannot run MLX or NeMo.
 */
enum class ModelKind { PARAKEET, QWEN3 }

data class ModelOption(
    val id: String,
    val displayName: String,
    val languages: String,
    val subtitle: String,
    val kind: ModelKind = ModelKind.PARAKEET,
    /** Bundled in the APK assets and copied to app storage on first launch. */
    val bundled: Boolean = true,
    /** Base URL for optional network download; file names are appended. */
    val baseUrl: String = "",
    /** Directory under filesDir/models/ (and assets/models/). */
    val directoryName: String,
    /** Relative file paths inside the model directory. */
    val fileNames: List<String>,
    val approximateSizeBytes: Long,
)

object ModelCatalog {

    const val MODEL_ROOT = "models"

    /** Tiny voice-activity model used to split speech into clean segments. */
    const val VAD_FILE_NAME = "silero_vad.onnx"
    const val VAD_ASSET_PATH = "models/$VAD_FILE_NAME"
    const val VAD_URL =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx"
    const val VAD_SIZE_BYTES = 643_854L

    private val TRANSDUCER_FILES =
        listOf("encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt")

    private val QWEN3_FILES = listOf(
        "conv_frontend.onnx",
        "encoder.int8.onnx",
        "decoder.int8.onnx",
        "tokenizer/merges.txt",
        "tokenizer/tokenizer_config.json",
        "tokenizer/vocab.json",
    )

    val qwen3Asr = ModelOption(
        id = "qwen3-asr-0.6b",
        displayName = "Qwen3-ASR 0.6B",
        languages = "Hindi, Hinglish, Kannada + 30 languages",
        subtitle = "Bundled · best for Hindi, Kannada and Hinglish · ≈898 MB",
        kind = ModelKind.QWEN3,
        bundled = true,
        directoryName = "qwen3-asr-0.6b-int8",
        fileNames = QWEN3_FILES,
        approximateSizeBytes = 941_000_000L,
    )

    val parakeetV3Multi = ModelOption(
        id = "parakeet-tdt-0.6b-v3",
        displayName = "Parakeet TDT 0.6B · v3",
        languages = "English + 24 European languages",
        subtitle = "Bundled · fast, punctuation & capitals · ≈670 MB",
        kind = ModelKind.PARAKEET,
        bundled = true,
        directoryName = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8",
        fileNames = TRANSDUCER_FILES,
        approximateSizeBytes = 670_000_000L,
    )

    /** Models shown in Settings. Both are bundled in the APK. */
    val parakeetOptions = listOf(qwen3Asr, parakeetV3Multi)

    /** Default engine: Parakeet (fast, English + European languages). */
    val defaultModelId = parakeetV3Multi.id
}
