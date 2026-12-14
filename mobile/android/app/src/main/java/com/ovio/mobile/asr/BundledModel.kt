package com.ovio.mobile.asr

import android.content.Context
import java.io.File
import java.io.IOException

/**
 * Finds and, when needed, unpacks the speech model that ships in the APK.
 *
 * The model files are assets. sherpa-onnx can read them straight from the
 * AssetManager, so normally nothing is copied. If the assets cannot be read
 * (an odd build, a compressed entry), the same files are copied once into
 * filesDir/models/ and loaded from there.
 */
class BundledModel(private val context: Context) {

    private fun folder(option: SpeechModel): String = option.bundleDirectory ?: ""

    fun assetPath(option: SpeechModel, fileName: String): String =
        "${ModelCatalog.ASSET_ROOT}/${folder(option)}/$fileName"

    fun vadAssetPath(): String = "${ModelCatalog.ASSET_ROOT}/${ModelCatalog.VAD_FILE_NAME}"

    /** True when every file the engine needs is inside the APK. */
    fun isComplete(option: SpeechModel): Boolean =
        option.fileNames.all { assetExists(assetPath(option, it)) } && assetExists(vadAssetPath())

    /** Real size of the bundled files, or the known size when it cannot be measured. */
    fun sizeBytes(option: SpeechModel): Long {
        var total = 0L
        for (path in option.fileNames.map { assetPath(option, it) } + vadAssetPath()) {
            val length = assetLength(path)
            if (length <= 0) return option.sizeBytes
            total += length
        }
        return total
    }

    fun assetExists(path: String): Boolean = try {
        context.assets.open(path).use { true }
    } catch (_: Throwable) {
        false
    }

    private fun assetLength(path: String): Long = try {
        context.assets.openFd(path).use { it.length }
    } catch (_: Throwable) {
        try {
            context.assets.open(path).use { input ->
                val buffer = ByteArray(1 shl 16)
                var total = 0L
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    total += read
                }
                total
            }
        } catch (_: Throwable) {
            -1L
        }
    }

    fun extractedDir(option: SpeechModel): File =
        File(context.filesDir, ModelCatalog.MODEL_ROOT + "/" + folder(option))

    fun extractedVadFile(): File =
        File(context.filesDir, ModelCatalog.MODEL_ROOT + "/" + ModelCatalog.VAD_FILE_NAME)

    fun extractedComplete(option: SpeechModel): Boolean =
        option.fileNames.all { File(extractedDir(option), it).length() > 0 } &&
            extractedVadFile().length() > 0

    /** Copies every model file from the assets into filesDir. Returns the model dir. */
    fun extract(option: SpeechModel, onProgress: (String) -> Unit = {}): File {
        val dir = extractedDir(option)
        dir.mkdirs()
        option.fileNames.forEach { name ->
            onProgress("Unpacking $name")
            copyAsset(assetPath(option, name), File(dir, name))
        }
        onProgress("Unpacking ${ModelCatalog.VAD_FILE_NAME}")
        copyAsset(vadAssetPath(), extractedVadFile())
        return dir
    }

    private fun copyAsset(assetPath: String, target: File) {
        if (target.length() > 0) return
        target.parentFile?.mkdirs()
        val part = File(target.absolutePath + ".part")
        context.assets.open(assetPath).use { input ->
            part.outputStream().use { output ->
                val buffer = ByteArray(1 shl 20)
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    output.write(buffer, 0, read)
                }
                output.flush()
            }
        }
        if (part.length() <= 0) throw IOException("Could not write ${target.name}")
        if (!part.renameTo(target)) {
            part.delete()
            throw IOException("Could not finish ${target.name}")
        }
    }
}
