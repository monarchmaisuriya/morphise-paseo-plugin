/// <reference types="node" />
import { open } from "node:fs/promises";
import type { StatsProvider } from "../shared/stats";

// A chat's own Claude Code or Codex log read as the timeline entries the workspace pull request recorder looks at:
// assistant replies, and shell commands' output (tool results tied to a shell call). Read from the log's last
// TAIL_BYTES only, since the newest link is what counts. Nothing read is kept.
export const TAIL_BYTES = 16 * 1024 * 1024;
const SHELL_TOOLS = new Set(["Bash", "shell", "exec_command", "local_shell", "container.exec"]);

type Row = Record<string, unknown>;
const record = (value: unknown): Row => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : {});
const list = (value: unknown): Row[] => (Array.isArray(value) ? value.map(record) : []);
const texts = (value: unknown): string => typeof value === "string" ? value : list(value).map((block) => (typeof block.text === "string" ? block.text : "")).join("\n");

export interface LogEntry { timestamp: string | null; item: Row }

/** Timeline-shaped entries from log lines, in order. Exported for tests. */
export function entriesFromLines(lines: readonly string[], provider: StatsProvider): LogEntry[] {
  const shellCalls = new Set<string>();
  const entries: LogEntry[] = [];
  const reply = (timestamp: string | null, text: string) => { if (text) entries.push({ timestamp, item: { type: "assistant_message", text } }); };
  const output = (timestamp: string | null, text: string) => { if (text) entries.push({ timestamp, item: { type: "tool_call", status: "completed", detail: { type: "shell", output: text } } }); };
  for (const line of lines) {
    if (!line.trim()) continue;
    let row: Row;
    try { row = record(JSON.parse(line)); } catch { continue; }
    const timestamp = typeof row.timestamp === "string" ? row.timestamp : null;
    if (provider === "claude") {
      if (row.isSidechain === true || row.isMeta === true) continue;
      const content = record(row.message).content;
      if (row.type === "assistant") {
        for (const block of list(content)) {
          if (block.type === "text" && typeof block.text === "string") reply(timestamp, block.text);
          if (block.type === "tool_use" && typeof block.id === "string" && SHELL_TOOLS.has(String(block.name))) shellCalls.add(block.id);
        }
      } else if (row.type === "user") {
        for (const block of list(content)) if (block.type === "tool_result" && shellCalls.has(String(block.tool_use_id))) output(timestamp, texts(block.content));
      }
      continue;
    }
    if (row.type !== "response_item") continue;
    const payload = record(row.payload);
    if (payload.type === "message" && payload.role === "assistant") reply(timestamp, texts(payload.content));
    else if ((payload.type === "function_call" || payload.type === "custom_tool_call" || payload.type === "local_shell_call") && typeof payload.call_id === "string" && (payload.type === "local_shell_call" || SHELL_TOOLS.has(String(payload.name)))) shellCalls.add(payload.call_id);
    else if ((payload.type === "function_call_output" || payload.type === "custom_tool_call_output") && shellCalls.has(String(payload.call_id))) output(timestamp, texts(record(payload.output).content ?? payload.output));
  }
  return entries;
}

/** The entries in the last TAIL_BYTES of a log file. */
export async function logEntries(path: string, provider: StatsProvider, tailBytes = TAIL_BYTES): Promise<LogEntry[]> {
  const file = await open(path, "r");
  try {
    const { size } = await file.stat();
    const start = Math.max(0, size - tailBytes);
    const buffer = Buffer.alloc(size - start);
    await file.read(buffer, 0, buffer.length, start);
    const lines = buffer.toString("utf8").split("\n");
    // A read that starts mid-file starts mid-line; that first piece is not a whole row.
    return entriesFromLines(start > 0 ? lines.slice(1) : lines, provider);
  } finally { await file.close(); }
}
