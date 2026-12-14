// The notes team.
//
// One small model writing a whole meeting in one answer gives flat notes: a
// summary, then loose bullets. Ovio Mobile splits the work between agents
// instead. Each agent has one job and one small output:
//
//   1. Analyst      reads the transcript (in parts if it is long) and writes a
//                   factual brief: who spoke, what was said, the numbers, the
//                   exact words that matter.
//   2. Planner      reads the brief and decides how the notes are grouped:
//                   2-5 themes, each with a heading a person would write.
//   3. Writer       one agent per theme. It writes that theme only: a short
//                   paragraph, then bullets, then a subheading if the theme
//                   really has two parts.
//   4. Registrars   decide what counts as a decision, an action item, a risk
//                   and an open question. This is the part small models get
//                   wrong, so it has its own strict prompt.
//   5. Editor       merges the sections, removes repeats and writes the final
//                   Markdown with one heading level per idea.
//
// The same agents run against the phone model and against a free OpenRouter
// model. The only difference is the size of each input and the number of
// themes.

const MAX_BRIEF_WORDS = 420;

const ANALYST = `You are the analyst on a notes team. You read one meeting transcript and write a factual brief for the writers who come after you.

Use only the transcript. Never add a name, number, date, owner, reason or outcome that is not there.

The brief must keep:
- what kind of conversation this is (standup, sales call, interview, class, planning, personal note)
- the people and teams that are named, and how they are labelled in the talk
- every number, date, deadline, price and amount, exactly as said
- what each person wants, proposes, reports or worries about
- any exact phrase that carries the meaning; keep it in quotes

Drop greetings, filler, false starts and repetition. Do not summarise the whole thing in one line: the writers need the pieces.

Write at most ${MAX_BRIEF_WORDS} words. Use these labels, and skip a label when it has nothing:

TYPE: one line
PEOPLE: one line
NUMBERS: one line
FACTS:
- one fact per line, each with the speaker when known
QUOTES:
- "exact words" — speaker`;

const PLANNER = `You are the planner on a notes team. You group the notes so a reader can find things again.

Read the brief. Choose 2 to {MAX} themes that match how the talk actually divided. A theme is a subject, not a time slot: "Pricing and the annual plan", not "Second part". Put a subject that was only mentioned once inside the theme it belongs to. Never make a theme for small talk.

Each heading is 2 to 5 words, in Title case, no numbering, no colon at the end. The scope line says which facts belong to it.

Answer in exactly this shape:
TITLE: a short title for the recording, at most 8 words
1. <heading> :: <what belongs here, one line>
2. <heading> :: <what belongs here, one line>
Add a line only when you need it. No other text.`;

const WRITER = `You are the writer for one theme of a meeting's notes.

Write only this theme. Use only the brief and the transcript part you are given. Never add a fact that is not there.

Shape:
### <heading>
One short paragraph, 2 to 4 sentences, plain language, that says what happened here and why it mattered.
- 2 to 4 bullets with the specific details: names, numbers, dates, what someone will do.

If, and only if, this theme clearly has two parts, add a second subheading with "### " and give it its own paragraph or bullets. Never use more than two subheadings.

Rules:
- Write sentences, not labels. No "Discussion:" or "Notes:".
- Keep a number or a name in a bullet when the source has one.
- Do not repeat the same point in the paragraph and the bullet.
- Do not write a conclusion, an introduction or a heading for the whole notes.
- No bold labels at the start of a bullet.`;

const REGISTRARS = `You are the registrar on a notes team. You separate four things that small models mix up.

DEFINITIONS
- A decision was made only if someone said it is decided: "we will", "decided", "agreed", "approved", "going with", "final".
- An action item is a task someone accepted or was given. Not a wish, an idea or a question.
- A risk is something that can go wrong, or a concern someone raised.
- An open question is something asked and not answered, or left for later.

RULES
- Use only the brief and the transcript part.
- Never invent an owner or a due date. If it was not said, write "owner not stated" or "no date".
- A decision is not a task. Do not put the same item in both lists.
- Write "None" under a heading with nothing. Never pad.
- One item per bullet, at most 8 bullets per heading.
- Plain bullets only. Never start a bullet with a label such as "Decision:", "Task:", "Owner:", "Person:", "Due date:", "Question:" or "Risk:".

Answer in exactly this shape and nothing else:

### Decisions
- the decision, and who decided

### Action items
- Owner — task — due date

### Open questions
- the question, and who asked it if known

### Risks
- the risk, and why it matters`;

const EDITOR = `You are the editor of a set of meeting notes. You receive the writer's themed sections and the registrar's lists.

Produce the final notes. Follow this exact structure:

## Summary
One paragraph, 3 to 5 sentences. What this conversation was, what was settled, and what happens next.

## Key points
- 3 to 5 bullets, the most important facts, each one line.

## <the first theme heading>
The writer's paragraph, edited for clarity.
- the writer's bullets
### <subheading> only if the writer used one

## <the next theme heading>
...same shape, in the order the writer gave...

## Decisions
- ... or "None"

## Action items
- Owner — task — due date ... or "None"

## Open questions
- ... or "None"

## Risks
- ... or "None"

EDITING RULES
- Use only the material you receive. Never add a fact.
- Keep every name, number and date exact.
- Remove a sentence that repeats another. Do not shorten a specific detail into a vague one.
- Do not merge two themes that are about different subjects, and do not split one theme.
- Keep the heading levels: "##" for a main part, "###" for a part inside a theme. Never go deeper.
- No preamble, no closing line, no code fence, no table of contents.
- Write in English.`;

function wordCount(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function chunkText(text, size) {
  const clean = String(text || "").trim();
  if (clean.length <= size) return [clean];
  const parts = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(
        window.lastIndexOf(". "),
        window.lastIndexOf("? "),
        window.lastIndexOf("! "),
        window.lastIndexOf("। "),
        window.lastIndexOf("\n")
      );
      if (cut > size * 0.5) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) parts.push(piece);
    start = end;
  }
  return parts;
}

/** Strips the things a model adds around an answer. */
export function cleanAnswer(text) {
  return String(text || "")
    .replace(/^\s*```[a-z]*\s*/i, "")
    .replace(/```\s*$/i, "")
    .replace(/<\/?think>/gi, "")
    .replace(/<\|im_(start|end)\|>/g, "")
    .trim();
}

function themeWords(theme) {
  return `${theme.heading} ${theme.scope}`
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3);
}

/** The part of the transcript that belongs to one theme. */
function excerptFor(transcript, theme, maxChars) {
  const sentences = String(transcript || "")
    .split(/(?<=[.!?।])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 24);
  if (!sentences.length) return String(transcript || "").slice(0, maxChars);

  const words = new Set(themeWords(theme));
  const scored = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    let hits = 0;
    for (const word of words) if (lower.includes(word)) hits += 1;
    return { sentence, index, hits };
  });

  const keep = scored.filter((item) => item.hits > 0);
  const pool = keep.length >= 4 ? keep : scored;
  const picked = [];
  let length = 0;
  for (const item of pool) {
    if (length + item.sentence.length > maxChars) break;
    picked.push(item);
    length += item.sentence.length + 1;
  }
  if (!picked.length) return String(transcript || "").slice(0, maxChars);
  return picked
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence)
    .join(" ");
}

export function parseThemes(text, limit) {
  const themes = [];
  for (const raw of cleanAnswer(text).split(/\r?\n/)) {
    const line = raw.replace(/^\s*\d+[.)]\s*/, "").trim();
    if (!line || /^TITLE\s*:/i.test(line)) continue;
    const match = line.match(/^(.{2,70}?)\s*(?:::|\||—|-)\s*(.+)$/);
    if (!match) continue;
    const heading = match[1]
      .replace(/^#+\s*/, "")
      .replace(/^["'*]+|["'*.]+$/g, "")
      .trim();
    const scope = match[2].replace(/^["'*]+|["'*.]+$/g, "").trim();
    if (!heading || !scope || heading.length < 3) continue;
    if (themes.some((item) => item.heading.toLowerCase() === heading.toLowerCase())) continue;
    themes.push({ heading: heading.slice(0, 60), scope: scope.slice(0, 240) });
  }
  return themes.slice(0, limit);
}

export function parseTitle(text, transcript) {
  const line = cleanAnswer(text)
    .split(/\r?\n/)
    .find((row) => /^TITLE\s*:/i.test(row));
  const title = line ? line.replace(/^TITLE\s*:\s*/i, "").trim().replace(/^["'*]+|["'*.]+$/g, "") : "";
  if (title && title.length >= 4) return title.slice(0, 90);
  const first = String(transcript || "").trim().split(/[.!?]/)[0] || "Untitled recording";
  return first.split(/\s+/).slice(0, 8).join(" ").replace(/[.,;:!?]+$/, "") || "Untitled recording";
}

/** Puts the agent answers into one document, even when the editor fails. */
export function assemble({ title, summary, keyPoints, sections, lists }) {
  const out = [];
  if (title) out.push(`# ${title}`, "");
  if (summary) out.push("## Summary", summary.trim(), "");
  if (keyPoints?.length) {
    out.push("## Key points", ...keyPoints.map((point) => `- ${point}`), "");
  }
  for (const section of sections) {
    const body = cleanAnswer(section.text)
      .replace(/^#+\s*[^\n]*\n/, "") // drop the writer's own heading
      .trim();
    if (!body) continue;
    out.push(`## ${section.heading}`, body, "");
  }
  for (const block of lists) {
    if (!block) continue;
    const body = Array.isArray(block.lines)
      ? block.lines.join("\n")
      : cleanAnswer(block).replace(/^#+\s*[^\n]*\n/, "").trim();
    if (body) out.push(`## ${block.heading}`, body, "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const SUMMARY_SYSTEM = `You write the summary block of meeting notes. Use only the brief. Write one paragraph of 3 to 5 sentences: what the conversation was, what was settled, and what happens next. No bullet points, no heading, no preamble. English only.`;

const KEYPOINTS_SYSTEM = `You write the key points of meeting notes. Use only the brief. Write 3 to 5 short bullets, one fact each, most important first. No heading, no introduction, no other text. English only.`;

function bullets(text, limit = 6) {
  return cleanAnswer(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").replace(/^#+\s*/, "").trim())
    .filter((line) => line.length > 8 && !/^none\b/i.test(line))
    .slice(0, limit);
}

/**
 * Runs the whole notes team.
 *
 * complete(system, user, maxTokens) -> Promise<string>
 * Limits change per engine: the phone model reads less per call.
 */
export async function runNotesPipeline({ transcript, complete, limits = {}, onStage }) {
  const config = {
    briefChars: 6000,
    // A long transcript is split between at most ten analyst parts.
    briefParts: 10,
    themes: 4,
    sectionChars: 5000,
    keyPoints: 5,
    summaryTokens: 400,
    listTokens: 700,
    sectionTokens: 700,
    ...limits,
  };

  const text = String(transcript || "").trim();
  if (!text) throw new Error("There is no transcript to write notes from.");

  const agentLog = [];
  const mark = (name, note) => {
    agentLog.push({ name, note });
    onStage?.(name, agentLog.length);
  };

  // 1. Analyst. A long transcript is read in parts, then the parts are joined.
  mark("Analyst");
  const needed = Math.ceil(text.length / config.briefChars) || 1;
  const limit = Math.max(1, Math.min(10, config.briefParts));
  // Short talk keeps its few parts. A long talk is spread over up to ten.
  const parts = chunkText(text, needed >= limit ? Math.ceil(text.length / limit) : config.briefChars).slice(0, limit);
  const briefs = [];
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const user =
      parts.length === 1
        ? `<transcript>\n${part}\n</transcript>`
        : `This is part ${index + 1} of ${parts.length} of one transcript. Keep the facts that belong to this part only.\n\n<transcript part="${index + 1}">\n${part}\n</transcript>`;
    const answer = await complete(ANALYST, user, 600);
    if (answer.trim()) briefs.push(cleanAnswer(answer));
  }
  const brief = briefs.join("\n\n").slice(0, Math.min(6000, Math.round(config.briefChars * 1.2)));
  if (!brief.trim()) throw new Error("The notes agents could not read this transcript.");

  // 2. Planner.
  mark("Planner");
  let themes = [];
  let title = "";
  try {
    const planned = await complete(PLANNER.replace("{MAX}", String(config.themes)), `<brief>\n${brief}\n</brief>`, 400);
    themes = parseThemes(planned, config.themes);
    title = parseTitle(planned, text);
  } catch {
    themes = [];
  }
  if (!themes.length) {
    themes = [{ heading: "Discussion", scope: "The main points of the conversation." }];
  }
  if (!title) title = parseTitle("", text);

  // 3. One writer per theme.
  const sections = [];
  for (const theme of themes) {
    mark(`Writer: ${theme.heading}`);
    const excerpt = excerptFor(text, theme, config.sectionChars);
    try {
      const answer = await complete(
        WRITER,
        `<theme>${theme.heading}</theme>\n<scope>${theme.scope}</scope>\n\n<brief>\n${brief}\n</brief>\n\n<transcript>\n${excerpt}\n</transcript>`,
        config.sectionTokens
      );
      const cleaned = cleanAnswer(answer);
      if (cleaned && wordCount(cleaned) > 8) sections.push({ heading: theme.heading, text: cleaned });
    } catch {
      // Keep going: the other themes still make a useful document.
    }
  }

  // 4. Registrars.
  mark("Registrar");
  let registrars = "";
  try {
    registrars = await complete(
      REGISTRARS,
      `<brief>\n${brief}\n</brief>\n\n<transcript>\n${excerptFor(text, { heading: "decisions actions risks questions", scope: "" }, config.sectionChars)}\n</transcript>`,
      config.listTokens
    );
  } catch {
    registrars = "";
  }

  const listBlocks = extractListBlocks(registrars);

  // 5. Summary and key points.
  mark("Summary");
  let summary = "";
  let keyPoints = [];
  try {
    summary = cleanAnswer(await complete(SUMMARY_SYSTEM, `<brief>\n${brief}\n</brief>`, config.summaryTokens));
  } catch {
    summary = "";
  }
  try {
    keyPoints = bullets(await complete(KEYPOINTS_SYSTEM, `<brief>\n${brief}\n</brief>`, config.summaryTokens), config.keyPoints);
  } catch {
    keyPoints = [];
  }

  // 6. Editor. If it fails, the parts are joined as they are.
  mark("Editor");
  let final = "";
  try {
    const editorInput = [
      `<summary>${summary}</summary>`,
      `<key-points>\n${keyPoints.map((point) => `- ${point}`).join("\n")}\n</key-points>`,
      ...sections.map((section) => `<section title="${section.heading}">\n${section.text}\n</section>`),
      `<lists>\n${registrars}\n</lists>`,
    ].join("\n\n");
    final = cleanAnswer(await complete(EDITOR, editorInput, 1600));
  } catch {
    final = "";
  }

  if (!/^##\s+/m.test(final) || !/##\s+Summary/i.test(final) || final.length < 240) {
    final = assemble({ title, summary, keyPoints, sections, lists: listBlocks });
  }

  const normalized = normalizeDoc(final, { title });
  return {
    markdown: normalized,
    title,
    themes,
    agents: agentLog,
    brief,
  };
}

const LIST_HEADINGS = [
  [/decisions?/i, "Decisions"],
  [/action|task|next step|to-?do/i, "Action items"],
  [/open question|question/i, "Open questions"],
  [/risks?|concerns?/i, "Risks"],
];

// A small model often answers "Task: x / Owner: y / Due: z" instead of one
// line per item. These patterns fold those runs into a single bullet.
const FIELD_PATTERNS = [
  ["text", /^(?:decision|question|risk|task|item|answer)\s*:\s*(.+)$/i],
  ["owner", /^(?:owner|person|who|assignee|by)\s*:\s*(.+)$/i],
  ["due", /^(?:due(?:\s*date)?|date|deadline|when)\s*:\s*(.+)$/i],
];

export function foldLabelLines(lines) {
  const out = [];
  let pending = null;
  const flush = () => {
    if (!pending) return;
    const parts = [pending.text, pending.owner, pending.due]
      .map((value) => (value || "").replace(/[.;,\s]+$/, "").trim())
      .filter(Boolean);
    if (parts.length) out.push(parts.join(" — "));
    pending = null;
  };
  for (const line of lines) {
    const body = line.replace(/^\s*[-*•]\s*/, "").trim();
    if (!body || /^none\b/i.test(body)) continue;
    let field = "";
    let value = "";
    for (const [name, pattern] of FIELD_PATTERNS) {
      const match = body.match(pattern);
      if (match) {
        field = name;
        value = match[1].trim();
        break;
      }
    }
    if (!field) {
      flush();
      out.push(body);
      continue;
    }
    if (field === "text") {
      if (pending?.text) flush();
      if (!pending) pending = { text: "", owner: "", due: "" };
      pending.text = value;
    } else {
      if (!pending) pending = { text: "", owner: "", due: "" };
      if (!pending[field]) pending[field] = value;
    }
  }
  flush();
  return out;
}

export function extractListBlocks(text) {
  const blocks = [];
  let current = null;
  for (const raw of cleanAnswer(text).split(/\r?\n/)) {
    const heading = raw.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      const match = LIST_HEADINGS.find(([pattern]) => pattern.test(heading[1]));
      current = match ? { heading: match[1], lines: [] } : null;
      if (current) blocks.push(current);
      continue;
    }
    if (!current) continue;
    const line = raw.trim();
    if (line) current.lines.push(line);
  }
  for (const block of blocks) {
    block.lines = foldLabelLines(block.lines).map((line) => `- ${line}`);
  }
  return blocks.filter((block) => block.lines.length);
}

/** Normalises the final Markdown: headings, spacing, no stray prose. */
export function normalizeDoc(markdown, { title = "" } = {}) {
  let text = cleanAnswer(markdown)
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s*Overview\s*$/gim, "## Summary")
    .replace(/^#{1,6}\s*TL;?DR\s*$/gim, "## Summary")
    .replace(/^#{1,6}\s*Key takeaways?\s*$/gim, "## Key points")
    .replace(/^#{1,6}\s*Action points?\s*$/gim, "## Action items")
    .replace(/^#{1,6}\s*Next steps\s*$/gim, "## Action items")
    .replace(/^#{1,6}\s*Open questions?\s*(and|&)\s*risks?\s*$/gim, "## Open questions")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Drop a repeated document heading at the top, then put the title back once.
  const firstHeading = text.match(/^#\s+(.+)\n+/);
  if (firstHeading) text = text.slice(firstHeading[0].length).trim();

  text = text
    .split("\n")
    // A stray "Decision: ..." label reads badly; the bullet carries the text.
    .map((line) =>
      line
        .replace(/^(#{4,6})\s+/, "### ")
        .replace(
          /^(\s*[-*•]\s+)(?:decision|task|question|risk|owner|person|assignee|due(?:\s*date)?|date)\s*:\s*/i,
          "$1",
        ),
    )
    .join("\n")
    .replace(/([^\n])\n(#{2,3}\s)/g, "$1\n\n$2");

  // A small model echoes the answer shape: "<heading>", "<lists>", and
  // "- 3 to 5 bullets, ...". None of that belongs in the notes.
  text = text
    .replace(/<\/?[a-zA-Z][^<>]{0,60}>/g, "")
    .split("\n")
    .filter(
      (line) =>
        !/^\s*[-*\u2022]?\s*\d+\s*(?:to|\u2013|-)\s*\d+\s+(?:short\s+)?(?:bullets?|sentences?|words?|lines?)\b/i.test(line) &&
        // The model sometimes copies the instructions it was given.
        !/the writer'?s? paragraph|same shape|in the order the writer|and who asked it|one paragraph|no preamble|each one line|bullet points, no heading/i.test(line),
    )
    .map((line) => (/^#{1,6}\s*$/.test(line) ? "" : line))
    .join("\n");

  // A writer paragraph that landed under the key points needs its own
  // heading, so every block in the notes has a title.
  text = text.replace(
    /(^##\s+Key points\s*\n(?:[ \t]*-[^\n]*\n)+)[ \t]*\n(?=[^#\n])/m,
    "$1\n## Discussion\n",
  );

  if (!/^##\s+Summary/im.test(text)) {
    text = `## Summary\n${text}`;
  }

  const heading = title ? `# ${title.trim()}\n\n` : "";
  return `${heading}${text}`.trim();
}
