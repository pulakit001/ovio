import { useCallback, useEffect, useState } from "react";
import { CLOUD_MODELS } from "../engine/notes";
import { LANGUAGES, isNativeApp, speechSupported } from "../engine/speech";
import { deleteSpeechModel, downloadSpeechModel, getModelStatus } from "../engine/asr";

function formatSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb > 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

export default function SettingsScreen({ settings, update, count, onClearAll }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState("");
  const native = isNativeApp();

  const [model, setModel] = useState({
    loading: native,
    downloaded: false,
    downloading: false,
    fraction: null,
    label: "",
    name: "Parakeet TDT 0.6B v3",
    sizeBytes: 0,
    error: "",
  });
  const [confirmDeleteModel, setConfirmDeleteModel] = useState(false);

  const refreshModel = useCallback(async () => {
    const status = await getModelStatus();
    setModel((previous) => ({
      ...previous,
      loading: false,
      downloaded: Boolean(status.downloaded),
      downloading: Boolean(status.downloading),
      name: status.modelName || previous.name,
      sizeBytes: status.sizeBytes || 0,
      error: status.error || "",
    }));
  }, []);

  useEffect(() => {
    if (native) refreshModel();
  }, [native, refreshModel]);

  const download = async () => {
    setMessage("");
    setModel((previous) => ({ ...previous, downloading: true, fraction: 0, label: "Starting…" }));
    try {
      await downloadSpeechModel(({ fraction, label }) => {
        setModel((previous) => ({
          ...previous,
          fraction: fraction ?? previous.fraction,
          label: label || previous.label,
        }));
      });
      await refreshModel();
      setMessage("The speech model is ready. Transcription now runs fully on the phone.");
    } catch (error) {
      setMessage(error?.message || "The download failed.");
      setModel((previous) => ({ ...previous, downloading: false }));
    }
  };

  const removeModel = async () => {
    if (!confirmDeleteModel) {
      setConfirmDeleteModel(true);
      return;
    }
    try {
      await deleteSpeechModel();
      setConfirmDeleteModel(false);
      await refreshModel();
      setMessage("The speech model was deleted. Live recording is off until you download it again.");
    } catch (error) {
      setMessage(error?.message || "Could not delete the model.");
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

      {native && (
        <div className="card stack">
          <div className="row between">
            <span className="label">Speech model</span>
            <span className="badge">{model.downloaded ? "Ready" : "Not downloaded"}</span>
          </div>
          <div className="tiny">
            {model.name} runs on the phone through sherpa-onnx. It writes English with
            punctuation and needs no network. It needs about 670 MB of space and roughly 1.5 GB
            of free memory while it runs.
          </div>

          {model.loading ? (
            <div className="tiny">Checking…</div>
          ) : model.downloaded ? (
            <div className="stack" style={{ gap: 6 }}>
              <div className="tiny">
                On the phone{model.sizeBytes ? ` · ${formatSize(model.sizeBytes)}` : ""}
              </div>
              <button className="btn small ghost" onClick={removeModel} onBlur={() => setConfirmDeleteModel(false)}>
                {confirmDeleteModel ? "Tap again to delete the model" : "Delete model"}
              </button>
            </div>
          ) : model.downloading ? (
            <div className="stack" style={{ gap: 8 }}>
              <div style={{ height: 6, borderRadius: 3, background: "var(--ovio-border)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${Math.round((model.fraction || 0) * 100)}%`,
                    background: "var(--ovio-accent)",
                    transition: "width 300ms ease",
                  }}
                />
              </div>
              <div className="tiny">
                {model.fraction != null ? `${Math.round(model.fraction * 100)}% · ` : ""}
                {model.label || "Downloading…"}
              </div>
            </div>
          ) : (
            <button className="btn block" onClick={download}>
              Download speech model (about 670 MB)
            </button>
          )}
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
          <div className="tiny">
            Finds the important sentences in the transcript and sorts them into overview, key
            points, decisions, action items and open questions. No network, and it never invents
            a detail.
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

      {(message || model.error) && (
        <div className="notice" role="status">
          {message || model.error}
        </div>
      )}

      <div className="stack">
        <div className="label">About Ovio Mobile</div>
        <div className="tiny">
          The phone app runs a real speech model on the device. The browser version uses the
          browser speech engine. The desktop app keeps its own Parakeet and Qwen setup.
        </div>
        <div className="tiny">Version 1.2</div>
      </div>

      <div className="card stack" style={{ marginBottom: 16 }}>
        <div className="label">Licenses and attribution</div>
        <div className="tiny">
          Speech model: NVIDIA Parakeet TDT 0.6B v3, converted to ONNX by the sherpa-onnx
          project. Licensed under CC BY 4.0. The app does not change the weights. NVIDIA does
          not endorse this app.
        </div>
        <div className="tiny">
          sherpa-onnx is licensed under Apache 2.0. Silero VAD is licensed under MIT.
        </div>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <a className="tiny" href="./licenses/apache-2.0.txt" target="_blank" rel="noreferrer">
            Apache 2.0 text
          </a>
          <a className="tiny" href="./licenses/mit-silero-vad.txt" target="_blank" rel="noreferrer">
            Silero MIT text
          </a>
          <a className="tiny" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
        </div>
      </div>
    </div>
  );
}
