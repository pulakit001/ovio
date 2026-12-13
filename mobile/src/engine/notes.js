// Mobile notes engine.
//
// Desktop Ovio writes notes with a local Qwen GGUF model (about 1–4.7 GB) or
// OpenRouter. A phone browser cannot load that, so the mobile build has two
// engines of its own:
//
//   1. "on-device" (default) — a deterministic extractive writer. It finds the
//      sentences that carry the meaning of the transcript, then sorts them
//      into overview, key points, decisions, actions and open questions. No
//      download, no network, no key. It is not a language model: it never
//      invents a detail.
//   2. "cloud" — optional. The user's own OpenRouter key writes model-quality
//      notes. Only the transcript text leaves the phone.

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

function clean(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();
}

// Split on sentence marks, keep the punctuation so questions stay questions.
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
    // Early sentences carry the framing of a conversation.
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

// Make a list item read as an instruction instead of a spoken sentence.
function asAction(sentence) {
  const text = clean(sentence).replace(/[.!?]+$/, "");
  return text.replace(/^(and|so|erm|um|okay|ok|yeah)\s+/i, "");
}

export function makeTitle(text) {
  const first = splitSentences(text)[0] || clean(text);
  const title = first.split(/\s+/).slice(0, 7).join(" ").replace(/[.,;:!?]+$/, "");
  return title || "Untitled recording";
}

// The default mobile engine. Pure function: same transcript in, same notes out.
export function writeNotes(transcriptText) {
  const sentences = splitSentences(transcriptText);
  if (!sentences.length) {
    return {
      engine: "on-device",
      empty: true,
      sections: {
        overview: "There is not enough speech in this recording to write notes.",
        keyPoints: [],
        decisions: [],
        actions: [],
        followUps: [],
      },
    };
  }

  const overviewText = topSentences(sentences, 3).join(" ");

  const decisions = unique(sentences.filter((s) => DECISION_RE.test(s) && !OPEN_RE.test(s))).slice(0, 5);
  const actions = unique(sentences.filter((s) => ACTION_RE.test(s) && !OPEN_RE.test(s)))
    .slice(0, 8)
    .map(asAction);
  const followUps = unique(sentences.filter((s) => OPEN_RE.test(s))).slice(0, 6);

  const used = new Set([...decisions, ...followUps]);
  const keyPoints = topSentences(sentences.filter((s) => !used.has(s)), 6, used);

  return {
    engine: "on-device",
    empty: false,
    sections: {
      overview: overviewText,
      keyPoints,
      decisions,
      actions,
      followUps,
    },
  };
}

// ---------- optional cloud engine ----------

export const CLOUD_MODELS = [
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini" },
  { id: "anthropic/claude-3.5-haiku", label: "Claude 3.5 Haiku" },
  { id: "google/gemini-flash-1.5", label: "Gemini Flash 1.5" },
];

const CLOUD_SYSTEM = `You write meeting notes. Use only the transcript. Never invent names, dates or numbers.
Answer in markdown with exactly these headings:
## Overview
## Key points
## Decisions
## Action items
## Open questions
Write "None found." under a heading that has nothing.`;

export async function writeNotesInCloud({ apiKey, model, transcriptText }) {
  if (!apiKey) throw new Error("Add your OpenRouter key in Settings first.");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model || CLOUD_MODELS[0].id,
      temperature: 0.2,
      max_tokens: 1600,
      messages: [
        { role: "system", content: CLOUD_SYSTEM },
        { role: "user", content: `Transcript:\n\n${transcriptText.slice(0, 60000)}` },
      ],
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`OpenRouter rejected the request (${response.status}). ${detail.slice(0, 140)}`);
  }
  const data = await response.json();
  const markdown = data?.choices?.[0]?.message?.content?.trim();
  if (!markdown) throw new Error("The cloud model returned no notes.");
  return { engine: `cloud:${model || CLOUD_MODELS[0].id}`, empty: false, markdown };
}

// One entry point for the app: try the chosen engine, fall back to the device.
export async function buildNotes({ transcriptText, provider = "on-device", apiKey = "", model = "" }) {
  if (provider === "cloud" && apiKey) return writeNotesInCloud({ apiKey, model, transcriptText });
  return writeNotes(transcriptText);
}
