package com.ovio.mobile.notes

import android.util.Log
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The on-device language model that writes the notes.
 *
 * llama.cpp does the work. The GGUF ships inside the APK and is unpacked to
 * app storage once (ModelStore.prepareNotes), because llama.cpp needs a real
 * file path. Every call is guarded by a lock in the native layer, so only one
 * answer is written at a time.
 */
object LocalLlm {

    private const val TAG = "OvioNotes"
    private val cancelFlag = AtomicBoolean(false)

    @Volatile
    private var loaded = false

    val isLoaded: Boolean get() = loaded

    /** Receives the answer while it is written. */
    interface Sink {
        fun onToken(text: String)
        fun isCancelled(): Boolean
    }

    fun load(modelFile: File, contextTokens: Int, threads: Int): Boolean {
        if (!modelFile.isFile || modelFile.length() <= 0) {
            Log.w(TAG, "model file missing: ${modelFile.absolutePath}")
            return false
        }
        val ok = try {
            nativeLoad(modelFile.absolutePath, contextTokens, threads)
        } catch (t: Throwable) {
            Log.e(TAG, "native load failed", t)
            false
        }
        loaded = ok
        return ok
    }

    fun countTokens(text: String): Int = try {
        nativeCountTokens(text)
    } catch (_: Throwable) {
        0
    }

    /** Writes an answer for [prompt]. Returns the full text. */
    fun generate(prompt: String, maxTokens: Int, sink: Sink? = null): String {
        cancelFlag.set(false)
        return try {
            nativeGenerate(prompt, maxTokens, sink) ?: ""
        } catch (t: Throwable) {
            Log.e(TAG, "generate failed", t)
            ""
        }
    }

    fun cancel() {
        cancelFlag.set(true)
        try {
            nativeCancel()
        } catch (_: Throwable) {
        }
    }

    fun unload() {
        try {
            nativeFree()
        } catch (_: Throwable) {
        }
        loaded = false
    }

    /** True when this phone can load the native library at all (64-bit only). */
    val available: Boolean by lazy {
        try {
            System.loadLibrary("ovio_llm")
            true
        } catch (t: Throwable) {
            Log.w(TAG, "notes engine not available: ${t.message}")
            false
        }
    }

    private external fun nativeLoad(path: String, contextTokens: Int, threads: Int): Boolean
    private external fun nativeGenerate(prompt: String, maxTokens: Int, sink: Sink?): String?
    private external fun nativeCountTokens(text: String): Int
    private external fun nativeCancel()
    private external fun nativeFree()
}
