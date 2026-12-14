package com.ovio.mobile.asr

import android.Manifest
import com.getcapacitor.JSArray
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
 * Capacitor bridge for on-device speech recognition.
 *
 * Both speech models are inside the APK, so nothing is downloaded here. The
 * plugin reports which models this build has, and starts and stops the mic.
 *
 * All heavy work runs on a private executor; every JS notification is posted
 * back onto the bridge thread, because Capacitor does not promise that
 * notifyListeners is thread safe.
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

    private val asrExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    private var recognizer: StreamingRecognizer? = null
    private var recognizerModelId: String? = null
    private val busy = AtomicBoolean(false)
    private var destroyed = false
    private var recording = false

    override fun load() {
        ModelStore.init(context)
    }

    // ---------------------------------------------------------------- //
    // Models
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val models = JSArray()
        for (model in ModelCatalog.speechModels) {
            models.put(modelJson(model))
        }
        val result = JSObject()
        result.put("native", true)
        result.put("models", models)
        result.put("engine", if (recognizer != null) "loaded" else "unloaded")
        result.put("engineModel", recognizerModelId ?: "")
        result.put("recording", recording)
        result.put("bundled", true)
        result.put("downloaded", ModelStore.speechReady(ModelCatalog.parakeet))
        result.put("modelName", ModelCatalog.parakeet.displayName)
        call.resolve(result)
    }

    private fun modelJson(model: SpeechModel): JSObject = JSObject().apply {
        put("id", model.id)
        put("name", model.displayName)
        put("description", model.description)
        put("kind", "bundled")
        put("builtIn", true)
        put("ready", ModelStore.speechReady(model))
        put("sizeBytes", ModelStore.speechSize(model))
        put("language", model.language)
        put("english", model.english)
        put("target", "speech:${model.id}")
    }

    /** Nothing to download any more. Kept so older screens do not break. */
    @PluginMethod
    fun downloadModel(call: PluginCall) {
        call.resolve(JSObject().put("ready", true).put("builtIn", true))
    }

    /** Removing a model would break the app, so this only reports success. */
    @PluginMethod
    fun deleteModel(call: PluginCall) {
        call.resolve(JSObject().put("deleted", false).put("builtIn", true))
    }

    /**
     * Frees the speech model. The Hindi model needs about 1.6 GB while it is
     * loaded, and the notes model needs about 700 MB. Releasing one before the
     * other starts keeps both out of a low-memory kill.
     */
    @PluginMethod
    fun unload(call: PluginCall) {
        asrExecutor.executeSafely(call) {
            try {
                stopEngine()
                if (!destroyed) call.resolve(JSObject().put("unloaded", true))
            } catch (t: Throwable) {
                if (!destroyed) call.reject(t.message ?: "Could not unload the speech model.")
            }
        }
    }

    /** Kept for the older screens. Every model is in the app. */
    @PluginMethod
    fun download(call: PluginCall) {
        call.resolve(JSObject().put("downloaded", true))
    }

    // ---------------------------------------------------------------- //
    // Recording
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun start(call: PluginCall) {
        val model = ModelCatalog.speech(call.getString("modelId"))
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Microphone permission is needed. Tap record again and allow it.")
            return
        }
        if (!ModelStore.speechReady(model)) {
            call.reject("The speech model is missing from this build. Install the app again.")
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
                // A different model needs a different engine.
                if (recognizer != null && recognizerModelId != model.id) {
                    stopEngine()
                }
                val engine = recognizer ?: loadEngine(model)
                started = engine.start()
                if (started) {
                    recognizer = engine
                    recognizerModelId = model.id
                    recording = true
                }
            } catch (t: Throwable) {
                // OutOfMemoryError lands here when the phone is too small for
                // the model; the message must tell the user what happened.
                failure = t
                recognizer = null
                recognizerModelId = null
            } finally {
                busy.set(false)
            }

            if (destroyed) return@executeSafely
            if (started) {
                call.resolve(JSObject().put("recording", true).put("modelId", model.id))
            } else {
                val message = when {
                    failure is OutOfMemoryError ->
                        "This phone does not have enough memory for this model. Close other apps and try again."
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

    private fun loadEngine(model: SpeechModel): StreamingRecognizer {
        emit("state", JSObject().put("state", "loading"))
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
        val engine = StreamingRecognizer(context, model, engineListener, asrThreads = threads)
        emit("state", JSObject().put("state", "ready"))
        return engine
    }

    private fun stopEngine() {
        try {
            recognizer?.close()
        } catch (_: Throwable) {
        }
        recognizer = null
        recognizerModelId = null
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

        override fun onInfo(message: String) {
            emit("info", JSObject().put("message", message))
        }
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
        // Do not close the engine while a large load is in flight: shutting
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
        asrExecutor.shutdownNow()
        super.handleOnDestroy()
    }
}
