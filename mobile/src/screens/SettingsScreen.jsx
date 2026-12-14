import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, RefreshCw, Sparkles } from "lucide-react";
import {
  FREE_MODEL_CHOICES,
  getNotesModelStatus,
  onNotesModelEvent,
} from "../engine/notes";
import { LANGUAGES, isNativeApp, speechSupported } from "../engine/speech";
import { getSpeechModels } from "../engine/asr";
import { checkOpenRouterKey, discoverFreeModels, resolveModelId } from "../engine/openrouter";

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

  const [keyState, setKeyState] = useState({ status: "idle", message: "" });
  const [keyDraft, setKeyDraft] = useState(settings.apiKey || "");
  const [moreModels, setMoreModels] = useState(settings.freeList || []);
  const [refreshing, setRefreshing] = useState(false);

  const activeModel = resolveModelId(settings.cloudModel);

  const choices = useMemo(() => {
    const seen = new Set(FREE_MODEL_CHOICES.map((item) => item.id));
    const extra = moreModels
      .filter((item) => item?.id && !seen.has(item.id) && item.id !== "openrouter/free")
      .slice(0, 8);
    return [...FREE_MODEL_CHOICES, ...extra];
  }, [moreModels]);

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
    setKeyDraft(settings.apiKey || "");
  }, [settings.apiKey]);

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

  const saveKey = (value) => {
    const key = value.trim();
    setKeyDraft(key);
    update({ apiKey: key });
    setKeyState({ status: "idle", message: "" });
  };

  const checkKey = async () => {
    setKeyState({ status: "checking", message: "" });
    const result = await checkOpenRouterKey(keyDraft || settings.apiKey);
    setKeyState({
      status: result.ok ? "ok" : "bad",
      message: result.ok ? result.message : result.error,
    });
  };

  const refreshFreeModels = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setMessage("");
    const result = await discoverFreeModels();
    setRefreshing(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    const list = result.models.slice(0, 12);
    setMoreModels(list);
    update({ freeList: list });
    setMessage(`${list.length} free text models found. Auto stays the safest choice.`);
  };

  const progressRow = (target) => {
    const item = downloads[target];
    if (!item || item.state === "done" || item.state === "idle") return null;
    const percent = Math.round((item.fraction || 0) * 100);
    return (
      <div className="stack" style={{ gap: 6 }}>
        <div className="tiny">{item.label || "Preparing…"} — {percent}%</div>
        <div className="progress">
          <div style={{ width: `${percent}%` }} />
        </div>
        <div className="tiny">This happens once. The notes model is copied out of the app.</div>
      </div>
    );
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
                <span className="badge">{model.ready ? "Inside the app" : "Missing"}</span>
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
              : "This browser has no speech engine. Open the installed app to record."}
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="row between">
          <div className="label">Notes engine</div>
          <span className="badge"><Sparkles size={11} /> Notes team</span>
        </div>
        <div className="segmented">
          <button
            className={`seg${settings.notesProvider !== "cloud" ? " active" : ""}`}
            onClick={() => update({ notesProvider: "on-device" })}
          >
            On-device
          </button>
          <button
            className={`seg${settings.notesProvider === "cloud" ? " active" : ""}`}
            onClick={() => update({ notesProvider: "cloud" })}
          >
            Free cloud
          </button>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <div className="label">Notes length</div>
          <div className="segmented">
            <button
              className={`seg${settings.notesDepth !== "quick" ? " active" : ""}`}
              onClick={() => update({ notesDepth: "detailed" })}
            >
              Detailed
            </button>
            <button
              className={`seg${settings.notesDepth === "quick" ? " active" : ""}`}
              onClick={() => update({ notesDepth: "quick" })}
            >
              Quick
            </button>
          </div>
          <div className="tiny">
            {settings.notesDepth === "quick"
              ? "Two themes, a short summary and fewer bullets. Fastest on a long talk."
              : "Up to five themes with subheadings, a longer summary and full lists."}
          </div>
        </div>

        {settings.notesProvider !== "cloud" ? (
          <div className="stack" style={{ gap: 10 }}>
            {native ? (
              <>
                <div className="row between">
                  <span className="label" style={{ fontSize: 14 }}>{notes.name}</span>
                  <span className="badge">{notes.ready ? "Ready" : "Getting ready"}</span>
                </div>
                <div className="tiny">
                  Six agents split the work on the phone: an analyst reads the transcript, a planner
                  groups it, writers write each theme, a registrar takes decisions and tasks, and an
                  editor joins it all. Nothing leaves the phone.
                </div>
                <div className="tiny">
                  {formatSize(notes.sizeBytes || notes.expectedBytes)} inside the app.
                </div>
                {progressRow("notes")}
                {!notes.available && (
                  <div className="tiny">
                    This phone cannot run the notes model. It needs a 64-bit phone.
                  </div>
                )}
              </>
            ) : (
              <div className="tiny">
                On a phone, the notes team runs on the built-in model. In this browser, Ovio uses
                its own grouping writer: summary, key points, themes, decisions, actions and risks.
              </div>
            )}
          </div>
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row between">
              <div className="stack" style={{ gap: 2 }}>
                <span className="label" style={{ fontSize: 14 }}>Free models only</span>
                <span className="tiny">No credits needed. Ovio switches models by itself.</span>
              </div>
              <span className="badge">On</span>
            </div>

            <div className="field">
              <div className="label">OpenRouter API key</div>
              <input
                className="input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="sk-or-v1-…"
                value={keyDraft}
                onChange={(event) => saveKey(event.target.value)}
                onBlur={() => saveKey(keyDraft)}
              />
              <div className="row" style={{ gap: 8 }}>
                <button className="btn small quiet" onClick={checkKey} disabled={keyState.status === "checking"}>
                  {keyState.status === "checking" ? "Checking…" : "Check key"}
                </button>
                <a
                  className="tiny"
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noreferrer"
                >
                  Get a free key
                </a>
              </div>
              {keyState.status === "ok" && (
                <div className="key-ok"><CheckCircle2 size={14} /> {keyState.message}</div>
              )}
              {keyState.status === "bad" && (
                <div className="key-bad"><CircleAlert size={14} /> {keyState.message}</div>
              )}
            </div>

            <div className="field">
              <div className="row between">
                <div className="label">Model</div>
                <button className="link-btn" onClick={refreshFreeModels} disabled={refreshing}>
                  <RefreshCw size={13} />
                  {refreshing ? "Finding…" : "Find free models"}
                </button>
              </div>
              <div className="choice-list" role="radiogroup" aria-label="Cloud model">
                {choices.map((choice) => (
                  <button
                    key={choice.id}
                    className={`choice${activeModel === choice.id ? " active" : ""}`}
                    onClick={() => update({ cloudModel: choice.id })}
                    role="radio"
                    aria-checked={activeModel === choice.id}
                  >
                    <span className={`dot${activeModel === choice.id ? " on" : ""}`} />
                    <span className="grow">
                      <span className="choice-label">{choice.label}</span>
                      <span className="choice-hint">{choice.hint}</span>
                    </span>
                    {choice.id !== "openrouter/free" && <span className="tag-free">Free</span>}
                    {choice.id === "openrouter/free" && <span className="tag-free">Auto</span>}
                  </button>
                ))}
              </div>
              <div className="tiny">
                Auto tries every free model until one answers, so a busy provider does not stop the
                notes. Pick a model only if you want that one.
              </div>
            </div>

            <div className="tiny">
              If the key is missing or rejected, Ovio writes the notes on the phone instead. Only
              the transcript text is sent to OpenRouter.
            </div>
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
        <div className="tiny">Version 1.6</div>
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
          Notes: Qwen3 0.6B, quantised to 4 bits. Licensed under Apache 2.0. It runs through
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
