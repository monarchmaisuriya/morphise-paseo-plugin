import { z } from "zod";

const label = z.string().trim().min(1).max(80);
const number = z.number().finite().min(-1_000_000).max(1_000_000);
const integer = number.int();
const fields = { id: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/), label };
const schema = z.discriminatedUnion("type", [
  z.object({ ...fields, type: z.literal("range"), min: integer, max: integer, step: integer.positive(), value: integer }).strict(),
  z.object({ ...fields, type: z.literal("choice"), options: z.array(label).min(2).max(32), value: integer.nonnegative() }).strict(),
  z.object({ ...fields, type: z.literal("bars"), input: fields.id, series: z.array(z.object({ label, rate: number, base: number.default(0) }).strict()).min(1).max(12) }).strict(),
]);

export type LiveRow = z.output<typeof schema>;
export type Control = Exclude<LiveRow, { type: "bars" }>;
export function validChoice(row: Control, value: number) {
  return Number.isInteger(value) && (row.type === "choice" ? value >= 0 && value < row.options.length
    : value >= row.min && value <= row.max && (value - row.min) % row.step === 0);
}

const opener = "```morphise-live";

/** Only one top-level fence. Wait for a newline before using a streamed object.
 * Invalid or unfinished final responses stay readable as ordinary Markdown. */
export function liveBlock(text: string, streaming: boolean) {
  if (text.length > 200_000 || !text.includes(opener)) return;
  const lines = text.split(/\r?\n/);
  const rows: LiveRow[] = [];
  const ids = new Set<string>(), controls = new Set<string>();
  let fence = "", start = -1, end = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (start < 0 || end >= 0) {
      if (fence) {
        if (line.trim().startsWith(fence) && [...line.trim()].every(ch => ch === fence[0])) fence = "";
      } else if (line.trimEnd() === opener) {
        if (start >= 0) return;
        start = i;
      } else fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1] ?? "";
      continue;
    }
    if (line.trimEnd() === "```") { end = i; continue; }
    if (streaming && i === lines.length - 1) break;
    if (line.length > 4096 || rows.length >= 32) return;
    if (!line.trim()) continue;
    let input: unknown;
    try { input = JSON.parse(line); } catch { return; }
    const parsed = schema.safeParse(input);
    if (!parsed.success || ids.has(parsed.data.id)) return;
    const row = parsed.data;
    ids.add(row.id);
    if (row.type === "bars") {
      if (!controls.has(row.input)) return;
    } else {
      if (row.type === "range" && (row.min >= row.max || (row.max - row.min) % row.step !== 0)) return;
      if (!validChoice(row, row.value)) return;
      controls.add(row.id);
    }
    rows.push(row);
  }
  if (!rows.length || (end < 0 && !streaming)) return;
  return { rows, before: lines.slice(0, start).join("\n"), after: end < 0 ? "" : lines.slice(end + 1).join("\n") };
}
