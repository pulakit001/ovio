import { useEffect, useMemo, useState } from "react";
import {
  IconBook as BookOpen,
  IconCheck as Check,
  IconChecklist as ListChecks,
  IconMessage as MessageSquare,
  IconPlus as Plus,
  IconReset as RotateCcw,
  IconTune as SlidersHorizontal,
  IconCommand as Sparkles,
  IconTrash as Trash2,
} from "../ui/icons";
import { COLORS, FONT, RADIUS, TYPE } from "../ui/theme";
import { PageHeader } from "../ui/kit";
import { useSettings } from "../context/SettingsContext";
import {
  AI_DEPTH_LEVELS, AI_EXCLUDE_ITEMS, AI_INCLUDE_ITEMS, AI_SECTIONS,
  AI_SKILL_PRESETS, AI_TONES, buildNotesSystem, normalizeAiBehavior,
} from "../services/aiPrompts";
import { STT_LANGUAGES } from "../ui/customization";

const CSS = `
@keyframes ovioAiIn {
  from { opacity: 0; transform: translateY(12px); filter: blur(4px); }
  to { opacity: 1; transform: translateY(0); filter: blur(0); }
}
.ovio-ai-rail-item {
  appearance: none; width: 100%; display: flex; align-items: center; gap: 9px;
  border: none; border-radius: 10px; padding: 9px 11px; background: transparent;
  font-family: inherit; font-size: 13px; font-weight: 550; text-align: left;
  cursor: pointer; transition: background 150ms ease, color 150ms ease;
}
.ovio-ai-rail-item:hover { background: var(--ovio-surface2); }
.ovio-ai-input:focus, .ovio-ai-area:focus { border-color: var(--ovio-text) !important; }
@media (max-width: 760px) {
  .ovio-ai-body { flex-direction: column !important; }
  .ovio-ai-rail {
    width: 100% !important; flex-direction: row !important; overflow-x: auto;
    padding: 10px 12px !important; border-right: none !important;
    border-bottom: 1px solid var(--ovio-border);
  }
}
`;

const SECTIONS = [
  { id: "skills", label: "Skills", icon: Sparkles },
  { id: "instructions", label: "Instructions", icon: MessageSquare },
  { id: "voice", label: "Depth & voice", icon: SlidersHorizontal },
  { id: "filters", label: "Include & skip", icon: ListChecks },
  { id: "prompt", label: "Prompt", icon: BookOpen },
];

const NOTE_LANGUAGES = ["auto", ...new Set([...STT_LANGUAGES.nemotron, ...STT_LANGUAGES.parakeet])].sort((a, b) =>
  a === "auto" ? -1 : b === "auto" ? 1 : a.localeCompare(b)
);

function Switch({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      style={{
        width: 34, height: 20, borderRadius: 5, flexShrink: 0,
        border: `1px solid ${on ? COLORS.text : COLORS.borderStrong}`,
        background: on ? COLORS.text : COLORS.surface2,
        cursor: "pointer", position: "relative",
        transition: "background 200ms ease, border-color 200ms ease",
      }}
    >
      <span style={{
        position: "absolute", top: 2, left: on ? 16 : 2,
        width: 14, height: 14, borderRadius: 3,
        background: on ? COLORS.windowBg : COLORS.textSecondary,
        transition: "left 200ms cubic-bezier(.16,1,.3,1)",
      }} />
    </button>
  );
}

function Group({ label, sub, children }) {
  return (
    <section style={{ marginBottom: 26 }}>
      <div style={{ margin: "0 2px 11px" }}>
        <div style={{
          fontSize: TYPE.eyebrow, fontWeight: 600, letterSpacing: "0.14em",
          textTransform: "uppercase", color: COLORS.textTertiary,
        }}>{label}</div>
        {sub && <div style={{ fontSize: 12, color: COLORS.textTertiary, marginTop: 5, lineHeight: 1.5 }}>{sub}</div>}
      </div>
      <div style={{
        border: `1px solid ${COLORS.border}`, borderRadius: RADIUS.panel,
        backgroundColor: COLORS.surface, backgroundImage: COLORS.cardSheen,
        boxShadow: COLORS.cardShadow, overflow: "hidden",
      }}>{children}</div>
    </section>
  );
}

function Row({ title, sub, children, stack }) {
  return (
    <div style={{
      display: "flex", flexDirection: stack ? "column" : "row",
      alignItems: stack ? "stretch" : "center", gap: stack ? 10 : 14,
      padding: "13px 16px", borderBottom: `1px solid ${COLORS.border}`,
    }}>
      <div style={{ flex: stack ? "none" : 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 550, color: COLORS.text }}>{title}</div>
        {sub && <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 3, lineHeight: 1.55 }}>{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function CheckRow({ on, onToggle, title, sub }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      style={{
        width: "100%", display: "flex", alignItems: "flex-start", gap: 10,
        border: "none", borderBottom: `1px solid ${COLORS.border}`,
        background: "transparent", padding: "11px 16px", cursor: "pointer",
        fontFamily: FONT, textAlign: "left",
      }}
    >
      <span style={{
        width: 17, height: 17, borderRadius: 5, flexShrink: 0, marginTop: 1,
        border: `1px solid ${on ? COLORS.text : COLORS.borderStrong}`,
        background: on ? COLORS.text : "transparent",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {on && <Check size={11} color={COLORS.windowBg} strokeWidth={2.5} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 550, color: COLORS.text }}>{title}</span>
        {sub && <span style={{ display: "block", fontSize: 11.5, color: COLORS.textTertiary, marginTop: 2, lineHeight: 1.5 }}>{sub}</span>}
      </span>
    </button>
  );
}

const inputStyle = {
  width: "100%", height: 33, padding: "0 10px",
  border: `1px solid ${COLORS.borderStrong}`, borderRadius: 8,
  background: COLORS.surface2, color: COLORS.text,
  fontSize: 12.5, fontFamily: FONT, outline: "none",
};

export default function AIConfigure({ section: controlledSection, embedded }) {
  const { settings, update } = useSettings();
  const [localSection, setLocalSection] = useState("skills");
  // Embedded inside Settings the rail lives there, so the section comes in as
  // a prop.
  const section = controlledSection || localSection;
  const setSection = setLocalSection;
  const [behavior, setBehavior] = useState(() => normalizeAiBehavior(settings?.aiBehavior));
  const [draftName, setDraftName] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");

  useEffect(() => {
    setBehavior(normalizeAiBehavior(settings?.aiBehavior));
  }, [settings?.aiBehavior]);

  const save = (next) => {
    const clean = normalizeAiBehavior(next);
    setBehavior(clean);
    update({ aiBehavior: clean }).catch(() => {});
  };

  const patch = (fields) => save({ ...behavior, ...fields });

  const toggleIn = (list, id) => patch({ [list]: { ...behavior[list], [id]: !behavior[list][id] } });

  const addSkill = (name, prompt) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    save({
      ...behavior,
      customSkills: [
        ...behavior.customSkills,
        { id: Math.random().toString(36).slice(2, 9), name: cleanName, prompt: prompt.trim(), enabled: true },
      ],
    });
    setDraftName("");
    setDraftPrompt("");
  };

  const removeSkill = (id) => save({ ...behavior, customSkills: behavior.customSkills.filter((s) => s.id !== id) });
  const toggleSkill = (id) => save({
    ...behavior,
    customSkills: behavior.customSkills.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
  });

  const promptText = useMemo(() => buildNotesSystem(behavior), [behavior]);
  const depth = AI_DEPTH_LEVELS.find((d) => d.level === behavior.depthLevel) || AI_DEPTH_LEVELS[3];

  return (
    <div style={{ flex: 1, display: "flex", overflow: "hidden", background: COLORS.windowBg, fontFamily: FONT }}>
      <style>{CSS}</style>

      {!embedded && (
      <aside
        className="ovio-ai-rail"
        style={{
          width: 236, minWidth: 236, padding: "30px 14px",
          borderRight: `1px solid ${COLORS.border}`, background: COLORS.sidebarBg,
          display: "flex", flexDirection: "column", gap: 4,
          animation: "ovioAiIn 420ms cubic-bezier(.16,1,.3,1) both",
        }}
      >
        <div style={{
          fontSize: TYPE.eyebrow, fontWeight: 600, letterSpacing: "0.14em",
          textTransform: "uppercase", color: COLORS.textTertiary,
          padding: "0 11px", marginBottom: 10,
        }}>AI Configure</div>
        {SECTIONS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className="ovio-ai-rail-item"
              onClick={() => setSection(item.id)}
              aria-current={active}
              style={{
                background: active ? COLORS.surface : "transparent",
                color: active ? COLORS.text : COLORS.textSecondary,
                boxShadow: active ? `inset 0 0 0 1px ${COLORS.border}` : "none",
              }}
            >
              <Icon size={15} color={active ? COLORS.text : COLORS.textTertiary} />
              {item.label}
              {active && <Check size={13} style={{ marginLeft: "auto", color: COLORS.textTertiary }} />}
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 11, color: COLORS.textTertiary, lineHeight: 1.6, padding: "0 11px" }}>
          Every choice here is written into the prompt the AI receives.
        </div>
      </aside>
      )}

      <div style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
        <div
          key={section}
          style={{
            width: 700, maxWidth: "92%", margin: "0 auto", padding: "34px 0 80px",
            animation: "ovioAiIn 480ms cubic-bezier(.16,1,.3,1) both",
          }}
        >
          <PageHeader
            breadcrumb={["Workspaces", "AI Configure"]}
            title={SECTIONS.find((s) => s.id === section)?.label || "AI Configure"}
          />

          {section === "skills" && (
            <>
              <Group label="Built-in skills" sub="The sections every note is built from. Turn off what you never read.">
                {AI_SECTIONS.map((item) => (
                  <CheckRow
                    key={item.id}
                    on={behavior.skills[item.id] !== false}
                    title={item.label}
                    sub={item.desc}
                    onToggle={() => save({ ...behavior, skills: { ...behavior.skills, [item.id]: behavior.skills[item.id] === false } })}
                  />
                ))}
              </Group>

              <Group label="Your skills" sub="Add a named block of instructions. It becomes its own section, in the order shown.">
                {behavior.customSkills.length === 0 && (
                  <div style={{ padding: "15px 16px", fontSize: 12.5, color: COLORS.textTertiary, borderBottom: `1px solid ${COLORS.border}` }}>
                    No custom skills yet. Add one below or start from a preset.
                  </div>
                )}
                {behavior.customSkills.map((skill) => (
                  <div key={skill.id} style={{
                    display: "flex", alignItems: "flex-start", gap: 10,
                    padding: "12px 16px", borderBottom: `1px solid ${COLORS.border}`,
                  }}>
                    <Switch on={skill.enabled} label={`Use ${skill.name}`} onChange={() => toggleSkill(skill.id)} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: skill.enabled ? COLORS.text : COLORS.textTertiary }}>{skill.name}</div>
                      <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 3, lineHeight: 1.5 }}>{skill.prompt || "No instructions"}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSkill(skill.id)}
                      title={`Delete ${skill.name}`}
                      style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 3 }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}

                <div style={{ padding: "14px 16px", borderBottom: `1px solid ${COLORS.border}` }}>
                  <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginBottom: 7 }}>Start from a preset</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {AI_SKILL_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => addSkill(preset.name, preset.prompt)}
                        style={{
                          border: `1px solid ${COLORS.border}`, borderRadius: 6,
                          background: "transparent", color: COLORS.textSecondary,
                          fontSize: 11.5, fontWeight: 550, padding: "5px 9px",
                          cursor: "pointer", fontFamily: FONT,
                        }}
                      >
                        + {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
                  <input
                    className="ovio-ai-input"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Skill name, e.g. Interview insights"
                    maxLength={60}
                    aria-label="Skill name"
                    style={inputStyle}
                  />
                  <textarea
                    className="ovio-ai-area"
                    value={draftPrompt}
                    onChange={(e) => setDraftPrompt(e.target.value)}
                    placeholder="What should this section contain?"
                    maxLength={1200}
                    aria-label="Skill instructions"
                    style={{ ...inputStyle, height: 70, resize: "vertical", padding: "8px 10px", lineHeight: 1.5 }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      onClick={() => addSkill(draftName, draftPrompt)}
                      disabled={!draftName.trim()}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 5,
                        border: `1px solid ${draftName.trim() ? COLORS.text : COLORS.border}`,
                        borderRadius: 8, background: COLORS.surface2,
                        color: draftName.trim() ? COLORS.text : COLORS.textTertiary,
                        fontSize: 12, fontWeight: 600, padding: "6px 12px",
                        cursor: draftName.trim() ? "pointer" : "default", fontFamily: FONT,
                      }}
                    >
                      <Plus size={12} /> Add skill
                    </button>
                  </div>
                </div>
              </Group>
            </>
          )}

          {section === "instructions" && (
            <>
              <Group label="Custom instructions" sub="Read before every other rule. Use it for your role, your recurring people and what matters to you.">
                <div style={{ padding: "14px 16px" }}>
                  <textarea
                    className="ovio-ai-area"
                    value={behavior.customInstructions}
                    onChange={(e) => setBehavior({ ...behavior, customInstructions: e.target.value })}
                    onBlur={() => save(behavior)}
                    placeholder="e.g. I run product at a 40-person startup. Always separate customer asks from internal decisions, and flag anything that needs a lawyer."
                    maxLength={4000}
                    aria-label="Custom instructions"
                    style={{
                      width: "100%", minHeight: 160, resize: "vertical",
                      border: `1px solid ${COLORS.borderStrong}`, borderRadius: 8,
                      background: COLORS.surface2, color: COLORS.text,
                      fontSize: 12.5, fontFamily: FONT, outline: "none",
                      padding: "10px 12px", lineHeight: 1.6,
                    }}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7, fontSize: 11, color: COLORS.textTertiary }}>
                    <span>Saved when you leave the box.</span>
                    <span>{behavior.customInstructions.length}/4000</span>
                  </div>
                </div>
              </Group>

              <Group label="Notes language" sub="Auto follows whatever language was spoken. Pick one to force every note into it.">
                <Row title="Language">
                  <select
                    value={behavior.language}
                    onChange={(e) => patch({ language: e.target.value })}
                    aria-label="Notes language"
                    style={{
                      ...inputStyle, width: 230, appearance: "none",
                      cursor: "pointer", paddingRight: 12,
                    }}
                  >
                    {NOTE_LANGUAGES.map((language) => (
                      <option key={language} value={language}>
                        {language === "auto" ? "Auto (match the transcript)" : language}
                      </option>
                    ))}
                  </select>
                </Row>
              </Group>
            </>
          )}

          {section === "voice" && (
            <>
              <Group label="How deep" sub="One scale from a skeleton you can scan to note that miss nothing.">
                <div style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text }}>{depth.label}</div>
                    <div style={{ fontSize: 11.5, color: COLORS.textTertiary }}>{depth.level}/5</div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={behavior.depthLevel}
                    onChange={(e) => patch({ depthLevel: Number(e.target.value) })}
                    aria-label="Notes depth"
                    style={{ width: "100%", marginTop: 14, accentColor: COLORS.text, cursor: "pointer" }}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10.5, color: COLORS.textTertiary }}>
                    {AI_DEPTH_LEVELS.map((d) => <span key={d.level}>{d.label}</span>)}
                  </div>
                  <div style={{ fontSize: 12, color: COLORS.textSecondary, lineHeight: 1.6, marginTop: 14 }}>
                    {depth.instruction}
                  </div>
                </div>
              </Group>

              <Group label="Voice" sub="The tone every note, summary and follow-up is written in.">
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 8, padding: 14 }}>
                  {AI_TONES.map((tone) => {
                    const active = behavior.tone === tone.id;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => patch({ tone: tone.id })}
                        aria-pressed={active}
                        style={{
                          textAlign: "left", cursor: "pointer", fontFamily: FONT,
                          border: `1px solid ${active ? COLORS.text : COLORS.border}`,
                          background: active ? COLORS.surface2 : "transparent",
                          borderRadius: 10, padding: "10px 11px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: COLORS.text }}>
                          {tone.label}
                          {active && <Check size={11} color={COLORS.text} style={{ marginLeft: "auto" }} />}
                        </div>
                        <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 4, lineHeight: 1.45 }}>{tone.instruction}</div>
                      </button>
                    );
                  })}
                </div>
              </Group>
            </>
          )}

          {section === "filters" && (
            <>
              <Group label="Always include" sub="The AI is told these are non-negotiable.">
                {AI_INCLUDE_ITEMS.map((item) => (
                  <CheckRow
                    key={item.id}
                    on={!!behavior.include[item.id]}
                    title={item.label}
                    sub={item.instruction}
                    onToggle={() => toggleIn("include", item.id)}
                  />
                ))}
              </Group>
              <Group label="Leave out" sub="The AI is told to drop these entirely.">
                {AI_EXCLUDE_ITEMS.map((item) => (
                  <CheckRow
                    key={item.id}
                    on={!!behavior.exclude[item.id]}
                    title={item.label}
                    sub={item.instruction}
                    onToggle={() => toggleIn("exclude", item.id)}
                  />
                ))}
              </Group>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => save({ ...normalizeAiBehavior({}), customInstructions: behavior.customInstructions })}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 5,
                    border: `1px solid ${COLORS.borderStrong}`, borderRadius: 8,
                    background: "transparent", color: COLORS.textSecondary,
                    fontSize: 11.5, fontWeight: 600, padding: "6px 12px",
                    cursor: "pointer", fontFamily: FONT,
                  }}
                >
                  <RotateCcw size={11} /> Reset to defaults
                </button>
              </div>
            </>
          )}

          {section === "prompt" && (
                            <Group label="The prompt the AI receives" sub="Generated live from everything on this page. This exact text ships with every note and chat, and notes regenerate when you change these settings.">
              <pre style={{
                margin: 0, padding: "16px 18px", maxHeight: 520, overflow: "auto",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 11, lineHeight: 1.65, color: COLORS.textSecondary,
                whiteSpace: "pre-wrap", wordBreak: "break-word",
              }}>{promptText}</pre>
            </Group>
          )}
        </div>
      </div>
    </div>
  );
}
