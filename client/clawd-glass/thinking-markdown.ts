// Ported from Clawd Glass (CtriXin/paseo-clawd-glass v1.1.0, MIT, see NOTICE.md): client/thinking-markdown.ts, unchanged
export type ThinkingInline =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "italic"; value: string }
  | { kind: "code"; value: string };

export type ThinkingBlock =
  | { kind: "heading"; inlines: ThinkingInline[] }
  | { kind: "paragraph"; lines: ThinkingInline[][] }
  | { kind: "listItem"; bullet: string; inlines: ThinkingInline[] };

/**
 * Normalize raw reasoning/thinking text so glued Markdown headings
 * (e.g. "**Step 1****Step 2**", "done.**Next step**", or "**Title**Body...")
 * break cleanly onto separate lines before block parsing.
 */
export function normalizeThinkingText(raw: string): string {
  let text = raw.replace(/\r\n?/g, "\n").trim();
  if (!text) return "";

  // 1. Split directly adjacent bold spans: "**Title A****Title B**" -> "**Title A**\n\n**Title B**"
  text = text.replace(/\*\*([^*\n]+?)\*\*\s*(?=\*\*[^*\n]+?\*\*)/g, "**$1**\n\n");

  // 2. Break before a bold title that is glued right after sentence-ending punctuation
  text = text.replace(/([.!?。！？:;；])\s*(\*\*[^*\n]{2,120}\*\*)/g, "$1\n\n$2");

  // 3. Break after a line-leading bold title glued directly onto prose (no newline, e.g. "**Checking CLI**Looking at...")
  text = text.replace(/(^|\n)(\*\*[^*\n]{2,120}\*\*)(?=[A-Z0-9\u4e00-\u9fff])/g, "$1$2\n");

  // 4. Collapse 3+ consecutive blank lines into a single blank line
  text = text.replace(/\n{3,}/g, "\n\n");

  return text;
}

/**
 * Parse inline Markdown (`code`, **bold**, *italic*) safely without mangling
 * snake_case identifiers or incomplete streaming markers.
 */
export function parseThinkingInlines(line: string): ThinkingInline[] {
  const out: ThinkingInline[] = [];
  const tokenRe = /(`[^`\n]+`|\*\*[^*\n]+?\*\*|\*(?!\s)[^*\n]+?(?<!\s)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      out.push({ kind: "text", value: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      out.push({ kind: "code", value: token.slice(1, -1) });
    } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      out.push({ kind: "bold", value: token.slice(2, -2) });
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      out.push({ kind: "italic", value: token.slice(1, -1) });
    } else {
      out.push({ kind: "text", value: token });
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < line.length) {
    out.push({ kind: "text", value: line.slice(lastIndex) });
  }
  return out;
}

function isStandaloneBoldHeading(line: string): string | null {
  const trimmed = line.trim();
  const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
  if (headingMatch) return headingMatch[1].trim();

  // A standalone "**Title**" line (optional trailing colon) with no other text
  const boldMatch = /^\*\*([^*\n]+?)\*\*[:：]?$/.exec(trimmed);
  if (boldMatch && !boldMatch[1].includes("**")) {
    return boldMatch[1].trim();
  }
  return null;
}

export function parseThinkingMarkdown(raw: string): ThinkingBlock[] {
  const normalized = normalizeThinkingText(raw);
  if (!normalized) return [];

  const blocks: ThinkingBlock[] = [];
  const rawLines = normalized.split("\n");
  let paragraphLines: ThinkingInline[][] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ kind: "paragraph", lines: paragraphLines });
      paragraphLines = [];
    }
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const headingText = isStandaloneBoldHeading(trimmed);
    if (headingText) {
      flushParagraph();
      blocks.push({ kind: "heading", inlines: parseThinkingInlines(headingText) });
      continue;
    }

    const unordered = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (unordered) {
      flushParagraph();
      blocks.push({ kind: "listItem", bullet: "•", inlines: parseThinkingInlines(unordered[1]) });
      continue;
    }

    const ordered = /^(\d+[.)])\s+(.+)$/.exec(trimmed);
    if (ordered) {
      flushParagraph();
      blocks.push({ kind: "listItem", bullet: ordered[1], inlines: parseThinkingInlines(ordered[2]) });
      continue;
    }

    paragraphLines.push(parseThinkingInlines(trimmed));
  }

  flushParagraph();
  return blocks;
}
