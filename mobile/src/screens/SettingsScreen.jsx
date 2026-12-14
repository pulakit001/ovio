import { useCallback, useEffect, useState } from "react";
import { CLOUD_MODELS, getNotesModelStatus, onNotesModelEvent } from "../engine/notes";
import { LANGUAGES, isNativeApp, speechSupported } from "../engine/speech";
import { getSpeechModels } from "../engine/asr";

function formatSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb > 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

export default function SettingsScreen({ settings, update, count, onClearAll }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState("");
  const native = isNativeApp();

  const [models, setModels] = useState([]);
  const [notes, setNotes] = useState({
    available: true,
    downloaded: true,
    ready: false,
    sizeBytes: 0,
    expectedBytes: 0,
    name: "Qwen3 0.6B",
  });
  // target -> { fraction, label, state }: the notes model is unpacked once.
  const [downloads, setDownloads] = useState({});
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!native) return;
    const [speech, notesStatus] = await Promise.all([getSpeechModels(), getNotesModelStatus()]);
    setModels(speech.models || []);
    setNotes(notesStatus);
    if (speech.error) setError(speech.error);
  }, [native]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!native) return undefined;
    const apply = (event) => {
      if (!event.target) return;
      setDownloads((previous) => ({
        ...previous,
        [event.target]: {
          fraction: event.type === "progress" ? event.fraction : previous[event.target]?.fraction || 0,
          label: event.label || previous[event.target]?.label || "",
          state: event.type === "state" ? event.state : previous[event.target]?.state || "busy",
        },
      }));
      if (event.type === "state" && (event.state === "done" || event.state === "failed")) {
        if (event.state === "failed") setError(event.message || "The notes model could not be unpacked.");
        refresh();
      }
    };
    return onNotesModelEvent(apply);
  }, [native, refresh]);

  const clear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await onClearAll();
    setConfirmClear(false);
    setMessage("All recordings were deleted from this browser.");
  };

  const progressRow = (target) => {
    const item = downloads[target];
    if (!item || item.state === "done" || item.state === "idle") return null;
    const percent = Math.round((item.fraction || 0) * 100);
    return (
      <div className="stack" style={{ gap: 6 }}>
        <div className="tiny">{item.label || "Downloading…"} — {percent}%</div>
        <div
          style={{
            height: 6,
            borderRadius: 999,
            background: "rgba(255,255,255,0.10)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${percent}%`,
              height: "100%",
              background: "var(--ovio-accent)",
              transition: "width 200ms ease",
            }}
          />
        </div>
        <div className="tiny">This happens once. The notes model is copied out of the app.</div>
      </div>
    );
  };

  const modelBadge = (model) => (model.ready ? "Inside the app" : "Missing");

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

      {native && (
        <div className="card stack">
          <div className="label">Speech model</div>
          <div className="segmented">
            <button
              className={`seg${settings.speechModelId !== "hindi-whisper-medium" ? " active" : ""}`}
              onClick={() => update({ speechModelId: "english-parakeet" })}
            >
              English
            </button>
            <button
              className={`seg${settings.speechModelId === "hindi-whisper-medium" ? " active" : ""}`}
              onClick={() => update({ speechModelId: "hindi-whisper-medium" })}
            >
              Hindi
            </button>
          </div>
          <div className="tiny">
            English is fast and shows the words while you talk. Hindi reads Hindi speech and
            writes English. Both models are inside the app: nothing to download.
          </div>

          {models.map((model) => (
            <div key={model.id} className="stack" style={{ gap: 6, paddingTop: 6 }}>
              <div className="row between">
                <span className="label" style={{ fontSize: 14 }}>{model.name}</span>
                <span className="badge">{modelBadge(model)}</span>
              </div>
              <div className="tiny">{model.description}</div>
              <div className="tiny">{formatSize(model.sizeBytes)} inside the app.</div>
            </div>
          ))}
        </div>
      )}

      {!native && (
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
              ? "The browser speech engine listens in this language."
              : "This browser has no speech engine. You can still save notes from text."}
          </div>
        </div>
      )}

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
          <div className="stack" style={{ gap: 10 }}>
            {native ? (
              <>
                <div className="row between">
                  <span className="label" style={{ fontSize: 14 }}>{notes.name}</span>
                  <span className="badge">{notes.ready ? "Ready" : "Getting ready"}</span>
                </div>
                <div className="tiny">
                  A small language model writes the notes on the phone: overview, key points,
                  decisions, action items and open questions. Nothing leaves the phone.
                </div>
                <div className="tiny">
                  {formatSize(notes.sizeBytes || notes.expectedBytes)} inside the app.
                </div>
                {progressRow("notes")}}
                {!notes.available && (
                  <div className="tiny">
                    This phone cannot run the notes model. It needs a 64-bit phone.
                  </div>
                )}
              </>
            ) : (
              <div className="tiny">
                The notes are written in this browser from the transcript: overview, key points,
                decisions, action items and open questions. No network, no key.
              </div>
            )}
          </div>
        ) : (
          <div className="stack">
            <div className="tiny">
              A cloud model writes fuller notes. Only the transcript text is sent.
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
              {CLOUD_MODELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            {!settings.apiKey && <div className="tiny">Without a key, Ovio uses the on-device engine.</div>}
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="row between">
          <div className="label">Recordings</div>
          <span className="badge">{count} saved</span>
        </div>
        <div className="tiny">Recordings live in this browser's database.</div>
        <button className="btn danger block small" onClick={clear} onBlur={() => setConfirmClear(false)}>
          {confirmClear ? "Tap again to delete everything" : "Delete all recordings"}
        </button>
      </div>

      {(message || error) && (
        <div className="notice" role="status">
          {message || error}
        </div>
      )}

      <div className="stack">
        <div className="label">About Ovio Mobile</div>
        <div className="tiny">
          Every model runs on the phone, and every model is inside the app. Nothing is
          downloaded after you install it.
        </div>
        <div className="tiny">Version 1.5</div>
      </div>

      <div className="card stack" style={{ marginBottom: 16 }}>
        <div className="label">Licenses and attribution</div>
        <div className="tiny">
          English speech: NVIDIA Parakeet TDT 0.6B v3, converted to ONNX by the sherpa-onnx
          project. Licensed under CC BY 4.0. NVIDIA does not endorse this app.
        </div>
        <div className="tiny">
          Hindi speech: OpenAI Whisper medium, converted to ONNX by the sherpa-onnx project.
          Licensed under MIT.
        </div>
        <div className="tiny">
          Notes: Qwen3 1.7B, quantised to 4 bits. Licensed under Apache 2.0. It runs through
          llama.cpp, which is licensed under MIT.
        </div>
        <div className="tiny">
          sherpa-onnx is licensed under Apache 2.0. Silero VAD is licensed under MIT.
        </div>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <a className="tiny" href="./licenses/apache-2.0.txt" target="_blank" rel="noreferrer">
            Apache 2.0 text
          </a>
          <a className="tiny" href="./licenses/mit-silero-vad.txt" target="_blank" rel="noreferrer">
            MIT text
          </a>
          <a className="tiny" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
        </div>
      </div>
    </div>
  );
}
