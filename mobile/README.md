# Ovio Mobile

The phone version of Ovio. It records, transcribes and writes notes in the
mobile browser. It lives on its own branch (`mobile`) in its own folder, so the
desktop app in the repository root is not changed.

## What is different

| | Desktop | Mobile |
|---|---|---|
| Speech engine | NVIDIA Parakeet TDT through a local Python server, 2.5 GB model | NVIDIA Parakeet TDT inside the APK (English), plus Whisper medium inside the APK for Hindi to English |
| Notes engine | Qwen 2.5 GGUF, 1.1–4.7 GB, or OpenRouter | Qwen3 0.6B (4-bit, 380 MB, inside the APK) through llama.cpp, the extractive writer, or OpenRouter |
| Storage | JSON files in the app data folder | IndexedDB in the browser |
| Layout | Window chrome, left sidebar, mouse + keyboard | Bottom tab bar, full-height screens, 44px touch targets, safe-area insets |
| Install | DMG / EXE / AppImage | Open the URL, or "Add to Home screen" |

## The three models: all inside the APK

1. **English speech.** Parakeet TDT 0.6B v3 (int8 ONNX), about 641 MB. Fast, it
   shows the words while you talk.
2. **Hindi speech, English text.** Whisper medium (int8 ONNX), about 903 MB. It
   reads Hindi speech and writes English, so the transcript and the notes are
   in English.
3. **Notes.** Qwen3 0.6B, 4-bit (Q4_K_M), about 379 MB, through llama.cpp.

The APK is about 2.0 GB and needs about 4.2 GB of free space to install.
There is no download in the app: the English and Hindi models are read from the
app package, and the notes model is copied out of the package once on the first
start (a few seconds) because llama.cpp needs a real file path.

The APK is kept under 2 GiB on purpose. A single APK larger than 2,147,483,647
bytes fails to install on Android 9 and newer, because the signature check
overflows.

The two large model files are not in git. `scripts/fetch-models.sh` downloads
them into `android/app/src/main/assets/models/`, or into a folder you pass as
the first argument. A build can take them from outside the project:

```bash
scripts/fetch-models.sh /tmp/ovio-assets
cd android && OVIO_ASSET_DIR=/tmp/ovio-assets ./gradlew assembleDebug
```

The English model is already committed under `assets/models/`, so only the
other two files are needed.

`scripts/build-llama-android.sh` rebuilds the llama.cpp libraries for arm64
phones. The built files are kept in `jniLibs/`, so a normal APK build needs no
NDK.

## Run it

```bash
cd mobile
npm install
npm run dev        # http://localhost:3000
npm run build      # static files in mobile/dist
```

The microphone needs a secure context. `localhost` counts; a phone on your
network needs HTTPS, so use a tunnel or deploy `mobile/dist` to any static host.
The installed app does not need this: it runs from its own WebView origin.

## Use it

1. Open **Record** and tap the mic. Allow the microphone.
2. Speak. Sentences appear live.
3. Tap stop. Ovio writes the notes and opens the recording.
4. **Library** holds every recording; search covers titles and transcripts.
5. **Settings** has theme, speech language and the notes engine.

On browsers without a speech engine (for example Firefox), the Record screen
offers "Paste a transcript instead". That path still writes notes.

## Build the Android app (APK)

The installed app is a Capacitor shell around the same web build. The Android
WebView has no Web Speech API, so the app calls Android's own speech service
through `@capacitor-community/speech-recognition`. The repo's root `android/`
app is a different project and is not used here.

You need a JDK 21 and the Android SDK (platform 35, build-tools 35).

```bash
cd mobile
npm install
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

The build needs about 3 GB of heap for the asset step (`org.gradle.jvmargs` in
`android/gradle.properties`).

The APK lands at `android/app/build/outputs/apk/debug/app-debug.apk`. It is a
debug build, signed with the debug key, so Android asks you to allow installs
from this source. For a store build, make a release keystore and run
`./gradlew assembleRelease`.

`npm run apk` does the build, the sync and the Gradle step in one go.

## Privacy

- Transcript and notes stay in the browser unless cloud notes are on.
- Cloud notes send transcript text and your OpenRouter key to OpenRouter only.
- The key is kept in this browser's local storage. Use a key you can rotate.
