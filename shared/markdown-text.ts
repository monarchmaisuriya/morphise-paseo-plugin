// Markdown an agent or a person wrote, for places that hold one or two lines: no block marks, and bold, code and link
// names read from their marks. Opened text goes to Paseo's own renderer instead (client/polish/rows/prose.tsx).

export interface InlinePart { text: string; bold?: true; code?: true }

const clip = (line: string, max: number) => (line.length > max ? `${line.slice(0, max - 1)}…` : line);

const FENCE = /^\s*(?:```|~~~)/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const HEADING = /^\s*#{1,6}\s+/;
const BLOCK_MARK = /^\s*(?:>\s*)*(?:(?:[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?)?/;

/** The text as one line of inline Markdown: headings turn bold; code blocks, tables and rules go unless nothing else is there. */
export function flattenMarkdown(text: string, max: number): string {
  const source = text.slice(0, max * 40);
  const kept: string[] = [];
  let fenced = false;
  for (const line of source.split(/\r?\n/)) {
    if (FENCE.test(line)) { fenced = !fenced; continue; }
    if (fenced || TABLE_ROW.test(line) || RULE.test(line)) continue;
    const body = HEADING.test(line) ? `**${line.replace(HEADING, "").replace(/\*\*/g, "").replace(/\s*#*\s*$/, "")}**` : line.replace(BLOCK_MARK, "");
    if (body.trim() && body !== "****") kept.push(body);
  }
  const all = kept.length ? kept : source.split(/\r?\n/).filter((line) => !FENCE.test(line));
  return clip(all.join(" ").replace(/\s+/g, " ").trim(), max);
}

// Code first, so marks inside it stay as written. Emphasis needs a space or bracket before it, so globs and sums keep theirs.
const INLINE = /(?<!`)(`+)([^`]+)\1(?!`)|!?\[([^[\]]*)\]\([^()\s]*(?:\([^()\s]*\)[^()\s]*)?(?:\s+"[^"]*")?\)|\*\*(?=[^\s*])(.+?)\*\*|~~(?=\S)([^~]+)~~|(?<=^|[\s("'[])\*(?=[^\s*])([^*]*[^\s*])\*(?!\w)|(?<=^|[\s("'[])_(?=[^\s_])([^_]*[^\s_])_(?=$|[\s).,:;!?"'\]])/g;
// What a cut left open.
const OPEN_MARK = /(^|[\s("'[])\*\*(?=[\w"'`([])|`/g;

function read(text: string, bold: boolean, out: InlinePart[]) {
  const add = (value: string, code = false) => {
    if (!value) return;
    const last = out.at(-1);
    if (last && !!last.bold === bold && !!last.code === code) last.text += value;
    else out.push({ text: value, ...(bold ? { bold: true as const } : null), ...(code ? { code: true as const } : null) });
  };
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    add(text.slice(from, match.index).replace(OPEN_MARK, "$1"));
    from = match.index + match[0].length;
    const [, , code, link, strong, struck, starred, underscored] = match;
    if (code !== undefined) add(code.trim() || code, true);
    else read(link ?? strong ?? struck ?? starred ?? underscored ?? "", bold || strong !== undefined, out);
  }
  add(text.slice(from).replace(OPEN_MARK, "$1"));
}

/** One line of inline Markdown as the pieces to draw. A mark that a cut left open is dropped. */
export function inlineParts(text: string): InlinePart[] {
  const out: InlinePart[] = [];
  read(text.replace(/^\s*(?:#{1,6}|>)\s+/, ""), false, out);
  return out;
}

/** The same line without any marks, for names a screen reader says and places that draw plain text. */
export const plainLine = (text: string) => inlineParts(text).map((part) => part.text).join("");

/** Markdown cut to about `max` characters at the end of a line; a code block that the cut left open is closed. */
export function cutMarkdown(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const line = head.lastIndexOf("\n"), space = head.lastIndexOf(" ");
  const cut = head.slice(0, line > max / 2 ? line : space > max / 2 ? space : max).trimEnd();
  const open = cut.split("\n").filter((value) => FENCE.test(value)).length % 2 === 1;
  return `${cut}${open ? "\n```" : ""}\n\n…`;
}
