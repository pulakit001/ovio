import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconCheck as Check,
  IconCloud as Cloud,
  IconCpu as Cpu,
  IconDownload as Download,
  IconLock as Lock,
  IconMic as Mic,
  IconSearch as Search,
  IconCommand as Sparkles,
} from "../ui/icons";
import { FONT } from "../ui/theme";
import { verifyOpenRouterKey } from "../services/verifyKeys";

const STEPS = ["welcome", "voice", "notes", "finish"];

// Onboarding always uses the light paper skin, whatever theme the app is set
// to. These tokens keep the first-run screen calm and readable at every step.
const T = {
  canvas: "#F7F7F5",
  surface: "#FFFFFF",
  soft: "#F3F3F1",
  soft2: "#E7E7E3",
  ink: "#161615",
  muted: "#5F5F5A",
  faint: "#8B8B85",
  border: "#E4E4DF",
  borderStrong: "#C9C9C2",
  accent: "#161615",
  accentSoft: "rgba(22,22,21,0.07)",
  red: "#B42318",
};

const COPY = {
  welcome: {
    title: "Welcome to Ovio",
    help: "Record, transcribe and organize what you say. Everything runs on this computer.",
    previewTitle: "Your voice, turned into clear notes.",
    previewBody: "Live transcripts, AI notes and next steps for every conversation.",
  },
  voice: {
    title: "Set up transcription",
    help: "Parakeet turns speech into text on this device. Start the download now or let it run while you continue.",
    previewTitle: "Words appear as you speak.",
    previewBody: "The engine and the speech model stay on this computer. Your audio never leaves it.",
  },
  notes: {
    title: "Choose how Ovio writes notes",
    help: "After each recording, Ovio writes a summary, key points and next steps. You can change this later.",
    previewTitle: "Notes that write themselves.",
    previewBody: "Use a model on this device, or bring your own OpenRouter key for cloud models.",
  },
  finish: {
    title: "You are ready to start",
    help: "You can change every setting later in Settings.",
    previewTitle: "One place for every conversation.",
    previewBody: "Record from the Recorder tab, then find everything in your Dashboard.",
  },
};

function ProgressState({ ready, busy, progress, idle }) {
  if (ready) {
    return (
      <span className="ovio-onb-status is-ready">
        <Check size={14} strokeWidth={2.2} />
        Ready
      </span>
    );
  }
  if (busy) {
    return (
      <span className="ovio-onb-status">
        <span className="ovio-onb-spin" />
        {typeof progress === "number" ? `${Math.round(progress * 100)}%` : "Preparing"}
      </span>
    );
  }
  return (
    <span className="ovio-onb-status">
      <Download size={14} strokeWidth={1.8} />
      {idle}
    </span>
  );
}

// Floating app preview on the scenic right panel. It shows a real-looking
// Ovio window with plain sample content, not wireframe bars.
function AppMock({ step, name }) {
  const who = name.trim() || "Alex";
  return (
    <div className="ovio-onb-window" aria-hidden="true">
      <div className="ovio-onb-window-bar">
        <span className="ovio-onb-dots"><i /><i /><i /></span>
        <span className="ovio-onb-window-title">Ovio · Local Studio</span>
      </div>
      <div className="ovio-onb-window-body" style={{ padding: step === "welcome" ? "0" : "22px 22px 26px" }}>
        {step === "welcome" && (
          <div style={{ display: "grid", gridTemplateColumns: "118px 1fr", minHeight: 332 }}>
            <div style={{ borderRight: `1px solid ${T.border}`, background: T.soft, padding: "14px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.ink, padding: "2px 6px 8px", borderBottom: `1px solid ${T.border}` }}>
                {who}&apos;s Space
              </div>
              {[
                { label: "Dashboard", active: true },
                { label: "Recorder", active: false },
                { label: "Settings", active: false },
              ].map((nav) => (
                <div
                  key={nav.label}
                  style={{
                    position: "relative",
                    fontSize: 10.5,
                    fontWeight: nav.active ? 650 : 500,
                    color: nav.active ? T.ink : T.muted,
                    background: nav.active ? T.surface : "transparent",
                    border: `1px solid ${nav.active ? T.borderStrong : "transparent"}`,
                    borderRadius: 6,
                    padding: "6px 8px",
                  }}
                >
                  {nav.label}
                  {nav.active && (
                    <span style={{ position: "absolute", right: 3, top: "50%", transform: "translateY(-50%)", width: 2.5, height: 11, borderRadius: 2, background: T.accent }} />
                  )}
                </div>
              ))}
              <div style={{ marginTop: "auto", padding: "7px 8px", borderRadius: 7, background: T.surface, border: `1px solid ${T.border}`, fontSize: 9.5, color: T.muted }}>
                <strong style={{ display: "block", color: T.ink, fontSize: 10 }}>Parakeet TDT</strong>
                On-device STT
              </div>
            </div>
            <div style={{ padding: "16px 18px 20px" }}>
              <div className="ovio-onb-search" style={{ marginBottom: 12 }}>
                <Search size={13} strokeWidth={1.8} />
                <span>Ask across every session</span>
                <kbd>⌘K</kbd>
              </div>
              <div className="ovio-onb-greeting" style={{ fontSize: 18 }}>Good morning, {who}</div>
              <div className="ovio-onb-sub" style={{ fontSize: 11.5 }}>Your meetings, transcripts and AI notes — organized locally.</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
                <div style={{ border: `1px solid ${T.border}`, borderRadius: 9, padding: "9px 10px", background: T.surface }}>
                  <div style={{ fontSize: 9.5, color: T.muted }}>Sessions</div>
                  <div style={{ fontSize: 16, fontWeight: 650, color: T.accent, marginTop: 2 }}>14</div>
                </div>
                <div style={{ border: `1px solid ${T.border}`, borderRadius: 9, padding: "9px 10px", background: T.surface }}>
                  <div style={{ fontSize: 9.5, color: T.muted }}>AI summaries</div>
                  <div style={{ fontSize: 16, fontWeight: 650, color: T.ink, marginTop: 2 }}>100%</div>
                </div>
              </div>
              <div className="ovio-onb-projects" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginTop: 10 }}>
                <div className="ovio-onb-project is-active">
                  <span className="ovio-onb-project-icon"><Mic size={14} strokeWidth={1.8} /></span>
                  <strong>Product sync</strong>
                  <small>4 recordings · Today</small>
                </div>
                <div className="ovio-onb-project">
                  <span className="ovio-onb-project-icon"><Sparkles size={14} strokeWidth={1.8} /></span>
                  <strong>Client call</strong>
                  <small>2 recordings · Yesterday</small>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === "voice" && (
          <>
            <div className="ovio-onb-mock-kicker">Recording</div>
            <div className="ovio-onb-timer">00:42</div>
            <div className="ovio-onb-wave">
              {Array.from({ length: 32 }).map((_, i) => (
                <i key={i} style={{ height: `${14 + Math.abs(Math.sin(i * 1.7)) * 34}px` }} />
              ))}
            </div>
            <div className="ovio-onb-transcript">
              <div><span className="ovio-onb-time">3:13 PM</span><p>Let us finish the recorder first, then plan the design review for Friday.</p></div>
              <div><span className="ovio-onb-time">3:14 PM</span><p>I will send the updated mockups to Maya tomorrow morning.</p></div>
            </div>
          </>
        )}

        {step === "notes" && (
          <>
            <div className="ovio-onb-mock-kicker">AI notes</div>
            <div className="ovio-onb-note-card">
              <strong>Design sync</strong>
              <div className="ovio-onb-note-section">Summary</div>
              <p>The team agreed to finish the recorder first and book a design review for Friday.</p>
              <div className="ovio-onb-note-section">Key points</div>
              <p>The updated mockups will be ready on Thursday. Maya will review the recorder flow.</p>
              <div className="ovio-onb-note-section">Next steps</div>
              <div className="ovio-onb-check"><Check size={12} strokeWidth={3} />Book design review for Friday</div>
              <div className="ovio-onb-check"><Check size={12} strokeWidth={3} />Send updated mockups to Maya</div>
            </div>
          </>
        )}

        {step === "finish" && (
          <>
            <div className="ovio-onb-finish">
              <span className="ovio-onb-finish-icon"><Check size={26} strokeWidth={2.2} /></span>
              <strong>Setup complete</strong>
              <span>Press Record whenever you are ready.</span>
            </div>
            <div className="ovio-onb-finish-rows">
              <div><span><Mic size={14} strokeWidth={1.8} />Transcription</span><b>Parakeet TDT</b></div>
              <div><span><Sparkles size={14} strokeWidth={1.8} />Notes</span><b>Ready</b></div>
              <div><span><Lock size={14} strokeWidth={1.8} />Privacy</span><b>On this device</b></div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Warm painterly scene for the right panel. Built from CSS and SVG so the app
// stays offline and the onboarding loads instantly.
function Scene() {
  return (
    <div className="ovio-onb-scene" aria-hidden="true">
      <div className="ovio-onb-sky" />
      <div className="ovio-onb-sun" />
      <svg className="ovio-onb-land" viewBox="0 0 800 900" preserveAspectRatio="xMidYMax slice">
        <path d="M0 500 L130 410 L250 480 L380 380 L520 480 L670 400 L800 480 L800 900 L0 900 Z" fill="#c2b99f" opacity="0.75" />
        <path d="M0 580 L120 510 L260 570 L410 480 L560 580 L700 510 L800 560 L800 900 L0 900 Z" fill="#94a385" />
        <path d="M0 670 L150 590 L300 660 L450 580 L620 670 L800 600 L800 900 L0 900 Z" fill="#647f62" />
        <path d="M0 760 L200 700 L380 750 L560 690 L800 760 L800 900 L0 900 Z" fill="#415c48" />
        <path d="M0 850 L220 810 L430 845 L640 800 L800 840 L800 900 L0 900 Z" fill="#2f4637" />
      </svg>
      <div className="ovio-onb-haze" />
    </div>
  );
}

export default function Onboarding({ onComplete, onSkip }) {
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const [choice, setChoice] = useState("localOnly");
  const [models, setModels] = useState([]);
  const [model, setModel] = useState("qwen3-8b");
  const [parakeet, setParakeet] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const nameInput = useRef(null);
  const step = STEPS[index];
  const copy = COPY[step];

  const refreshModels = useCallback(async () => {
    try { setModels(await window.electronAPI?.localLlm?.status?.() || []); } catch {}
  }, []);
  const refreshParakeet = useCallback(async () => {
    try { setParakeet(await window.electronAPI?.parakeetAPI?.status?.() || null); } catch {}
  }, []);
  useEffect(() => {
    refreshModels();
    refreshParakeet();
    const removeModels = window.electronAPI?.localLlm?.onDownloadProgress?.(refreshModels);
    const removeParakeet = window.electronAPI?.parakeetAPI?.onStatus?.(refreshParakeet);
    return () => { removeModels?.(); removeParakeet?.(); };
  }, [refreshModels, refreshParakeet]);
  useEffect(() => {
    if (step === "welcome") setTimeout(() => nameInput.current?.focus(), 120);
  }, [step]);

  const selected = models.find((entry) => entry.id === model);
  const engineReady = parakeet?.engine?.state === "ready";
  const weightsReady = !!parakeet?.weights?.downloaded;
  const busyParakeet = parakeet?.engine?.state === "installing" || parakeet?.weights?.downloading;
  const readyParakeet = engineReady && weightsReady;
  const startParakeet = () => {
    const api = window.electronAPI?.parakeetAPI;
    if (!api) return;
    const run = api.setup
      ? api.setup()
      : Promise.allSettled([api.installEngine?.(), api.downloadWeights?.()]);
    run.catch(() => {});
  };
  const startModel = () => window.electronAPI?.localLlm?.download?.(model).then(refreshModels).catch(refreshModels);
  const finish = async () => {
    await window.settingsAPI?.update?.({
      onboardingComplete: true,
      onboardingSkipped: false,
      userName: name.trim(),
      aiProvider: choice,
      localLlmModel: model,
      localSttModel: "parakeet",
      ...(choice === "cloud" ? { openrouterKeys: [{ id: "onboarding", name: "OpenRouter", active: true, key: apiKey.trim() }] } : {}),
      tourComplete: false,
    });
    onComplete();
  };
  const verify = async () => {
    if (!apiKey.trim()) return setError("Paste your OpenRouter API key to continue.");
    setChecking(true);
    setError("");
    try {
      const result = await verifyOpenRouterKey(apiKey.trim());
      if (!result.ok) return setError(result.error || "That key could not be verified.");
      await finish();
    } finally {
      setChecking(false);
    }
  };
  const advance = () => {
    // Start the Parakeet download before moving on, so setup keeps running
    // while the user picks how notes should be written.
    if (step === "voice" && !readyParakeet) startParakeet();
    if (index < STEPS.length - 1) return setIndex(index + 1);
    return choice === "cloud" ? verify() : finish();
  };
  const primaryLabel = step === "voice" && !readyParakeet
    ? "Continue in background"
    : step === "finish"
      ? checking ? "Checking..." : "Open Ovio"
      : "Continue";

  return (
    <main className="ovio-onb" style={{ fontFamily: FONT, color: T.ink, background: T.surface }}>
      <style>{`
        @keyframes ovioOnbIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }
        @keyframes ovioOnbSpin { to { transform: rotate(360deg); } }
        .ovio-onb { flex: 1; min-height: 0; height: 100%; display: grid; grid-template-columns: minmax(420px, 46%) minmax(0, 1fr); overflow: hidden; }
        .ovio-onb-left { min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: ${window.electronAPI?.platform === "darwin" ? "44px" : "28px"} 56px 26px; background: ${T.surface}; overflow-y: auto; }
        .ovio-onb-topbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex: none; -webkit-app-region: drag; }
        .ovio-onb-brand { display: inline-flex; align-items: center; gap: 9px; font-size: 18px; font-weight: 680; letter-spacing: -0.035em; -webkit-app-region: no-drag; }
        .ovio-onb-mark { display: inline-flex; align-items: center; gap: 2px; height: 17px; }
        .ovio-onb-mark b { display: block; width: 3px; border-radius: 2px; background: ${T.ink}; }
        .ovio-onb-mark b:nth-child(1) { height: 8px; }
        .ovio-onb-mark b:nth-child(2) { height: 17px; }
        .ovio-onb-mark b:nth-child(3) { height: 6px; background: ${T.accent}; }
        .ovio-onb-steptag { font-size: 12px; font-weight: 500; color: ${T.faint}; font-variant-numeric: tabular-nums; }
        .ovio-onb-form { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 26px 0; }
        .ovio-onb-form-inner { width: 100%; max-width: 432px; animation: ovioOnbIn 220ms ease-out both; }
        .ovio-onb-form-inner h1 { margin: 0; text-align: center; font-size: clamp(24px, 2.3vw, 30px); line-height: 1.15; letter-spacing: -0.035em; font-weight: 640; }
        .ovio-onb-help { margin: 9px auto 26px; max-width: 40ch; text-align: center; color: ${T.muted}; font-size: 14px; line-height: 1.55; }
        .ovio-onb-label { display: block; margin: 0 0 8px; font-size: 12.5px; font-weight: 600; color: ${T.ink}; }
        .ovio-onb-input { width: 100%; box-sizing: border-box; height: 46px; padding: 0 14px; border: 1px solid ${T.border}; border-radius: 10px; background: ${T.surface}; color: ${T.ink}; font-size: 14.5px; font-family: inherit; outline: none; transition: border-color 160ms ease, box-shadow 160ms ease; }
        .ovio-onb-input::placeholder { color: ${T.faint}; }
        .ovio-onb-input:focus { border-color: ${T.ink}; box-shadow: 0 0 0 3px rgba(22,22,21,0.08); }
        .ovio-onb-list { display: flex; flex-direction: column; gap: 8px; }
        .ovio-onb-card { width: 100%; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 13px 14px; border: 1px solid ${T.border}; border-radius: 12px; background: ${T.surface}; color: ${T.ink}; font-family: inherit; text-align: left; }
        .ovio-onb-card.is-button { cursor: pointer; transition: border-color 160ms ease, background 160ms ease; }
        .ovio-onb-card.is-button:hover { border-color: ${T.borderStrong}; }
        .ovio-onb-card.is-selected { border-color: ${T.ink}; box-shadow: 0 0 0 1px ${T.ink}; }
        .ovio-onb-card-icon { width: 36px; height: 36px; border-radius: 9px; background: ${T.soft}; color: ${T.ink}; display: grid; place-items: center; flex: none; }
        .ovio-onb-card-copy { min-width: 0; flex: 1; }
        .ovio-onb-card-title { display: block; font-size: 14px; font-weight: 620; letter-spacing: -0.015em; }
        .ovio-onb-card-desc { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.45; color: ${T.muted}; }
        .ovio-onb-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .ovio-onb-option { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid ${T.border}; border-radius: 12px; background: ${T.surface}; color: ${T.ink}; font-family: inherit; text-align: left; cursor: pointer; transition: border-color 160ms ease, box-shadow 160ms ease, background 160ms ease; }
        .ovio-onb-option:hover { border-color: ${T.borderStrong}; }
        .ovio-onb-option.is-selected { border-color: ${T.ink}; box-shadow: 0 0 0 1px ${T.ink}; background: ${T.soft}; }
        .ovio-onb-option-icon { width: 34px; height: 34px; border-radius: 9px; background: ${T.soft}; display: grid; place-items: center; color: ${T.ink}; }
        .ovio-onb-option.is-selected .ovio-onb-option-icon { background: ${T.surface}; }
        .ovio-onb-option strong { display: block; font-size: 13.5px; font-weight: 620; letter-spacing: -0.015em; }
        .ovio-onb-option span { display: block; margin-top: 3px; font-size: 12px; line-height: 1.45; color: ${T.muted}; }
        .ovio-onb-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: ${T.muted}; white-space: nowrap; flex: none; }
        .ovio-onb-status.is-ready { color: ${T.accent}; }
        .ovio-onb-spin { width: 12px; height: 12px; box-sizing: border-box; border: 2px solid ${T.borderStrong}; border-top-color: ${T.ink}; border-radius: 50%; animation: ovioOnbSpin 0.75s linear infinite; }
        .ovio-onb-progress { height: 5px; border-radius: 99px; background: ${T.soft2}; overflow: hidden; margin-top: 10px; }
        .ovio-onb-progress i { display: block; height: 100%; background: ${T.ink}; transition: width 140ms linear; }
        .ovio-onb-note { margin: 10px 0 0; color: ${T.muted}; font-size: 12.5px; line-height: 1.5; }
        .ovio-onb-error { margin: 8px 0 0; color: ${T.red}; font-size: 12.5px; line-height: 1.5; }
        .ovio-onb-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 24px; }
        .ovio-onb-primary { width: 100%; height: 46px; border: 0; border-radius: 10px; background: ${T.ink}; color: #FFFFFF; font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer; transition: background 160ms ease, opacity 160ms ease; }
        .ovio-onb-primary:hover { background: #2B2B29; }
        .ovio-onb-primary:disabled { opacity: 0.4; cursor: default; }
        .ovio-onb-secondary { width: 100%; height: 46px; border: 0; border-radius: 10px; background: ${T.soft}; color: ${T.ink}; font-size: 14px; font-weight: 550; font-family: inherit; cursor: pointer; transition: background 160ms ease; }
        .ovio-onb-secondary:hover { background: ${T.soft2}; }
        .ovio-onb-later { margin-top: 16px; text-align: center; }
        .ovio-onb-later button { border: 0; background: transparent; color: ${T.faint}; font-size: 12.5px; font-weight: 500; font-family: inherit; cursor: pointer; padding: 4px 6px; }
        .ovio-onb-later button:hover { color: ${T.ink}; }
        .ovio-onb-legal { flex: none; text-align: center; font-size: 11.5px; color: ${T.faint}; line-height: 1.5; }
        .ovio-onb-linkbtn { width: 100%; height: 40px; border: 1px solid ${T.border}; border-radius: 10px; background: ${T.surface}; color: ${T.ink}; font-size: 13px; font-weight: 550; font-family: inherit; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 7px; margin-top: 10px; }
        .ovio-onb-linkbtn:hover { border-color: ${T.borderStrong}; background: ${T.soft}; }
        .ovio-onb button:focus-visible, .ovio-onb input:focus-visible { outline: 2px solid ${T.accent}; outline-offset: 2px; }
        /* right scenic panel */
        .ovio-onb-right { position: relative; min-width: 0; min-height: 0; overflow: hidden; background: #E8B48D; }
        .ovio-onb-scene { position: absolute; inset: 0; }
        .ovio-onb-sky { position: absolute; inset: 0; background: linear-gradient(180deg, #F6CBA6 0%, #F2B98F 20%, #E9A47E 38%, #C9C3A6 54%, #99AE8C 68%, #6C8B6C 82%, #4A6A55 100%); }
        .ovio-onb-sun { position: absolute; left: 54%; top: 6%; width: 56%; height: 42%; border-radius: 50%; background: radial-gradient(circle, rgba(255,240,214,0.85) 0%, rgba(255,220,180,0.35) 42%, rgba(255,220,180,0) 70%); filter: blur(2px); }
        .ovio-onb-land { position: absolute; inset: 0; width: 100%; height: 100%; }
        .ovio-onb-haze { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(80,50,35,0.10) 0%, rgba(80,50,35,0) 26%, rgba(20,32,26,0.14) 100%); }
        .ovio-onb-right-content { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; align-items: center; padding: 40px 44px 0; overflow: hidden; }
        .ovio-onb-right-copy { flex: none; max-width: 520px; text-align: center; color: #FFFFFF; text-shadow: 0 1px 14px rgba(70,40,20,0.35); }
        .ovio-onb-right-copy h2 { margin: 0; font-size: clamp(24px, 2.5vw, 34px); line-height: 1.12; letter-spacing: -0.035em; font-weight: 620; }
        .ovio-onb-right-copy p { margin: 8px 0 0; font-size: 14px; line-height: 1.5; color: rgba(255,255,255,0.88); }
        .ovio-onb-window { width: min(500px, 100%); margin-top: 28px; background: ${T.surface}; border-radius: 14px 14px 0 0; box-shadow: 0 30px 70px -24px rgba(40,25,15,0.55), 0 0 0 1px rgba(255,255,255,0.35); overflow: hidden; display: flex; flex-direction: column; flex: 0 1 auto; min-height: 0; }
        .ovio-onb-window-bar { flex: none; display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-bottom: 1px solid ${T.border}; }
        .ovio-onb-dots { display: inline-flex; gap: 5px; }
        .ovio-onb-dots i { width: 8px; height: 8px; border-radius: 50%; background: ${T.soft2}; }
        .ovio-onb-window-title { margin: 0 auto; font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${T.faint}; }
        .ovio-onb-window-body { padding: 22px 22px 26px; }
        .ovio-onb-search { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px; border: 1px solid ${T.border}; border-radius: 9px; color: ${T.faint}; font-size: 12px; margin-bottom: 18px; }
        .ovio-onb-search span { flex: 1; }
        .ovio-onb-search kbd { font: 500 10px ${FONT}; border: 1px solid ${T.border}; border-radius: 5px; padding: 2px 5px; }
        .ovio-onb-greeting { font-size: 22px; font-weight: 640; letter-spacing: -0.035em; }
        .ovio-onb-sub { margin-top: 4px; font-size: 12.5px; color: ${T.muted}; }
        .ovio-onb-projects { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin-top: 18px; }
        .ovio-onb-project { border: 1px solid ${T.border}; border-radius: 10px; padding: 11px 10px; display: flex; flex-direction: column; gap: 4px; background: ${T.surface}; }
        .ovio-onb-project.is-active { background: ${T.soft}; border-color: ${T.borderStrong}; }
        .ovio-onb-project-icon { width: 28px; height: 28px; border-radius: 8px; background: ${T.soft}; display: grid; place-items: center; margin-bottom: 4px; color: ${T.ink}; }
        .ovio-onb-project strong { font-size: 12px; font-weight: 600; }
        .ovio-onb-project small { font-size: 10.5px; color: ${T.faint}; }
        .ovio-onb-recent { margin-top: 16px; padding: 11px 12px; border: 1px solid ${T.border}; border-radius: 10px; font-size: 12px; line-height: 1.45; color: ${T.ink}; display: flex; gap: 10px; }
        .ovio-onb-recent-time { color: ${T.faint}; font-size: 10.5px; white-space: nowrap; padding-top: 1px; }
        .ovio-onb-mock-kicker { font-size: 10.5px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: ${T.faint}; }
        .ovio-onb-timer { margin-top: 6px; font-size: 38px; font-weight: 300; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
        .ovio-onb-wave { display: flex; align-items: center; gap: 3px; height: 54px; margin-top: 4px; }
        .ovio-onb-wave i { display: block; width: 3px; border-radius: 2px; background: ${T.accent}; opacity: 0.7; }
        .ovio-onb-transcript { margin-top: 12px; display: flex; flex-direction: column; gap: 10px; }
        .ovio-onb-transcript > div { display: flex; gap: 10px; }
        .ovio-onb-time { color: ${T.faint}; font-size: 10.5px; white-space: nowrap; padding-top: 2px; }
        .ovio-onb-transcript p { margin: 0; font-size: 12.5px; line-height: 1.5; color: ${T.ink}; }
        .ovio-onb-note-card { margin-top: 10px; border: 1px solid ${T.border}; border-radius: 12px; padding: 15px 16px; display: flex; flex-direction: column; gap: 5px; }
        .ovio-onb-note-card strong { font-size: 15px; font-weight: 620; margin-bottom: 2px; }
        .ovio-onb-note-card p { margin: 0 0 4px; font-size: 12px; line-height: 1.5; color: ${T.muted}; }
        .ovio-onb-note-section { margin-top: 5px; font-size: 10.5px; font-weight: 650; letter-spacing: 0.06em; text-transform: uppercase; color: ${T.faint}; }
        .ovio-onb-check { display: flex; align-items: center; gap: 8px; font-size: 12px; color: ${T.ink}; }
        .ovio-onb-check svg { color: ${T.accent}; flex: none; }
        .ovio-onb-finish { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 5px; padding-top: 8px; }
        .ovio-onb-finish-icon { width: 54px; height: 54px; border-radius: 50%; background: ${T.soft}; color: ${T.accent}; display: grid; place-items: center; margin-bottom: 4px; }
        .ovio-onb-finish strong { font-size: 16px; font-weight: 620; }
        .ovio-onb-finish span:last-child { font-size: 12.5px; color: ${T.muted}; }
        .ovio-onb-finish-rows { margin-top: 18px; border: 1px solid ${T.border}; border-radius: 12px; overflow: hidden; }
        .ovio-onb-finish-rows div { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 14px; font-size: 12.5px; }
        .ovio-onb-finish-rows div + div { border-top: 1px solid ${T.border}; }
        .ovio-onb-finish-rows span { display: inline-flex; align-items: center; gap: 8px; color: ${T.muted}; }
        .ovio-onb-finish-rows b { font-weight: 600; color: ${T.ink}; }
        @media (max-width: 980px) {
          .ovio-onb { grid-template-columns: 1fr; overflow-y: auto; }
          .ovio-onb-right { display: none; }
          .ovio-onb-left { padding: 24px 28px; min-height: 100%; }
        }
        @media (max-width: 520px) {
          .ovio-onb-left { padding: 18px 20px; }
          .ovio-onb-options { grid-template-columns: 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ovio-onb-form-inner, .ovio-onb-spin { animation: none; }
          .ovio-onb-progress i { transition: none; }
        }
      `}</style>

      <section className="ovio-onb-left">
        <div className="ovio-onb-topbar">
          <span className="ovio-onb-brand">
            <span className="ovio-onb-mark" aria-hidden="true"><b /><b /><b /></span>
            Ovio
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {STEPS.map((s, si) => (
                <span
                  key={s}
                  style={{
                    width: si === index ? 18 : 8,
                    height: 4,
                    borderRadius: 2,
                    background: si <= index ? T.accent : T.border,
                    transition: "width 200ms ease, background 200ms ease",
                  }}
                />
              ))}
            </div>
            <span className="ovio-onb-steptag">{index + 1} / {STEPS.length}</span>
          </div>
        </div>

        <div className="ovio-onb-form">
          <div className="ovio-onb-form-inner" key={step}>
            <h1>{copy.title}</h1>
            <p className="ovio-onb-help">{copy.help}</p>

            {step === "welcome" && (
              <>
                <label className="ovio-onb-label" htmlFor="ovio-onb-name">Your name</label>
                <input
                  id="ovio-onb-name"
                  ref={nameInput}
                  className="ovio-onb-input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter" && name.trim()) advance(); }}
                  placeholder="e.g. Alex"
                  autoComplete="given-name"
                  maxLength={48}
                />
              </>
            )}

            {step === "voice" && (
              <>
                <div className="ovio-onb-list">
                  <div className="ovio-onb-card">
                    <span className="ovio-onb-card-icon"><Mic size={17} strokeWidth={1.8} /></span>
                    <span className="ovio-onb-card-copy">
                      <span className="ovio-onb-card-title">Parakeet TDT 0.6B v3</span>
                      <span className="ovio-onb-card-desc">Live transcription. The engine and speech model stay on this computer.</span>
                    </span>
                    <ProgressState ready={readyParakeet} busy={busyParakeet} progress={parakeet?.weights?.progress} idle="~2.5 GB" />
                  </div>
                </div>
                {parakeet?.weights?.downloading && (
                  <div className="ovio-onb-progress">
                    <i style={{ width: `${Math.round((parakeet.weights.progress || 0) * 100)}%` }} />
                  </div>
                )}
                {!readyParakeet && !busyParakeet && (
                  <button className="ovio-onb-linkbtn" onClick={startParakeet}>
                    <Download size={15} strokeWidth={1.8} />Set up Parakeet
                  </button>
                )}
                {busyParakeet && <p className="ovio-onb-note">Keep Ovio open while this runs. You can continue setup now.</p>}
              </>
            )}

            {step === "notes" && (
              <div className="ovio-onb-options" role="radiogroup" aria-label="AI notes provider">
                <button
                  className={`ovio-onb-option${choice === "localOnly" ? " is-selected" : ""}`}
                  role="radio"
                  aria-checked={choice === "localOnly"}
                  onClick={() => setChoice("localOnly")}
                >
                  <span className="ovio-onb-option-icon"><Cpu size={18} strokeWidth={1.8} /></span>
                  <span>
                    <strong>On this device</strong>
                    <span>Download a model once. No account, daemon or API key.</span>
                  </span>
                </button>
                <button
                  className={`ovio-onb-option${choice === "cloud" ? " is-selected" : ""}`}
                  role="radio"
                  aria-checked={choice === "cloud"}
                  onClick={() => setChoice("cloud")}
                >
                  <span className="ovio-onb-option-icon"><Cloud size={18} strokeWidth={1.8} /></span>
                  <span>
                    <strong>OpenRouter</strong>
                    <span>Use your own key for fast, powerful cloud models.</span>
                  </span>
                </button>
              </div>
            )}

            {step === "finish" && choice === "cloud" && (
              <>
                <label className="ovio-onb-label" htmlFor="ovio-onb-key">OpenRouter API key</label>
                <input
                  id="ovio-onb-key"
                  className="ovio-onb-input"
                  value={apiKey}
                  onChange={(event) => { setApiKey(event.target.value); setError(""); }}
                  placeholder="sk-or-v1-..."
                  autoComplete="off"
                  spellCheck={false}
                />
                {error && <p className="ovio-onb-error">{error}</p>}
              </>
            )}

            {step === "finish" && choice === "localOnly" && (
              <>
                <span className="ovio-onb-label">Local notes model</span>
                <div className="ovio-onb-list" role="radiogroup" aria-label="Local notes model">
                  {models.map((entry) => (
                    <button
                      key={entry.id}
                      className={`ovio-onb-card is-button${model === entry.id ? " is-selected" : ""}`}
                      role="radio"
                      aria-checked={model === entry.id}
                      onClick={() => setModel(entry.id)}
                    >
                      <span className="ovio-onb-card-icon"><Sparkles size={17} strokeWidth={1.8} /></span>
                      <span className="ovio-onb-card-copy">
                        <span className="ovio-onb-card-title">{entry.title}</span>
                        <span className="ovio-onb-card-desc">{entry.description}</span>
                      </span>
                      <ProgressState ready={entry.downloaded} busy={entry.downloading} progress={entry.progress} idle={entry.sizeLabel} />
                    </button>
                  ))}
                </div>
                {!selected?.downloaded && !selected?.downloading && (
                  <button className="ovio-onb-linkbtn" onClick={startModel}>
                    <Download size={15} strokeWidth={1.8} />Download {selected?.sizeLabel || "model"}
                  </button>
                )}
                {selected?.downloading && <p className="ovio-onb-note">Downloading in the background. You can open Ovio whenever you are ready.</p>}
              </>
            )}

            <div className="ovio-onb-actions">
              <button
                className="ovio-onb-primary"
                disabled={(step === "welcome" && !name.trim()) || checking}
                onClick={advance}
              >
                {primaryLabel}
              </button>
              {index > 0 ? (
                <button className="ovio-onb-secondary" onClick={() => setIndex(index - 1)}>Back</button>
              ) : (
                <button className="ovio-onb-secondary" onClick={onSkip}>Skip for now</button>
              )}
            </div>
            {index > 0 && (
              <div className="ovio-onb-later">
                <button onClick={onSkip}>I will set this up later</button>
              </div>
            )}
          </div>
        </div>

        <div className="ovio-onb-legal">
          Private by default. Your audio and notes stay on this computer.
        </div>
      </section>

      <aside className="ovio-onb-right">
        <Scene />
        <div className="ovio-onb-right-content">
          <div className="ovio-onb-right-copy">
            <h2>{copy.previewTitle}</h2>
            <p>{copy.previewBody}</p>
          </div>
          <AppMock step={step} name={name} />
        </div>
      </aside>
    </main>
  );
}
