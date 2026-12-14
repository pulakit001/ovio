// A small Markdown reader for the notes.
//
// The notes arrive as Markdown. Printing the raw text shows "##" in the
// middle of the page, so the app reads the block structure itself: headings,
// paragraphs, lists, quotes and rules. Only the parts the notes use are
// supported, which keeps this short and predictable.

import { Fragment } from "react";

function inline(text, keyPrefix) {
  const parts = [];
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match;
  let index = 0;

  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-i${index++}`;
    if (token.startsWith("**") || token.startsWith("__")) {
      parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      parts.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      parts.push(
        <a key={key} href={link?.[2]} target="_blank" rel="noreferrer">
          {link?.[1]}
        </a>
      );
    } else {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((part, i) =>
    typeof part === "string" ? <Fragment key={`${keyPrefix}-t${i}`}>{part}</Fragment> : part
  );
}

function splitBlocks(markdown) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];
  let list = null;
  let quote = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "p", text: paragraph.join(" ").trim() });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote) {
      blocks.push({ type: "quote", text: quote.join(" ").trim() });
      quote = null;
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushAll();
      blocks.push({ type: "h", level: Math.min(3, heading[1].length), text: heading[2].trim() });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushAll();
      blocks.push({ type: "hr" });
      continue;
    }
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      flushQuote();
      if (!list || list.ordered) {
        flushList();
        list = { type: "list", ordered: false, items: [] };
      }
      list.items.push(bullet[1]);
      continue;
    }
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      flushQuote();
      if (!list || !list.ordered) {
        flushList();
        list = { type: "list", ordered: true, items: [] };
      }
      list.items.push(ordered[1]);
      continue;
    }
    const quoted = line.match(/^>\s?(.*)$/);
    if (quoted) {
      flushParagraph();
      flushList();
      if (!quote) quote = [];
      quote.push(quoted[1]);
      continue;
    }
    flushList();
    flushQuote();
    paragraph.push(line.trim());
  }
  flushAll();
  return blocks;
}

export default function Markdown({ text, className = "" }) {
  const blocks = splitBlocks(text);
  if (!blocks.length) return null;

  return (
    <div className={`md ${className}`.trim()}>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        if (block.type === "h") {
          if (block.level <= 1) return <h2 key={key} className="md-h1">{inline(block.text, key)}</h2>;
          if (block.level === 2) return <h2 key={key} className="md-h2">{inline(block.text, key)}</h2>;
          return <h3 key={key} className="md-h3">{inline(block.text, key)}</h3>;
        }
        if (block.type === "hr") return <hr key={key} className="md-hr" />;
        if (block.type === "quote") {
          return <blockquote key={key} className="md-quote">{inline(block.text, key)}</blockquote>;
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={key} className={`md-list${block.ordered ? " ordered" : ""}`}>
              {block.items.map((item, i) => (
                <li key={`${key}-${i}`}>{inline(item, `${key}-${i}`)}</li>
              ))}
            </Tag>
          );
        }
        return <p key={key} className="md-p">{inline(block.text, key)}</p>;
      })}
    </div>
  );
}
