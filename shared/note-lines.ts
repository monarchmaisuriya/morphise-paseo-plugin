// The line logic of the notes editor (client/notes-pill.tsx): a note is edited one block at a time, where a block is one
// line, or a whole fenced code block or table (which only render as one piece). Every other line renders on its own.

export interface NoteBlock {
  /** First and last line index, inclusive. */
  start: number;
  end: number;
  kind: "line" | "blank" | "fence" | "table";
}

const FENCE = /^\s{0,3}(```|~~~)/;
const TABLE_ROW = /^\s*\|/;

/** The note's lines grouped into blocks: fenced code (to its closing fence, or the end) and tables stay whole. */
export function noteBlocks(lines: readonly string[]): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE.exec(line);
    if (fence) {
      let end = i + 1;
      while (end < lines.length && !lines[end]!.trimStart().startsWith(fence[1]!)) end++;
      end = Math.min(end, lines.length - 1);
      blocks.push({ start: i, end, kind: "fence" });
      i = end;
    } else if (TABLE_ROW.test(line)) {
      let end = i;
      while (end + 1 < lines.length && TABLE_ROW.test(lines[end + 1]!)) end++;
      blocks.push({ start: i, end, kind: "table" });
      i = end;
    } else blocks.push({ start: i, end: i, kind: line.trim() === "" ? "blank" : "line" });
  }
  return blocks;
}

/** The block that holds line `index`, or the last one. */
export function blockAt(blocks: readonly NoteBlock[], index: number): number {
  const found = blocks.findIndex((block) => index >= block.start && index <= block.end);
  return found === -1 ? blocks.length - 1 : found;
}

const TASK = /^(\s*)((?:[-*+]|\d+[.)])\s+)?\[( |x|X)\]\s?(.*)$/;

/** A task line ("- [ ] text", or "[x] text" without a list marker): its parts, or null. */
export function taskLine(line: string): { indent: string; marker: string; done: boolean; text: string } | null {
  const match = TASK.exec(line);
  return match ? { indent: match[1]!, marker: match[2] ?? "", done: match[3] !== " ", text: match[4]! } : null;
}

/** The line with its task ticked or unticked; any other line unchanged. */
export function toggleTask(line: string): string {
  const task = taskLine(line);
  return task ? `${task.indent}${task.marker}[${task.done ? " " : "x"}] ${task.text}` : line;
}

const LIST = /^(\s*)([-*+]|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?/;

/**
 * Enter at `at` in `line`: the line before the cursor, and the new line after it. A list item continues the list on the
 * new line ("- ", the next number, an unticked "[ ] "); Enter on an empty item ends the list instead.
 */
export function splitLine(line: string, at: number): [string, string] {
  const before = line.slice(0, at);
  const after = line.slice(at);
  const list = LIST.exec(line);
  const task = taskLine(line);
  if (list) {
    const prefix = list[0]!;
    if (line.slice(prefix.length).trim() === "" && after.trim() === "") return ["", ""];
    if (at >= prefix.length) {
      const bullet = list[3] ? `${Number(list[3]) + 1}${list[4]}` : list[2]!;
      return [before, `${list[1]}${bullet}${list[5]}${list[6] ? "[ ] " : ""}${after.trimStart()}`];
    }
  } else if (task && at >= line.length - task.text.length) {
    if (task.text.trim() === "" && after.trim() === "") return ["", ""];
    return [before, `${task.indent}[ ] ${after.trimStart()}`];
  }
  return [before, after];
}

/**
 * A phone keyboard's Return key types a newline into the line instead of reporting a key the editor can stop. `next` is
 * a one-line block's text after a change: when it holds a newline, the line splits there as Enter would (`splitLine`),
 * and the text after the first newline (a paste of several lines) moves to the new line. Null when there is no newline.
 */
export function splitTyped(next: string): [string, string] | null {
  const at = next.indexOf("\n");
  if (at === -1) return null;
  return splitLine(next.slice(0, at) + next.slice(at + 1), at);
}

/** A heading line's level (1 to 6), or 0. */
export function headingLevel(line: string): number {
  const match = /^\s{0,3}(#{1,6})\s/.exec(line);
  return match ? match[1]!.length : 0;
}
