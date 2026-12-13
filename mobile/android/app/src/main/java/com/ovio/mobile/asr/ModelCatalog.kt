package com.ovio.mobile.asr

/**
 * The speech model the app downloads on first use.
 *
 * NVIDIA Parakeet TDT 0.6B v3, exported to ONNX (int8) by the sherpa-onnx
 * authors. It writes punctuation and capitals, which is why the notes engine
 * gets clean sentences. Every file is fetched separately so the UI can show
 * real progress.
 */
data class ModelOption(
    val id: String,
    val displayName: String,
    val baseUrl: String,
    val directoryName: String,
    val fileNames: List<String>,
    val approximateSizeBytes: Long,
)

object ModelCatalog {

    const val MODEL_ROOT = "models"

    /** Tiny voice-activity model used to split speech into clean segments. */
    const val VAD_FILE_NAME = "silero_vad.onnx"
    const val VAD_URL =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx"

    val parakeet = ModelOption(
        id = "parakeet-tdt-0.6b-v3",
        displayName = "Parakeet TDT 0.6B v3",
        baseUrl = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/",
        directoryName = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8",
        fileNames = listOf("encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt"),
        approximateSizeBytes = 671_106_784L,
    )
}
