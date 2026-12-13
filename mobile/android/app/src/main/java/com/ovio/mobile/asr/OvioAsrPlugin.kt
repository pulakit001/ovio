package com.ovio.mobile.asr

import android.Manifest
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Capacitor bridge for the on-device speech model.
 *
 * JS uses four calls (getStatus, download, start, stop) and receives four
 * events (progress, partial, final, error, state). All heavy work runs on a
 * private executor; every JS notification is posted back onto the bridge
 * thread, because Capacitor does not promise that notifyListeners is thread
 * safe.
 */
@CapacitorPlugin(
    name = "OvioAsr",
    permissions = [
        Permission(
            strings = [Manifest.permission.RECORD_AUDIO],
            alias = "microphone",
        )
    ],
)
class OvioAsrPlugin : Plugin() {

    private val option = ModelCatalog.parakeet
    private lateinit var downloader: ModelDownloader

    private val downloadExecutor = Executors.newSingleThreadExecutor()
    private val asrExecutor = Executors.newSingleThreadExecutor()

    private var recognizer: StreamingRecognizer? = null
    private val downloading = AtomicBoolean(false)
    private val busy = AtomicBoolean(false)
    private var destroyed = false
    private var recording = false

    override fun load() {
        downloader = ModelDownloader(context)
    }

    // ---------------------------------------------------------------- //
    // Status
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val modelReady = downloader.isModelComplete(option) && downloader.isVadComplete()
        val result = JSObject()
        result.put("native", true)
        result.put("modelId", option.id)
        result.put("modelName", option.displayName)
        result.put("downloaded", modelReady)
        result.put("downloading", downloading.get())
        result.put("sizeBytes", downloader.modelSizeBytes(option))
        result.put("engine", if (recognizer != null) "loaded" else "unloaded")
        result.put("recording", recording)
        call.resolve(result)
    }

    // ---------------------------------------------------------------- //
    // Model download
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun download(call: PluginCall) {
        if (destroyed) {
            call.reject("The app is closing. Try again.")
            return
        }
        if (downloader.isModelComplete(option) && downloader.isVadComplete()) {
            call.resolve(JSObject().put("downloaded", true))
            return
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("The model is already downloading.")
            return
        }

        downloadExecutor.executeSafely(call) {
            try {
                if (!downloader.isVadComplete()) {
                    emitProgress(0.0, "Voice activity model")
                    val vad = downloader.downloadVad { done, total ->
                        emitProgress(
                            if (total > 0) done.toDouble() / total else null,
                            "Voice activity model",
                        )
                    }
                    vad.exceptionOrNull()?.let { throw it }
                }

                val model = downloader.downloadOption(option) { progress ->
                    emitProgress(
                        progress.overallFraction()?.toDouble(),
                        "${progress.currentFileName} (${progress.fileIndex + 1}/${progress.fileCount})",
                    )
                }
                model.exceptionOrNull()?.let { throw it }

                emitProgress(1.0, "Model ready")
                if (!destroyed) call.resolve(JSObject().put("downloaded", true))
            } catch (t: Throwable) {
                emit("error", JSObject().put("message", "Download failed: ${t.message ?: "unknown error"}"))
                if (!destroyed) call.reject(t.message ?: "Download failed")
            } finally {
                downloading.set(false)
            }
        }
    }

    @PluginMethod
    fun deleteModel(call: PluginCall) {
        asrExecutor.executeSafely(call) {
            try {
                stopEngine()
                val removed = downloader.deleteModelDir(option)
                if (!destroyed) call.resolve(JSObject().put("deleted", removed))
            } catch (t: Throwable) {
                if (!destroyed) call.reject(t.message ?: "Could not delete the model")
            }
        }
    }

    // ---------------------------------------------------------------- //
    // Recording
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun start(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Microphone permission is needed. Tap record again and allow it.")
            return
        }
        if (!downloader.isModelComplete(option) || !downloader.isVadComplete()) {
            call.reject("The speech model is not downloaded yet.")
            return
        }
        if (recording) {
            call.resolve(JSObject().put("recording", true))
            return
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("The speech model is still loading. Try again in a moment.")
            return
        }

        asrExecutor.executeSafely(call) {
            var started = false
            var failure: Throwable? = null
            try {
                val engine = recognizer ?: loadEngine()
                started = engine.start()
                if (started) {
                    recognizer = engine
                    recording = true
                }
            } catch (t: Throwable) {
                // OutOfMemoryError lands here when the phone is too small for
                // the model; the message must tell the user what happened.
                failure = t
                recognizer = null
            } finally {
                busy.set(false)
            }

            if (destroyed) return@executeSafely
            if (started) {
                call.resolve(JSObject().put("recording", true))
            } else {
                val message = when {
                    failure is OutOfMemoryError ->
                        "This phone does not have enough memory for the speech model. Close other apps and try again."
                    failure != null ->
                        "The speech model could not start: ${failure.message ?: "unknown error"}"
                    else -> "The microphone did not start."
                }
                emit("error", JSObject().put("message", message))
                emit("state", JSObject().put("state", "failed"))
                call.reject(message)
            }
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        asrExecutor.executeSafely(call) {
            try {
                recognizer?.stop()
                recording = false
                if (!destroyed) call.resolve(JSObject().put("recording", false))
            } catch (t: Throwable) {
                if (!destroyed) call.reject(t.message ?: "Could not stop the microphone")
            }
        }
    }

    // ---------------------------------------------------------------- //
    // Internals
    // ---------------------------------------------------------------- //

    private fun loadEngine(): StreamingRecognizer {
        emit("state", JSObject().put("state", "loading"))
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
        val engine = StreamingRecognizer(context, option, engineListener, asrThreads = threads)
        emit("state", JSObject().put("state", "ready"))
        return engine
    }

    private fun stopEngine() {
        try {
            recognizer?.close()
        } catch (_: Throwable) {
        }
        recognizer = null
        recording = false
    }

    private val engineListener = object : StreamingRecognizer.Listener {
        override fun onPartialTranscript(text: String) {
            emit("partial", JSObject().put("text", text))
        }

        override fun onConfirmedTranscript(text: String) {
            emit("final", JSObject().put("text", text))
        }

        override fun onAmplitude(rms: Float) {
            // Not sent to JS on every chunk: one event per 32 ms is wasted work.
        }

        override fun onError(message: String) {
            emit("error", JSObject().put("message", message))
        }
    }

    private fun emitProgress(fraction: Double?, label: String) {
        val data = JSObject()
        data.put("label", label)
        if (fraction != null) data.put("fraction", fraction)
        emit("progress", data)
    }

    private fun emit(event: String, data: JSObject) {
        if (destroyed) return
        execute {
            if (!destroyed) {
                try {
                    notifyListeners(event, data)
                } catch (_: Throwable) {
                }
            }
        }
    }

    /**
     * A late call after teardown must reject, not throw
     * RejectedExecutionException on the Capacitor plugin thread (that would
     * crash the app).
     */
    private fun ExecutorService.executeSafely(call: PluginCall, block: () -> Unit) {
        if (destroyed) {
            call.reject("The app is closing. Try again.")
            return
        }
        try {
            execute(block)
        } catch (t: Throwable) {
            call.reject("The app is closing. Try again.")
        }
    }

    override fun handleOnDestroy() {
        destroyed = true
        // Do not close the engine while a 650 MB load is in flight: shutting
        // down a native ONNX session mid-load can segfault.
        if (!busy.get()) {
            try {
                recognizer?.close()
            } catch (_: Throwable) {
            }
            recognizer = null
        }
        try {
            removeAllListeners(null)
        } catch (_: Throwable) {
        }
        downloadExecutor.shutdownNow()
        asrExecutor.shutdownNow()
        super.handleOnDestroy()
    }
}
