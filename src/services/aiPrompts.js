export const LOCAL_CONTEXT_TOKENS = 16384;

// The three core note sections. No follow-up emails — every note focuses on
// Overview, Key Takeaways, and exhaustive pointer-based Detailed Notes covering
// both the spoken transcript and anything the user wrote.
export const AI_SECTIONS = [
  { id: "overview", label: "Overview", desc: "Clear big-picture summary" },
  { id: "keyPoints", label: "Key takeaways", desc: "High-signal bullets & decisions" },
  { id: "detailedSummary", label: "Detailed notes", desc: "Complete pointer-by-pointer coverage" },
];

// Voice presets. The instruction text is what actually reaches the model.
export const AI_TONES = [
  { id: "neutral", label: "Neutral", instruction: "Write plainly and evenly: no hype, no filler." },
  { id: "professional", label: "Professional", instruction: "Write like a precise chief-of-staff: polished, clear, business-ready, no slang." },
  { id: "casual", label: "Casual", instruction: "Write the way a smart colleague would explain it: relaxed, direct, contractions okay." },
  { id: "academic", label: "Academic", instruction: "Write like careful research notes: formal, precise, define terms, stay faithful to claims." },
  { id: "direct", label: "Blunt", instruction: "Write with maximum signal: short sentences, no hedging, lead with the conclusion." },
];

// A five-stop depth scale. Each stop is a concrete instruction, not a label.
export const AI_DEPTH_LEVELS = [
  { level: 1, label: "Skeleton", instruction: "Only the core facts, decisions, and numbers. One crisp bullet each." },
  { level: 2, label: "Brief", instruction: "Short, crisp bullets. Keep only decision-relevant content." },
  { level: 3, label: "Balanced", instruction: "Cover every topic thoroughly with clear supporting bullet points." },
  { level: 4, label: "Detailed", instruction: "This is the user's permanent record. Capture every meaningful point, reason, example, and written note in clear structured bullets." },
  { level: 5, label: "Exhaustive", instruction: "Capture EVERYTHING spoken and written: every point, sub-point, example, number, date, name, and nuance. Leave nothing out." },
];

// What the AI must include, and what it must leave out.
export const AI_INCLUDE_ITEMS = [
  { id: "decisions", label: "Decisions", instruction: "Every decision made and its reasoning." },
  { id: "actions", label: "Action items", instruction: "Concrete tasks with owners and deadlines when stated." },
  { id: "numbers", label: "Numbers & dates", instruction: "Every figure, date, price, and metric exactly as spoken or written." },
  { id: "names", label: "Names & roles", instruction: "Names, roles, brands, and organizations exactly as stated." },
  { id: "quotes", label: "Direct quotes", instruction: "Short direct quotes where exact wording matters." },
  { id: "questions", label: "Open questions", instruction: "Unresolved questions and risks." },
  { id: "timeline", label: "Timeline", instruction: "Chronological flow when events unfold over time." },
  { id: "definitions", label: "Terms & definitions", instruction: "Any term, acronym, or concept explained." },
];

export const AI_EXCLUDE_ITEMS = [
  { id: "smallTalk", label: "Small talk", instruction: "Greetings, jokes, and off-topic chatter." },
  { id: "filler", label: "Filler & repetition", instruction: "Rambling, repeated points, and verbal tics." },
  { id: "speculation", label: "Speculation", instruction: "Anything not actually stated or clearly implied." },
  { id: "techSetup", label: "Tech setup chatter", instruction: "\"Can you hear me\", mic checks, and join/leave logistics." },
  { id: "personal", label: "Personal details", instruction: "Personal details that do not matter to the topic." },
  { id: "emoji", label: "Emoji", instruction: "No emoji anywhere in the notes." },
];

// Reusable skills (follow-up email intentionally removed).
export const AI_SKILL_PRESETS = [
  { name: "Executive brief", prompt: "Open with a three-bullet brief a busy reader could scan in twenty seconds." },
  { name: "Risks & assumptions", prompt: "Add a section listing risks, assumptions, and what would invalidate them." },
  { name: "Stakeholder map", prompt: "Add a section mapping who cares about each topic and what they asked for." },
  { name: "Study cards", prompt: "Turn the key facts into concise question/answer study cards." },
  { name: "Glossary", prompt: "Collect every acronym and domain term into a short glossary." },
];

export const DEFAULT_AI_BEHAVIOR = {
  customInstructions: "",
  skills: { overview: true, keyPoints: true, detailedSummary: true },
  depth: "detailed",
  depthLevel: 5,
  tone: "professional",
  language: "auto",
  include: { decisions: true, numbers: true, names: true, questions: true },
  exclude: { smallTalk: true, filler: true, emoji: true },
  customSkills: [],
};

const EMAIL_SKILL_RE = /follow[\s-]*up\s+email/i;

export function normalizeAiBehavior(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const depthLevel = Number(source.depthLevel);
  const legacyDepth = source.depth === "concise" ? 2 : 5;
  const seen = new Set();
  const customSkills = Array.isArray(source.customSkills)
    ? source.customSkills
        .filter((skill) => {
          if (!skill || typeof skill !== "object") return false;
          const name = String(skill.name || "").trim();
          if (!name) return false;
          // Explicitly drop legacy follow-up email skills.
          if (EMAIL_SKILL_RE.test(name)) return false;
          return true;
        })
        .map((skill) => {
          const id = typeof skill.id === "string" && skill.id ? skill.id : Math.random().toString(36).slice(2, 9);
          return {
            id: seen.has(id) ? `${id}-${seen.size}` : id,
            name: String(skill.name).slice(0, 60),
            prompt: String(skill.prompt || "").slice(0, 1200),
            enabled: skill.enabled !== false,
          };
        })
        .filter((skill) => {
          if (seen.has(skill.id)) return false;
          seen.add(skill.id);
          return true;
        })
    : [];
  const picks = (value, items) =>
    Object.fromEntries(items.map((item) => [item.id, !!(value && value[item.id])]));

  const rawSkills = source.skills || {};
  return {
    customInstructions: typeof source.customInstructions === "string" ? source.customInstructions.slice(0, 4000) : "",
    skills: {
      overview: rawSkills.overview !== false,
      keyPoints: rawSkills.keyPoints !== false,
      detailedSummary: rawSkills.detailedSummary !== false,
    },
    depth: source.depth === "concise" ? "concise" : "detailed",
    depthLevel: Number.isFinite(depthLevel)
      ? Math.max(1, Math.min(5, Math.round(depthLevel)))
      : legacyDepth,
    tone: AI_TONES.some((t) => t.id === source.tone) ? source.tone : "professional",
    language: typeof source.language === "string" && source.language ? source.language : "auto",
    include: picks(source.include, AI_INCLUDE_ITEMS),
    exclude: picks(source.exclude, AI_EXCLUDE_ITEMS),
    customSkills,
  };
}

export function buildAiBehaviorBlock(behavior) {
  const b = normalizeAiBehavior(behavior);
  const lines = [];

  if (b.customInstructions.trim()) {
    lines.push(`USER'S CUSTOM INSTRUCTIONS (highest priority, follow exactly):\n${b.customInstructions.trim()}`);
  }

  const tone = AI_TONES.find((t) => t.id === b.tone);
  if (tone && tone.id !== "neutral") lines.push(`VOICE: ${tone.instruction}`);

  const depth = AI_DEPTH_LEVELS.find((d) => d.level === b.depthLevel) || AI_DEPTH_LEVELS[4];
  lines.push(`DEPTH (${depth.level}/5, ${depth.label}): ${depth.instruction}`);

  const sections = [];
  if (b.skills.overview !== false) {
    sections.push(
      "## Overview\n2-3 concise, accurate paragraphs covering the purpose, context, main topics, decisions, and outcomes from both the transcript and any user-written notes."
    );
  }
  if (b.skills.keyPoints !== false) {
    sections.push(
      "## Key Takeaways\n6-14 crisp, high-signal bullet points covering the most important insights, decisions, numbers, and conclusions. Begin each bullet with a **bold lead-in phrase**."
    );
  }
  if (b.skills.detailedSummary !== false) {
    sections.push(
      "## Detailed Notes\nOrganize EVERYTHING that was said AND everything the user wrote into clean `### <Topic>` subsections using well-structured bullet points (with nested sub-bullets where helpful). Cover every distinct idea, argument, example, fact, number, name, date, and written note accurately — leave nothing important out."
    );
  }

  b.customSkills
    .filter((skill) => skill.enabled && skill.prompt.trim() && !EMAIL_SKILL_RE.test(skill.name))
    .forEach((skill) => sections.push(`## ${skill.name}\n${skill.prompt.trim()}`));

  if (sections.length) {
    lines.push(`REQUIRED SECTIONS (exact order, after the title and TL;DR):\n\n${sections.join("\n\n")}`);
  }

  const include = AI_INCLUDE_ITEMS.filter((item) => b.include[item.id]);
  if (include.length) {
    lines.push(`ALWAYS INCLUDE:\n${include.map((item) => `- ${item.instruction}`).join("\n")}`);
  }
  const exclude = AI_EXCLUDE_ITEMS.filter((item) => b.exclude[item.id]);
  if (exclude.length) {
    lines.push(`NEVER INCLUDE:\n${exclude.map((item) => `- ${item.instruction}`).join("\n")}`);
  }

  return lines.join("\n\n");
}

export const NOTES_FORMAT_RULES = `FORMATTING (the app renders ONLY this markdown subset — use nothing else):
- "# Title" once at the very top, followed by one "> **TL;DR:** ..." line.
- Use "## Section", "### Subsection", bullet pointers ("- "), nested sub-bullets, numbered lists, and pipe tables when comparing items.
- Leave one blank line between blocks.
- NEVER write a follow-up email, sign-off, greeting, HTML, code fences, or emoji.`;

export const NOTES_LANGUAGE_RULE = `LANGUAGE:
- Write every word of the notes in the primary language of the transcript (or written notes if the transcript is empty).
- If the transcript is Hindi or mixed Hindi-English, keep names, brands, and technical terms accurate and never drop earlier paragraphs or switch language randomly.
- If the primary language is not English, translate the section headings into it while keeping the exact order and meaning.`;

export function languageRule(language) {
  if (!language || language === "auto") return NOTES_LANGUAGE_RULE;
  return `LANGUAGE:
- Write every word of the notes in ${language}, even if the transcript mixes languages.
- Keep names, product names, and quoted phrases exactly as they were spoken or written.
- Translate the section headings into ${language}, keeping their exact order and meaning.`;
}

export function buildNotesSystem(behavior) {
  const b = normalizeAiBehavior(behavior);
  return [
    "You are an expert executive note-taker. Your job is to transform spoken transcripts AND the user's own written notes into accurate, comprehensive, permanent-record markdown notes.",
    "STRICT RULES:\n- Output ONLY the markdown notes — never write a follow-up email, draft message, greeting, or commentary.\n- Cover ALL material from both the transcript and the user's written notes. Never ignore or drop the user's written notes.\n- Be completely faithful to the source. Never invent facts, names, dates, or numbers. Use 'Not mentioned' only if explicitly asked.\n- Prefer clear, scannable bullet pointers in Detailed Notes rather than dense walls of text.",
    languageRule(b.language),
    NOTES_FORMAT_RULES,
    buildAiBehaviorBlock(b),
  ].join("\n\n");
}
