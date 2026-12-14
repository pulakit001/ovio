package com.ovio.mobile.notes

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.ovio.mobile.asr.ModelCatalog
import com.ovio.mobile.asr.ModelStore
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Capacitor bridge for the on-device notes model.
 *
 * The GGUF ships inside the APK. llama.cpp needs a real file path, so the
 * first call copies it out of the app package into app storage (a few
 * seconds), and every call after that uses the copy at once.
 *
 * The notes are written by a team of agents (see src/engine/notesAgents.js).
 * The phone model is asked one agent question at a time: begin() loads the
 * model, chat() answers one system+user prompt, end() frees the memory. The
 * older writeNotes() call stays for saved flows.
 */
@CapacitorPlugin(name = "OvioNotes")
class OvioNotesPlugin : Plugin() {

    private val model = ModelCatalog.notesLlm
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)
    private val answering = AtomicBoolean(false)
    private var destroyed = false

    override fun load() {
        ModelStore.init(context)
        ModelStore.addListener(progressListener)
        // Start unpacking in the background, so the first recording waits less.
        try {
            executor.execute { ModelStore.prepareNotes(model) }
        } catch (_: Throwable) {
        }
    }

    // ---------------------------------------------------------------- //
    // Status and files
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun status(call: PluginCall) {
        val result = JSObject()
        result.put("available", LocalLlm.available)
        result.put("name", model.displayName)
        result.put("downloaded", true)
        result.put("ready", ModelStore.notesReady(model))
        result.put("sizeBytes", model.sizeBytes)
        result.put("expectedBytes", model.sizeBytes)
        result.put("loaded", LocalLlm.isLoaded)
        result.put("busy", busy.get())
        call.resolve(result)
    }

    /** Copies the GGUF out of the APK if that has not happened yet. */
    @PluginMethod
    fun prepare(call: PluginCall) {
        try {
            executor.execute {
                val ok = ModelStore.prepareNotes(model)
                if (destroyed) return@execute
                if (ok) call.resolve(JSObject().put("ready", true))
                else call.reject("The notes model could not be unpacked from the app.")
            }
        } catch (t: Throwable) {
            call.reject(t.message ?: "The notes model did not start.")
        }
    }

    /** Nothing to download any more. Kept so older screens do not break. */
    @PluginMethod
    fun downloadModel(call: PluginCall) {
        prepare(call)
    }

    @PluginMethod
    fun deleteModel(call: PluginCall) {
        call.resolve(JSObject().put("deleted", false).put("builtIn", true))
    }

    // ---------------------------------------------------------------- //
    // Agent pipeline
    // ---------------------------------------------------------------- //

    /** Loads the model once for a whole pipeline of agent calls. */
    @PluginMethod
    fun begin(call: PluginCall) {
        if (!LocalLlm.available) {
            call.reject("This phone cannot run the notes model. A 64-bit phone is needed.")
            return
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("The notes model is still writing the last notes.")
            return
        }
        call.setKeepAlive(true)
        emit("state", JSObject().put("state", "loading"))
        executor.execute {
            try {
                if (!ModelStore.prepareNotes(model)) {
                    busy.set(false)
                    emit("state", JSObject().put("state", "failed"))
                    call.reject("The notes model could not be unpacked from the app. Install the app again.")
                    return@execute
                }
                if (!LocalLlm.isLoaded) {
                    val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
                    if (!LocalLlm.load(ModelStore.notesFile(model), model.contextTokens, threads)) {
                        busy.set(false)
                        emit("state", JSObject().put("state", "failed"))
                        call.reject("The notes model could not be loaded. Install the app again.")
                        return@execute
                    }
                }
                emit("state", JSObject().put("state", "writing"))
                call.resolve(JSObject().put("ready", true))
            } catch (t: Throwable) {
                busy.set(false)
                emit("state", JSObject().put("state", "failed"))
                call.reject(messageFor(t))
            }
        }
    }

    /** Answers one agent prompt. */
    @PluginMethod
    fun chat(call: PluginCall) {
        val system = call.getString("system") ?: ""
        val user = call.getString("user") ?: ""
        val maxTokens = call.getInt("maxTokens") ?: 600
        val think = call.getBoolean("think") ?: false
        if (user.isBlank()) {
            call.reject("The agent prompt was empty.")
            return
        }
        if (!LocalLlm.isLoaded) {
            call.reject("The notes model is not loaded. Start the notes again.")
            return
        }
        if (!answering.compareAndSet(false, true)) {
            call.reject("Another notes agent is still answering.")
            return
        }
        call.setKeepAlive(true)

        executor.execute {
            try {
                val prompt = buildPrompt(system, user, think)
                val sink = object : LocalLlm.Sink {
                    override fun onToken(text: String) {
                        if (text.isNotEmpty()) emit("token", JSObject().put("text", text))
                    }

                    override fun isCancelled(): Boolean = destroyed
                }
                val answer = LocalLlm.generate(prompt, maxTokens, sink)
                call.resolve(JSObject().put("text", cleanAnswer(answer)))
            } catch (t: Throwable) {
                call.reject(messageFor(t))
            } finally {
                answering.set(false)
            }
        }
    }

    /** Frees the model's memory after the last agent call. */
    @PluginMethod
    fun end(call: PluginCall) {
        executor.execute {
            try {
                LocalLlm.unload()
            } catch (_: Throwable) {
            } finally {
                busy.set(false)
                emit("state", JSObject().put("state", "idle"))
                call.resolve(JSObject().put("ended", true))
            }
        }
    }

    // ---------------------------------------------------------------- //
    // Single-call notes (kept for old saved flows)
    // ---------------------------------------------------------------- //

    @PluginMethod
    fun writeNotes(call: PluginCall) {
        val transcript = call.getString("transcript") ?: ""
        if (transcript.isBlank()) {
            call.reject("There is no transcript to write notes from.")
            return
        }
        if (!LocalLlm.available) {
            call.reject("This phone cannot run the notes model. A 64-bit phone is needed.")
            return
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("The notes model is still writing the last notes.")
            return
        }

        call.setKeepAlive(true)
        emit("state", JSObject().put("state", "loading"))

        executor.execute {
            try {
                if (!ModelStore.prepareNotes(model)) {
                    emit("state", JSObject().put("state", "failed"))
                    call.reject("The notes model could not be unpacked from the app. Install the app again.")
                    return@execute
                }
                if (!LocalLlm.isLoaded) {
                    val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
                    val ok = LocalLlm.load(ModelStore.notesFile(model), model.contextTokens, threads)
                    if (!ok) {
                        emit("state", JSObject().put("state", "failed"))
                        call.reject("The notes model could not be loaded. Install the app again.")
                        return@execute
                    }
                    emit("info", JSObject().put("message", "Notes model loaded."))
                }

                emit("state", JSObject().put("state", "writing"))
                val markdown = NotesWriter.write(
                    transcript = transcript,
                    onToken = { piece ->
                        if (piece.isNotEmpty()) emit("token", JSObject().put("text", piece))
                    },
                    cancelled = { destroyed },
                )

                if (markdown.isBlank()) {
                    emit("state", JSObject().put("state", "idle"))
                    call.reject("The notes model returned nothing. Try again.")
                    return@execute
                }

                emit("state", JSObject().put("state", "done"))
                emit("state", JSObject().put("state", "idle"))
                call.resolve(
                    JSObject()
                        .put("markdown", markdown)
                        .put("engine", "on-device")
                )
            } catch (t: Throwable) {
                emit("state", JSObject().put("state", "idle"))
                call.reject(messageFor(t))
            } finally {
                busy.set(false)
                // The model needs about 700 MB. Give the memory back, so the
                // speech model can load again for the next recording.
                LocalLlm.unload()
            }
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        LocalLlm.cancel()
        call.resolve(JSObject().put("cancelled", true))
    }

    // ---------------------------------------------------------------- //
    // Internals
    // ---------------------------------------------------------------- //

    private fun buildPrompt(system: String, user: String, think: Boolean): String = buildString {
        append("<|im_start|>system\n").append(system).append("\n<|im_end|>\n")
        append("<|im_start|>user\n").append(user).append("\n<|im_end|>\n")
        append("<|im_start|>assistant\n")
        if (think) {
            append(" thinking\n")
        } else {
            // An empty think block tells Qwen3 to answer at once.
            append(" thinking\n\n</think>\n")
        }
    }

    private fun cleanAnswer(text: String): String {
        val afterThink = if (text.contains("</think>")) text.substringAfterLast("</think>") else text
        return afterThink
            .replace(Regex("</?think>|<\\|im_(start|end)\\|>"), "")
            .replace(Regex("^\\s*```[a-z]*\\s*", RegexOption.IGNORE_CASE), "")
            .replace(Regex("```\\s*$"), "")
            .trim()
            .trimStart(':', '-', ' ')
            .trim()
    }

    private fun messageFor(t: Throwable): String = when (t) {
        is OutOfMemoryError ->
            "This phone ran out of memory while writing the notes. Close other apps and try again."
        else -> "The notes model failed: ${t.message ?: t.javaClass.simpleName}"
    }

    private val progressListener = object : ModelStore.Listener {
        override fun onProgress(target: String, fraction: Float, label: String) {
            val data = JSObject()
            data.put("target", target)
            data.put("fraction", fraction)
            data.put("label", label)
            emit("progress", data)
        }

        override fun onState(target: String, state: String, message: String) {
            val data = JSObject()
            data.put("target", target)
            data.put("state", state)
            data.put("message", message)
            emit("download", data)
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

    override fun handleOnDestroy() {
        destroyed = true
        ModelStore.removeListener(progressListener)
        try {
            LocalLlm.cancel()
        } catch (_: Throwable) {
        }
        executor.shutdownNow()
        super.handleOnDestroy()
    }
}
