import { useState } from "react";
import { CLOUD_MODELS } from "../engine/notes";
import { LANGUAGES, dictateOnce, isNativeApp, nativeDiagnostics, speechSupported } from "../engine/speech";

export default function SettingsScreen({ settings, update, count, onClearAll }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState("");
  const [diag, setDiag] = useState("");
  const [testing, setTesting] = useState(false);

  const testService = async () => {
    setTesting(true);
    setDiag("Checking…");
    try {
      if (!isNativeApp()) {
        setDiag("This is the browser version, not the installed app.");
        return;
      }
      const result = await nativeDiagnostics();
      setDiag(
        `Service available: ${result.available ? "yes" : "no"} · Microphone: ${result.permission || "unknown"} · Listening: ${result.listening ? "yes" : "no"}`
      );
    } catch (error) {
      setDiag(error?.message || "The test failed.");
    } finally {
      setTesting(false);
    }
  };

  const testDictation = async () => {
    setTesting(true);
    setDiag("Speak in the Android dialog…");
    try {
      const text = await dictateOnce(settings.lang);
      setDiag(text ? `Heard: “${text}”` : "The dialog closed with no words.");
    } catch (error) {
      setDiag(`Dictation failed: ${error?.message || "unknown error"}`);
    } finally {
      setTesting(false);
    }
  };

  const clear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await onClearAll();
    setConfirmClear(false);
    setMessage("All recordings were deleted from this browser.");
  };

  return (
    <div className="screen">
      <div className="stack" style={{ gap: 8 }}>
        <div className="eyebrow">Settings</div>
        <h1 className="display small">Make it yours</h1>
      </div>

      <div className="card stack">
        <div className="label">Appearance</div>
        <div className="segmented">
          <button
            className={`seg${settings.theme === "dark" ? " active" : ""}`}
            onClick={() => update({ theme: "dark" })}
          >
            Dark
          </button>
          <button
            className={`seg${settings.theme === "light" ? " active" : ""}`}
            onClick={() => update({ theme: "light" })}
          >
            Light
          </button>
        </div>
      </div>

      <div className="card stack">
        <div className="label">Speech language</div>
        <select
          className="select"
          value={settings.lang}
          onChange={(event) => update({ lang: event.target.value })}
          aria-label="Speech language"
        >
          {LANGUAGES.map((language) => (
            <option key={language.id} value={language.id}>
              {language.label}
            </option>
          ))}
        </select>
        <div className="tiny">
          {speechSupported()
            ? "The phone's speech engine listens in this language."
            : "This browser has no speech engine. Live recording is off; you can still save notes from text."}
        </div>
      </div>

      <div className="card stack">
        <div className="label">Speech service test</div>
        <div className="tiny">
          If live recording shows no words, run these two tests and tell me the result.
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn small quiet" onClick={testService} disabled={testing}>
            Check service
          </button>
          <button className="btn small ghost" onClick={testDictation} disabled={testing}>
            Speak a test line
          </button>
        </div>
        {diag && <div className="notice">{diag}</div>}
      </div>

      <div className="card stack">
        <div className="label">Notes engine</div>
        <div className="segmented">
          <button
            className={`seg${settings.notesProvider === "on-device" ? " active" : ""}`}
            onClick={() => update({ notesProvider: "on-device" })}
          >
            On-device
          </button>
          <button
            className={`seg${settings.notesProvider === "cloud" ? " active" : ""}`}
            onClick={() => update({ notesProvider: "cloud" })}
          >
            Cloud
          </button>
        </div>

        {settings.notesProvider === "on-device" ? (
          <div className="tiny">
            Finds the important sentences in the transcript and sorts them into overview, key
            points, decisions, action items and open questions. No model download, no network,
            and it never invents a detail.
          </div>
        ) : (
          <div className="stack">
            <div className="tiny">
              A cloud model writes fuller notes. Only the transcript text is sent. Get a key at
              openrouter.ai.
            </div>
            <input
              className="input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="OpenRouter API key"
              value={settings.apiKey}
              onChange={(event) => update({ apiKey: event.target.value.trim() })}
            />
            <select
              className="select"
              value={settings.cloudModel}
              onChange={(event) => update({ cloudModel: event.target.value })}
              aria-label="Cloud model"
            >
              {CLOUD_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
            {!settings.apiKey && (
              <div className="tiny">Without a key, Ovio uses the on-device engine.</div>
            )}
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="row between">
          <div className="label">Storage</div>
          <span className="badge">{count} saved</span>
        </div>
        <div className="tiny">
          Recordings live in this browser's database. Clearing your browser data deletes them.
        </div>
        <button className="btn danger block small" onClick={clear} onBlur={() => setConfirmClear(false)}>
          {confirmClear ? "Tap again to delete everything" : "Delete all recordings"}
        </button>
      </div>

      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}

      <div className="stack" style={{ paddingBottom: 16 }}>
        <div className="label">About Ovio Mobile</div>
        <div className="tiny">
          This is the phone version of Ovio. It has its own engine: the device speaks, the browser
          writes the words, and the notes are made on the phone. The desktop app keeps its Parakeet
          and Qwen models — those are too heavy for a phone.
        </div>
        <div className="tiny">Version 0.1.0</div>
      </div>
    </div>
  );
}
