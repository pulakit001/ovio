package com.ovio.mobile.asr

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread
import kotlin.math.sqrt

/**
 * Real-time on-device transcription:
 *
 *   mic -> AudioRecord (16 kHz mono)
 *       -> Silero VAD            -> clean speech segments
 *       -> speech model          -> text
 *
 * Two models can run here, and both are inside the APK:
 *
 *   • Parakeet, English. It is fast, so the last seconds of speech are decoded
 *     again while the person talks, and text appears live.
 *   • Whisper medium, for Hindi. Whisper is slower and it writes English, so it
 *     runs on finished segments only.
 *
 * One worker thread does all of it in order, so text always arrives in the
 * order it was spoken.
 */
class StreamingRecognizer(
    private val context: Context,
    private val option: SpeechModel,
    private val listener: Listener,
    private val asrThreads: Int = 2,
) : AutoCloseable {

    interface Listener {
        fun onPartialTranscript(text: String)
        fun onConfirmedTranscript(text: String)
        fun onAmplitude(rms: Float)
        fun onError(message: String)
        /** Where the weights came from, for the engine log on the phone. */
        fun onInfo(message: String)
    }

    private val bundled = BundledModel(context)

    /** Whisper cannot decode a preview cheaply, so only Parakeet shows live text. */
    private val livePreview = !option.whisper

    private val recognizer: OfflineRecognizer
    private val vad: Vad

    private val audioQueue = LinkedBlockingQueue<FloatArray>()
    private val running = AtomicBoolean(false)
    private val stopping = AtomicBoolean(false)

    private var audioRecord: AudioRecord? = null
    private var micThread: Thread? = null
    private var workerThread: Thread? = null

    init {
        val loaded = loadFromAssets()
        recognizer = loaded.first
        vad = loaded.second
    }

    // ---------------------------------------------------------------- //
    // Model loading
    // ---------------------------------------------------------------- //

    private fun loadFromAssets(): Pair<OfflineRecognizer, Vad> {
        try {
            val config = modelConfig { name -> bundled.assetPath(option, name) }
            val recognizer = OfflineRecognizer(assetManager = context.assets, config = config)
            val vad = Vad(
                assetManager = context.assets,
                config = vadConfig(bundled.vadAssetPath()),
            )
            listener.onInfo("${option.displayName} loaded from the app package.")
            return recognizer to vad
        } catch (t: Throwable) {
            listener.onError(
                "Reading the built-in model failed (${t.message ?: t.javaClass.simpleName}). " +
                    "Unpacking it to phone storage instead."
            )
        }

        // A rare build can compress the assets. Then they must be copied out.
        val dir = bundled.extract(option) { name -> listener.onInfo(name) }
        val config = modelConfig { name -> File(dir, name).absolutePath }
        val vad = Vad(config = vadConfig(bundled.extractedVadFile().absolutePath))
        listener.onInfo("${option.displayName} unpacked to phone storage.")
        return OfflineRecognizer(config = config) to vad
    }

    private fun modelConfig(path: (String) -> String): OfflineRecognizerConfig =
        if (option.whisper) {
            OfflineRecognizerConfig(
                featConfig = FeatureConfig(sampleRate = SAMPLE_RATE),
                modelConfig = OfflineModelConfig(
                    whisper = OfflineWhisperModelConfig(
                        encoder = path("medium-encoder.int8.onnx"),
                        decoder = path("medium-decoder.int8.onnx"),
                        language = option.language.ifBlank { "hi" },
                        task = option.task.ifBlank { "translate" },
                        tailPaddings = 1000,
                    ),
                    tokens = path("medium-tokens.txt"),
                    numThreads = asrThreads,
                    provider = "cpu",
                    modelType = "whisper",
                ),
                decodingMethod = "greedy_search",
            )
        } else {
            OfflineRecognizerConfig(
                featConfig = FeatureConfig(sampleRate = SAMPLE_RATE),
                modelConfig = OfflineModelConfig(
                    transducer = OfflineTransducerModelConfig(
                        encoder = path("encoder.int8.onnx"),
                        decoder = path("decoder.int8.onnx"),
                        joiner = path("joiner.int8.onnx"),
                    ),
                    tokens = path("tokens.txt"),
                    numThreads = asrThreads,
                    provider = "cpu",
                    modelType = "nemo_transducer",
                ),
                decodingMethod = "greedy_search",
            )
        }

    private fun vadConfig(modelPath: String): VadModelConfig =
        VadModelConfig(
            sileroVadModelConfig = SileroVadModelConfig(
                model = modelPath,
                threshold = if (livePreview) 0.5f else 0.55f,
                minSilenceDuration = if (livePreview) 0.45f else 0.55f,
                minSpeechDuration = if (livePreview) 0.25f else 0.5f,
                windowSize = 512,
                // Whisper decodes a whole segment at once, so keep segments short.
                maxSpeechDuration = if (livePreview) 20f else 8f,
            ),
            sampleRate = SAMPLE_RATE,
            numThreads = 1,
            provider = "cpu",
        )

    // ---------------------------------------------------------------- //
    // Recording
    // ---------------------------------------------------------------- //

    /** Starts the mic and the worker loop. False means the mic did not start. */
    fun start(): Boolean {
        if (!running.compareAndSet(false, true)) return true
        stopping.set(false)
        audioQueue.clear()

        val record = createAudioRecord()
        if (record == null) {
            running.set(false)
            listener.onError("Could not open the microphone. Check the microphone permission.")
            return false
        }
        audioRecord = record

        workerThread = thread(name = "ovio-asr-worker") { workerLoop() }
        micThread = thread(name = "ovio-mic-reader") { micLoop(record) }
        return true
    }

    /** Stops the mic, flushes the VAD and decodes the last segment. */
    fun stop() {
        if (!running.compareAndSet(true, false)) return
        stopping.set(true)
        try {
            workerThread?.join(30_000)
        } catch (_: InterruptedException) {
        }
        workerThread = null
        micThread = null
        try {
            audioRecord?.stop()
        } catch (_: Throwable) {
        }
        audioRecord?.release()
        audioRecord = null
        vad.reset()
        listener.onPartialTranscript("")
    }

    override fun close() {
        stop()
        runCatching { vad.release() }
        runCatching { recognizer.release() }
    }

    private fun createAudioRecord(): AudioRecord? = try {
        val minBuffer = AudioRecord.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        )
        AudioRecord(
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            maxOf(minBuffer, SAMPLE_RATE) * 2,
        ).takeIf { it.state == AudioRecord.STATE_INITIALIZED }
    } catch (_: Throwable) {
        null
    }

    @SuppressLint("MissingPermission")
    private fun micLoop(record: AudioRecord) {
        try {
            record.startRecording()
        } catch (t: Throwable) {
            listener.onError("Recording did not start: ${t.message}")
            running.set(false)
            return
        }
        val shortBuffer = ShortArray(CHUNK_SAMPLES)
        while (running.get()) {
            val read = record.read(shortBuffer, 0, shortBuffer.size)
            if (read <= 0) continue
            val floats = FloatArray(read) { i -> shortBuffer[i] / 32768f }
            listener.onAmplitude(rms(floats))
            while (audioQueue.size >= MAX_QUEUED_CHUNKS) {
                audioQueue.poll()
            }
            audioQueue.offer(floats)
        }
    }

    private fun workerLoop() {
        val rolling = ArrayDeque<FloatArray>()
        var rollingSamples = 0

        var speechInProgress = false
        var speechStartMs = 0L
        var lastPreviewMs = 0L

        try {
            while (running.get()) {
                val chunk = audioQueue.poll(20, TimeUnit.MILLISECONDS) ?: continue

                vad.acceptWaveform(chunk)
                while (!vad.empty()) {
                    val segment = vad.front()
                    vad.pop()
                    if (segment.samples.isNotEmpty()) {
                        transcribe(segment.samples)?.let { text ->
                            if (text.isNotBlank()) listener.onConfirmedTranscript(text)
                        }
                    }
                    listener.onPartialTranscript("")
                }

                if (!livePreview) continue

                val isSpeech = vad.isSpeechDetected()
                if (isSpeech && !speechInProgress) {
                    speechInProgress = true
                    speechStartMs = System.currentTimeMillis()
                    lastPreviewMs = 0L
                } else if (!isSpeech && speechInProgress) {
                    speechInProgress = false
                }

                rolling.addLast(chunk)
                rollingSamples += chunk.size
                while (rollingSamples > PREVIEW_WINDOW_SECONDS * SAMPLE_RATE) {
                    val dropped = rolling.removeFirst()
                    rollingSamples -= dropped.size
                }

                if (speechInProgress) {
                    val now = System.currentTimeMillis()
                    if (now - speechStartMs >= 1_000 && now - lastPreviewMs >= PREVIEW_INTERVAL_MS) {
                        lastPreviewMs = now
                        val tail = FloatArray(rollingSamples)
                        var offset = 0
                        for (part in rolling) {
                            part.copyInto(tail, offset)
                            offset += part.size
                        }
                        transcribe(tail)?.let { text ->
                            if (text.isNotBlank()) listener.onPartialTranscript(text)
                        }
                    }
                }
            }

            if (stopping.get()) {
                vad.flush()
                while (!vad.empty()) {
                    val segment = vad.front()
                    vad.pop()
                    transcribe(segment.samples)?.let { text ->
                        if (text.isNotBlank()) listener.onConfirmedTranscript(text)
                    }
                }
            }
        } catch (t: Throwable) {
            listener.onError("Transcription stopped: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    private fun transcribe(samples: FloatArray): String? = try {
        val stream = recognizer.createStream()
        stream.acceptWaveform(samples, SAMPLE_RATE)
        recognizer.decode(stream)
        val result = recognizer.getResult(stream)
        stream.release()
        result.text.trim()
    } catch (t: Throwable) {
        listener.onError("Decode failed: ${t.message ?: t.javaClass.simpleName}")
        null
    }

    private fun rms(x: FloatArray): Float {
        var acc = 0.0
        for (v in x) acc += v.toDouble() * v
        return sqrt(acc / x.size).toFloat()
    }

    companion object {
        const val SAMPLE_RATE = 16_000
        const val CHUNK_SAMPLES = 512
        const val PREVIEW_INTERVAL_MS = 2_500L
        const val PREVIEW_WINDOW_SECONDS = 12
        const val MAX_QUEUED_CHUNKS = 400
    }
}
