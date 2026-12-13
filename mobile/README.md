# Ovio Mobile

The phone version of Ovio. It records, transcribes and writes notes in the
mobile browser. It lives on its own branch (`mobile`) in its own folder, so the
desktop app in the repository root is not changed.

## What is different

| | Desktop | Mobile |
|---|---|---|
| Speech engine | NVIDIA Parakeet TDT through a local Python server, 2.5 GB model | The phone's speech engine (Web Speech API), no model download |
| Notes engine | Qwen 2.5 GGUF, 1.1–4.7 GB, or OpenRouter | On-device extractive writer (no download, no key), or OpenRouter |
| Storage | JSON files in the app data folder | IndexedDB in the browser |
| Layout | Window chrome, left sidebar, mouse + keyboard | Bottom tab bar, full-height screens, 44px touch targets, safe-area insets |
| Install | DMG / EXE / AppImage | Open the URL, or "Add to Home screen" |

The on-device notes engine is not a language model. It scores the sentences of
the transcript by keyword weight and position, then sorts them into overview,
key points, decisions, action items and open questions. It cannot invent a
detail, because every line comes from the transcript.

## Run it

```bash
cd mobile
npm install
npm run dev        # http://localhost:3000
npm run build      # static files in mobile/dist
```

The microphone needs a secure context. `localhost` counts; a phone on your
network needs HTTPS, so use a tunnel or deploy `mobile/dist` to any static host.

## Use it

1. Open **Record** and tap the mic. Allow the microphone.
2. Speak. Sentences appear live.
3. Tap stop. Ovio writes the notes and opens the recording.
4. **Library** holds every recording; search covers titles and transcripts.
5. **Settings** has theme, speech language and the notes engine.

On browsers without a speech engine (for example Firefox), the Record screen
offers "Paste a transcript instead". That path still writes notes.

## Privacy

- Transcript and notes stay in the browser unless cloud notes are on.
- Cloud notes send transcript text and your OpenRouter key to OpenRouter only.
- The key is kept in this browser's local storage. Use a key you can rotate.
