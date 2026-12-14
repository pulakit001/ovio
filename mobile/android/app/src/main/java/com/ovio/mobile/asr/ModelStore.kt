package com.ovio.mobile.asr

import android.content.Context
import android.util.Log
import java.io.File
import java.io.IOException
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Where the models live.
 *
 * Every model ships inside the APK, so there is no download and no network
 * code here. The two speech models are read straight from the app package by
 * sherpa-onnx. The notes model is a GGUF, and llama.cpp needs a real file
 * path, so it is unpacked from the assets once into app storage and kept.
 */
object ModelStore {

    private const val TAG = "OvioModels"

    interface Listener {
        fun onProgress(target: String, fraction: Float, label: String)
        fun onState(target: String, state: String, message: String)
    }

    private val listeners = CopyOnWriteArrayList<Listener>()
    private val preparing = AtomicBoolean(false)
    private val lock = Any()
    private lateinit var context: Context
    private lateinit var bundled: BundledModel

    fun init(appContext: Context) {
        if (!::context.isInitialized) {
            context = appContext.applicationContext
            bundled = BundledModel(context)
        }
    }

    fun addListener(listener: Listener) {
        listeners.add(listener)
    }

    fun removeListener(listener: Listener) {
        listeners.remove(listener)
    }

    private fun emitProgress(target: String, fraction: Float, label: String) {
        for (listener in listeners) {
            try {
                listener.onProgress(target, fraction.coerceIn(0f, 1f), label)
            } catch (_: Throwable) {
            }
        }
    }

    private fun emitState(target: String, state: String, message: String) {
        for (listener in listeners) {
            try {
                listener.onState(target, state, message)
            } catch (_: Throwable) {
            }
        }
    }

    // ---------------------------------------------------------------- //
    // Speech models: read from the APK
    // ---------------------------------------------------------------- //

    fun speechReady(model: SpeechModel): Boolean = bundled.isComplete(model)

    fun speechSize(model: SpeechModel): Long = bundled.sizeBytes(model)

    fun speechAssetPath(model: SpeechModel, fileName: String): String =
        bundled.assetPath(model, fileName)

    fun vadAssetPath(): String = bundled.vadAssetPath()

    // ---------------------------------------------------------------- //
    // Notes model: unpacked once from the APK
    // ---------------------------------------------------------------- //

    const val NOTES_TARGET = "notes"

    fun notesDir(): File = File(context.filesDir, "${ModelCatalog.MODEL_ROOT}/llm")

    fun notesFile(model: LlmModel): File = File(notesDir(), model.fileName)

    /** True when the GGUF is on disk and its size is right. */
    fun notesReady(model: LlmModel): Boolean {
        val file = notesFile(model)
        return file.isFile && file.length() == model.sizeBytes
    }

    /**
     * Copies the GGUF out of the APK the first time it is needed. Safe to call
     * from any thread and any number of times: the work happens once.
     */
    fun prepareNotes(model: LlmModel = ModelCatalog.notesLlm): Boolean {
        if (notesReady(model)) return true
        if (!preparing.compareAndSet(false, true)) {
            // Another caller is doing it. Wait for that one to finish.
            val file = notesFile(model)
            repeat(600) {
                if (notesReady(model)) return true
                if (!preparing.get()) return file.isFile && file.length() == model.sizeBytes
                try {
                    Thread.sleep(200)
                } catch (_: InterruptedException) {
                    return false
                }
            }
            return notesReady(model)
        }

        try {
            synchronized(lock) {
                if (notesReady(model)) return true
                val target = notesFile(model)
                target.parentFile?.mkdirs()
                val free = target.parentFile?.usableSpace ?: 0L
                if (free in 1 until model.sizeBytes) {
                    emitState(
                        NOTES_TARGET,
                        "failed",
                        "This phone needs ${(model.sizeBytes - free) / (1024 * 1024)} MB more free space for the notes model.",
                    )
                    return false
                }

                emitProgress(NOTES_TARGET, 0f, "Unpacking the notes model")
                val part = File(target.absolutePath + ".part")
                if (part.exists()) part.delete()

                val total = try {
                    context.assets.openFd(model.assetPath).use { it.length }
                } catch (_: Throwable) {
                    model.sizeBytes
                }

                var written = 0L
                var reported = 0L
                context.assets.open(model.assetPath).use { input ->
                    part.outputStream().use { output ->
                        val buffer = ByteArray(1 shl 20)
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                            written += read
                            if (total > 0 && written - reported > 8L * 1024 * 1024) {
                                reported = written
                                emitProgress(
                                    NOTES_TARGET,
                                    written.toFloat() / total,
                                    "Unpacking the notes model",
                                )
                            }
                        }
                        output.flush()
                    }
                }

                if (part.length() != model.sizeBytes) {
                    part.delete()
                    emitState(NOTES_TARGET, "failed", "The notes model did not copy out of the app.")
                    return false
                }
                if (!part.renameTo(target)) {
                    part.delete()
                    emitState(NOTES_TARGET, "failed", "The notes model could not be saved.")
                    return false
                }
                emitProgress(NOTES_TARGET, 1f, "Notes model ready")
                emitState(NOTES_TARGET, "done", "The notes model is ready on this phone.")
                Log.i(TAG, "notes model unpacked: ${target.length()} bytes")
                return true
            }
        } catch (t: Throwable) {
            Log.w(TAG, "notes model unpack failed: ${t.message}")
            emitState(NOTES_TARGET, "failed", t.message ?: "The notes model could not be unpacked.")
            return false
        } finally {
            preparing.set(false)
        }
    }

    /** Removes the unpacked copy. The APK still holds the model. */
    fun deleteUnpackedNotes(model: LlmModel = ModelCatalog.notesLlm) {
        try {
            notesFile(model).delete()
            File(notesFile(model).absolutePath + ".part").delete()
        } catch (t: Throwable) {
            Log.w(TAG, "delete failed: ${t.message}")
        }
    }

    @Suppress("unused")
    private fun fail(message: String): Nothing = throw IOException(message)
}
