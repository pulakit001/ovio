// Mobile notes engine.
//
// Three ways to write notes, all of them through the same notes team
// (see ./notesAgents.js):
//
//   1. "on-device" — Qwen3 0.6B runs on the phone with llama.cpp. The agents
//      talk to it through the OvioNotes plugin, one call per agent.
//   2. "cloud" — a free OpenRouter model does the same agent work, with
//      automatic fallback to another free model when one is busy.
//   3. The extractive writer below. No model. It groups the transcript into
//      themes and keeps the sentences that carry names, numbers, decisions and
//      tasks. It is used when a model cannot run, and to fill a block that a
//      small model skipped.
//
// Every engine returns Markdown with real heading levels, so the reader sees
// grouped sections and subheaders instead of one flat list.

import { registerPlugin } from "@capacitor/core";
import { isNativeApp } from "./speech";
import { completeFree, FREE_MODEL_CHOICES, modelLabel, resolveModelId } from "./openrouter";
import {
  normalizeDoc,
  parseThemes,
  runNotesPipeline,
  chunkText,
  cleanAnswer,
} from "./notesAgents";

const OvioNotes = registerPlugin("OvioNotes");

export { FREE_MODEL_CHOICES };

const STOP = new Set([
  "the", "and", "for", "that", "this", "with", "have", "from", "they", "will",
  "would", "there", "their", "what", "when", "then", "than", "them", "been",
  "were", "your", "you", "our", "are", "was", "but", "not", "can", "could",
  "should", "about", "into", "just", "like", "some", "because", "which",
  "while", "also", "more", "most", "very", "really", "going", "gonna", "okay",
  "yeah", "well", "right", "think", "know", "want", "need", "let", "make",
  "thing", "things", "kind", "sort", "actually", "basically", "maybe", "here",
  "there", "where", "how", "why", "who", "its", "it's", "i'm", "we're",
]);

const ACTION_RE = /\b(i will|we will|i'll|we'll|you'll|need to|needs to|has to|have to|should|must|make sure|remember to|follow up|follow-up|send|email|call|schedule|book|prepare|draft|review|share|update|finish|deadline|by (monday|tuesday|wednesday|thursday|friday|next week|tomorrow)|action item|todo|to-do)\b/i;
const DECISION_RE = /\b(decided|decision|agreed|we chose|we picked|going with|settled on|approved|confirmed|conclusion|final answer|it's settled)\b/i;
const OPEN_RE = /\?\s*$|^(what|when|where|why|how|who|which|should we|do we|can we|is there|are we)\b/i;
const RISK_RE = /\b(risk|risky|concern|worried|worry|problem|issue|blocker|delay|might fail|not sure|unclear)\b/i;

function clean(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();
}

export function splitSentences(text) {
  return clean(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => clean(s))
    .filter((s) => s.split(/\s+/).length >= 4);
}

function words(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

function rank(sentences) {
  const freq = new Map();
  sentences.forEach((sentence) => {
    words(sentence).forEach((word) => freq.set(word, (freq.get(word) || 0) + 1));
  });
  return sentences.map((sentence, index) => {
    const tokens = words(sentence);
    const hits = tokens.reduce((sum, word) => sum + (freq.get(word) || 0), 0);
    const score = tokens.length ? hits / Math.sqrt(tokens.length) : 0;
    const positionBonus = index < sentences.length * 0.2 ? 0.35 : 0;
    return { sentence, index, score: score + positionBonus };
  });
}

function topSentences(sentences, limit, exclude = new Set()) {
  return rank(sentences)
    .filter((item) => !exclude.has(item.sentence))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
}

function unique(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = item.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 90);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function makeTitle(text) {
  const first = splitSentences(text)[0] || clean(text);
  const title = first.split(/\s+/).slice(0, 7).join(" ").replace(/[.,;:!?]+$/, "");
  return title || "Untitled recording";
}

// ---------- extractive writer: no model ----------

// Groups the sentences that keep coming back to the same words. This gives the
// fallback writer real subheaders, not one long list.
function groupThemes(sentences, limit = 4) {
  const freq = new Map();
  for (const sentence of sentences) {
    for (const word of new Set(words(sentence))) {
      freq.set(word, (freq.get(word) || 0) + 1);
    }
  }
  const seeds = [...freq.entries()]
    .filter(([word, count]) => count >= 3 && word.length > 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);

  const buckets = seeds.map((word) => ({ heading: titleForWord(word), word, lines: [] }));
  const rest = [];
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    const hit = buckets.find((bucket) => lower.includes(bucket.word));
    if (hit) hit.lines.push(sentence);
    else rest.push(sentence);
  }
  const useful = buckets.filter((bucket) => bucket.lines.length >= 2);
  if (useful.length >= 2) return useful;
  return [{ heading: "Discussion", word: "", lines: rest.length >= 2 ? rest : sentences }];
}

function titleForWord(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function listBlock(heading, lines) {
  if (!lines.length) return "";
  return `### ${heading}\n${lines.map((line) => `- ${line}`).join("\n")}`;
}

export function writeNotes(transcriptText) {
  const sentences = splitSentences(transcriptText);
  if (!sentences.length) {
    return {
      engine: "on-device",
      empty: true,
      markdown: "",
      sections: {
        overview: "There is not enough speech in this recording to write notes.",
        keyPoints: [],
        decisions: [],
        actions: [],
        followUps: [],
        risks: [],
        themes: [],
      },
    };
  }

  const summary = topSentences(sentences, 3).join(" ");
  const decisions = unique(sentences.filter((s) => DECISION_RE.test(s) && !OPEN_RE.test(s))).slice(0, 5);
  const actions = unique(sentences.filter((s) => ACTION_RE.test(s) && !OPEN_RE.test(s))).slice(0, 8);
  const followUps = unique(sentences.filter((s) => OPEN_RE.test(s))).slice(0, 5);
  const risks = unique(sentences.filter((s) => RISK_RE.test(s) && !OPEN_RE.test(s))).slice(0, 4);
  const used = new Set([...decisions, ...actions, ...followUps, ...risks]);
  const keyPoints = topSentences(sentences.filter((s) => !used.has(s)), 5, used);

  const shown = new Set([...used, ...keyPoints]);
  const themes = groupThemes(sentences)
    .map((theme) => ({
      heading: theme.heading,
      lines: theme.lines.filter((line) => !shown.has(line)).slice(0, 4),
    }))
    .filter((theme) => theme.lines.length);

  const markdown = normalizeDoc(
    [
      "## Summary",
      summary,
      "",
      "## Key points",
      ...keyPoints.map((point) => `- ${point}`),
      "",
      ...themes.flatMap((theme) => [`## ${theme.heading}`, ...theme.lines.map((line) => `- ${line}`), ""]),
      "## Decisions",
      ...(decisions.length ? decisions.map((line) => `- ${line}`) : ["None"]),
      "",
      "## Action items",
      ...(actions.length ? actions.map((line) => `- ${line}`) : ["None"]),
      "",
      "## Open questions",
      ...(followUps.length ? followUps.map((line) => `- ${line}`) : ["None"]),
      "",
      "## Risks",
      ...(risks.length ? risks.map((line) => `- ${line}`) : ["None"]),
    ].join("\n")
  );

  return {
    engine: "on-device",
    empty: false,
    markdown,
    sections: {
      overview: summary,
      keyPoints,
      decisions,
      actions,
      followUps,
      risks,
      themes,
    },
  };
}

// ---------- shared parsing for saved notes ----------

const HEADINGS = [
  [/^summary$|overview|tl;?dr/i, "overview"],
  [/key points?|main points?|highlights?/i, "keyPoints"],
  [/decisions?/i, "decisions"],
  [/action items?|tasks?|next steps?|to-?dos?/i, "actions"],
  [/open questions?|questions?|parking/i, "followUps"],
  [/risks?|concerns?|blockers?/i, "risks"],
];

function headingKey(title) {
  return HEADINGS.find(([pattern]) => pattern.test(title))?.[1] || "theme";
}

function cleanLine(line) {
  return line
    .replace(/^[-*•]\s*/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim();
}

/**
 * Splits saved Markdown into the blocks the app shows. Themes keep their
 * subheadings, so the reader can see how the notes were grouped.
 */
export function sectionsFromMarkdown(markdown) {
  const sections = {
    overview: "",
    keyPoints: [],
    decisions: [],
    actions: [],
    followUps: [],
    risks: [],
    themes: [],
  };
  if (!markdown) return sections;

  let current = null;
  let theme = null;

  for (const raw of String(markdown).split(/\r?\n/)) {
    const heading = raw.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const title = heading[2].trim();
      if (level <= 1) {
        current = null;
        theme = null;
        continue;
      }
      const key = headingKey(title);
      if (key === "theme") {
        current = "theme";
        theme = { heading: title, paragraphs: [], lines: [], subs: [] };
        sections.themes.push(theme);
      } else if (key === "overview" && level === 2) {
        current = "overview";
        theme = null;
      } else if (level === 2) {
        current = key;
        theme = null;
      } else {
        // A subheading inside a theme belongs to that theme.
        current = theme ? "themeSub" : key;
        if (theme) theme.subs.push({ heading: title, lines: [] });
      }
      continue;
    }

    const line = raw.trim();
    if (!line) continue;

    if (current === "theme" && theme) {
      if (/^[-*•]\s+/.test(line)) theme.lines.push(cleanLine(line));
      else theme.paragraphs.push(cleanLine(line));
    } else if (current === "themeSub" && theme) {
      const sub = theme.subs[theme.subs.length - 1];
      if (sub) sub.lines.push(cleanLine(line));
    } else if (current === "overview") {
      const text = cleanLine(line);
      sections.overview = sections.overview ? `${sections.overview} ${text}` : text;
    } else if (current && Array.isArray(sections[current])) {
      const text = cleanLine(line);
      if (text) sections[current].push(text);
    }
  }

  for (const key of ["keyPoints", "decisions", "actions", "followUps", "risks"]) {
    sections[key] = sections[key].filter(
      (line) => line.length > 1 && !/^(none|none found|not stated|n\/a)\.?$/i.test(line)
    );
  }
  return sections;
}

// ---------- on-device model ----------

const notesListeners = new Set();
let notesWired = false;

async function wireNotes() {
  if (notesWired || !isNativeApp()) return;
  notesWired = true;
  try {
    await OvioNotes.addListener("progress", (data) =>
      notifyNotes({
        type: "progress",
        target: data.target || "",
        fraction: typeof data.fraction === "number" ? data.fraction : 0,
        label: data.label || "",
      })
    );
    await OvioNotes.addListener("download", (data) =>
      notifyNotes({
        type: "state",
        target: data.target || "",
        state: data.state || "",
        message: data.message || "",
      })
    );
  } catch {
    notesWired = false;
  }
}

function notifyNotes(event) {
  for (const listener of notesListeners) {
    try {
      listener(event);
    } catch {}
  }
}

export function onNotesModelEvent(listener) {
  wireNotes();
  notesListeners.add(listener);
  return () => notesListeners.delete(listener);
}

export async function getNotesModelStatus() {
  if (!isNativeApp()) {
    return { available: false, downloaded: false, sizeBytes: 0, expectedBytes: 0, name: "Qwen3 0.6B" };
  }
  try {
    const status = await OvioNotes.status();
    return {
      available: Boolean(status.available),
      downloaded: true,
      ready: Boolean(status.ready ?? status.downloaded),
      sizeBytes: status.sizeBytes || 0,
      expectedBytes: status.expectedBytes || 0,
      name: status.name || "Qwen3 0.6B",
      busy: Boolean(status.busy),
    };
  } catch (error) {
    return {
      available: false,
      downloaded: false,
      sizeBytes: 0,
      expectedBytes: 0,
      name: "Qwen3 0.6B",
      error: error?.message || "The notes engine did not answer.",
    };
  }
}

export async function prepareNotesModel() {
  if (!isNativeApp()) return { ready: false };
  try {
    return await OvioNotes.prepare();
  } catch (error) {
    console.warn("[ovio-mobile] could not unpack the notes model:", error?.message);
    return { ready: false, error: error?.message || "" };
  }
}

export async function downloadNotesModel() {
  return prepareNotesModel();
}

export async function deleteNotesModel() {
  return { deleted: false, builtIn: true };
}

// One agent turn on the phone model.
async function localComplete({ system, user, maxTokens }) {
  const result = await OvioNotes.chat({
    system,
    user,
    maxTokens: Math.max(120, Math.min(maxTokens || 600, 1200)),
  });
  return String(result?.text || "");
}


// A long talk is split between up to ten analyst parts, on the phone and in
// the cloud. Quick notes use fewer themes and shorter answers.
const DEPTH_LIMITS = {
  quick: {
    briefChars: 2600,
    briefParts: 6,
    themes: 2,
    sectionChars: 1800,
    keyPoints: 3,
    summaryTokens: 230,
    listTokens: 360,
    sectionTokens: 320,
  },
  detailed: {
    briefChars: 4200,
    briefParts: 10,
    themes: 3,
    sectionChars: 3000,
    keyPoints: 4,
    summaryTokens: 350,
    listTokens: 600,
    sectionTokens: 520,
  },
};

const CLOUD_DEPTH_LIMITS = {
  quick: { briefChars: 6000, briefParts: 6, themes: 2, sectionChars: 3500, keyPoints: 3, summaryTokens: 260 },
  detailed: { briefChars: 9000, briefParts: 10, themes: 5, sectionChars: 7000 },
};

async function runLocal(transcript, onStage, depth = "detailed") {
  await prepareNotesModel();
  try {
    await OvioNotes.begin();
  } catch (error) {
    throw new Error(
      error?.message || "The notes model on this phone could not start. Install the app again."
    );
  }
  try {
    return await runNotesPipeline({
      transcript,
      complete: (system, user, maxTokens) => localComplete({ system, user, maxTokens }),
      limits: DEPTH_LIMITS[depth === "quick" ? "quick" : "detailed"],
      onStage,
    });
  } finally {
    try {
      await OvioNotes.end();
    } catch {}
  }
}

// ---------- cloud ----------

const CLOUD_HINTS = {};

async function runCloud({ transcript, apiKey, model, onStage, extraModels, depth = "detailed" }) {
  let used = "";
  const complete = async (system, user, maxTokens) =>
    completeFree({
      apiKey,
      model,
      extraModels,
      system,
      user,
      maxTokens,
      temperature: 0.25,
      onModel: (served) => {
        used = served;
        CLOUD_HINTS.last = served;
      },
    });

  const result = await runNotesPipeline({
    transcript,
    complete,
    limits: { briefChars: 9000, briefParts: 3, themes: 5, sectionChars: 7000 },
    onStage,
  });
  return { ...result, model: used || resolveModelId(model) };
}

// ---------- list repair ----------

const LIST_SECTIONS = [
  ["Decisions", "decisions"],
  ["Action items", "actions"],
  ["Open questions", "followUps"],
  ["Risks", "risks"],
];

/** A small model sometimes answers the shape of a list, not its content. */
function isJunkListLine(line) {
  const text = String(line).replace(/^[-*\u2022\s]+/, "").replace(/\*\*/g, "").trim();
  if (text.length < 3) return true;
  if (/^(none|n\/a|nothing)\b/i.test(text)) return true;
  if (/\.\.\./.test(text)) return true;
  if (/^<.*>$/.test(text)) return true;
  if (/^\d+\s*(?:to|-)\s*\d+\s+(?:short\s+)?(?:bullets?|sentences?|lines?)\b/i.test(text)) return true;
  if (/^(owner|task|due date|due|person)\b/i.test(text) && text.length < 80) return true;
  // The model sometimes repeats a section name in front of the item.
  if (/^(decisions?|action items?|tasks?|next steps?|questions?|risks?|key points?|summary)\s*:/i.test(text)) return true;
  if (/and who asked it|the writer'?s? paragraph|same shape|in the order the writer|one paragraph/i.test(text)) return true;
  if (/^<.*>$/.test(text)) return true;
  // A clipped sentence ("The main risk.") carries no facts.
  if (text.split(/\s+/).length < 5) return true;
  return false;
}

function splitBlocks(text) {
  const blocks = [];
  let current = { level: 0, heading: "", lines: [] };
  for (const line of text.split("\n")) {
    const match = line.match(/^(#{1,6})\s+(.*)$/);
    if (match) {
      blocks.push(current);
      current = { level: match[1].length, heading: match[2].trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  blocks.push(current);
  return blocks;
}

const isBulletLine = (line) => /^\s*[-*\u2022]\s+/.test(line);

const bulletsOf = (block) =>
  block.lines
    .filter(isBulletLine)
    .map((line) => line.replace(/^[-*\u2022]\s*/, "").trim())
    .filter(Boolean);

// Text that was not a bullet (a writer paragraph that lost its heading).
const paragraphsOf = (block) =>
  block.lines.map((line) => line.trim()).filter((line) => line && !isBulletLine(line));

/**
 * Keeps the model lists when they carry text. When a list is missing, or it
 * only repeats the answer shape ("None - Owner - due date"), the rule based
 * writer fills that block from the transcript instead of showing junk.
 */
export function repairListSections(markdown, transcriptText) {
  const text = String(markdown || "").trim();
  if (!text) return text;
  const rule = writeNotes(transcriptText || "").sections;
  const blocks = splitBlocks(text);
  const seen = new Set();
  const loose = [];

  for (const block of blocks) {
    if (block.level < 2 || !block.heading) continue;
    const key = headingKey(block.heading);
    const isKeyPoints = /^key points$/i.test(block.heading);
    if (!isKeyPoints && !LIST_SECTIONS.some(([, name]) => name === key)) continue;
    const name = isKeyPoints ? "keyPoints" : key;
    // A list that arrived as a subheading still belongs at the top level.
    block.level = 2;
    const have = bulletsOf(block).filter((line) => !isJunkListLine(line));
    const fallback = (rule[name] || []).filter((line) => !isJunkListLine(line)).slice(0, isKeyPoints ? 5 : 6);
    if (isKeyPoints) loose.push(...paragraphsOf(block));
    const lines = have.length ? have.slice(0, 8) : fallback;
    block.lines = ["", ...(lines.length ? lines.map((line) => `- ${line}`) : ["- None"]), ""];
    seen.add(name);
  }

  // A heading that is only a placeholder ("<the first theme heading>") marks
  // a section the model never wrote.
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    if (block.level && /^<.*>$/.test(block.heading)) blocks.splice(index, 1);
  }

  if (loose.length) {
    const discussion = blocks.find(
      (block) => block.level === 2 && /^discussion$/i.test(block.heading),
    );
    if (discussion) {
      discussion.lines = [...discussion.lines.filter((line) => line.trim()), "", ...loose, ""];
    } else {
      const keyAt = blocks.findIndex((block) => block.level === 2 && /^key points$/i.test(block.heading));
      blocks.splice(keyAt >= 0 ? keyAt + 1 : 1, 0, {
        level: 2,
        heading: "Discussion",
        lines: ["", ...loose, ""],
      });
    }
  }

  const added = [];
  for (const [heading, name] of LIST_SECTIONS) {
    if (seen.has(name)) continue;
    const lines = (rule[name] || []).filter((line) => !isJunkListLine(line)).slice(0, 6);
    if (!lines.length) continue;
    added.push({ level: 2, heading, lines: ["", ...lines.map((line) => `- ${line}`), ""] });
  }
  if (!seen.has("keyPoints") && (rule.keyPoints || []).length) {
    const lines = rule.keyPoints.slice(0, 5).map((line) => `- ${line}`);
    const block = { level: 2, heading: "Key points", lines: ["", ...lines, ""] };
    const summaryAt = blocks.findIndex((item) => item.level === 2 && headingKey(item.heading) === "overview");
    blocks.splice(summaryAt >= 0 ? summaryAt + 1 : 0, 0, block);
  }
  blocks.push(...added);

  // The four lists always sit together, in this order, at the end of the page.
  const order = ["decisions", "actions", "followUps", "risks"];
  const rest = [];
  const lists = new Map();
  for (const block of blocks) {
    const key = block.level === 2 ? headingKey(block.heading) : "";
    if (order.includes(key)) {
      if (!lists.has(key)) lists.set(key, block);
    } else {
      rest.push(block);
    }
  }
  for (const key of order) {
    if (lists.has(key)) rest.push(lists.get(key));
  }
  blocks.length = 0;
  blocks.push(...rest);

  const body = blocks
    .map((block) => {
      // Bullets only belong under a heading. A stray group in the text is
      // what is left when the model lost its heading.
      const kept = block.level ? block.lines : block.lines.filter((line) => !isBulletLine(line));
      const inside = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!block.level) return inside;
      return `${"#".repeat(block.level)} ${block.heading}${inside ? `\n${inside}` : ""}`;
    })
    .filter(Boolean)
    .join("\n\n");

  const title = (text.match(/^#\s+(.+)$/m) || [])[1] || "";
  return normalizeDoc(body, { title });
}

// ---------- one entry point ----------

/**
 * Writes the notes.
 *
 * provider: "on-device" | "cloud"
 * onStage(name, index): called as each agent starts.
 */
export async function buildNotes({
  transcriptText,
  provider = "on-device",
  apiKey = "",
  model = "",
  extraModels = [],
  depth = "detailed",
  onStage,
}) {
  const transcript = String(transcriptText || "").trim();
  if (!transcript) throw new Error("There is no transcript to write notes from.");

  if (provider === "cloud") {
    if (!apiKey) {
      throw new Error("Add your OpenRouter key in Settings, or switch the notes engine to On-device.");
    }
    try {
      const result = await runCloud({ transcript, apiKey, model, onStage, extraModels, depth });
      const markdown = repairListSections(result.markdown, transcript);
      return {
        engine: `cloud:${result.model}`,
        model: result.model,
        agents: result.agents,
        empty: false,
        markdown,
        sections: sectionsFromMarkdown(markdown),
      };
    } catch (error) {
      if (!isNativeApp()) throw error;
      // The cloud did not answer. The phone team writes the notes instead.
      console.warn("[ovio-mobile] the free cloud failed, using the phone team:", error?.message);
      try {
        const local = await runLocal(transcript, onStage, depth);
        const markdown = repairListSections(local.markdown, transcript);
        return {
          engine: "on-device model",
          agents: local.agents,
          empty: false,
          markdown,
          sections: sectionsFromMarkdown(markdown),
          warning: `Free cloud notes failed, so this phone wrote them instead: ${error?.message || "no answer"}`,
        };
      } catch {
        const fallback = writeNotes(transcript);
        return {
          ...fallback,
          warning: `Free cloud notes failed, so the simple writer made them: ${error?.message || "no answer"}`,
        };
      }
    }
  }

  if (isNativeApp()) {
    try {
      const result = await runLocal(transcript, onStage, depth);
      const markdown = repairListSections(result.markdown, transcript);
      return {
        engine: "on-device model",
        agents: result.agents,
        empty: false,
        markdown,
        sections: sectionsFromMarkdown(markdown),
      };
    } catch (error) {
      console.warn("[ovio-mobile] the notes agents failed, using the extractive writer:", error?.message);
      const fallback = writeNotes(transcript);
      return { ...fallback, warning: error?.message || "" };
    }
  }

  return writeNotes(transcript);
}

export { modelLabel };
