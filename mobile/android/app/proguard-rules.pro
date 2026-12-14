# Release build keep rules.
# sherpa-onnx reads Kotlin/Kotlin-facing fields by name from native code, and
# Capacitor loads the plugin class by reflection. Shrinking must not touch them.
-keep class com.k2fsa.sherpa.onnx.** { *; }
-keep class ai.onnxruntime.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class com.ovio.mobile.asr.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public <methods>;
}
