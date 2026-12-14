import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { entriesFromLines, logEntries } from "./workspace-pr-log";
import { extractPrLinks } from "../shared/workspace-pr";

const PR = "https://github.com/DTSL/forms-backend-v2/pull/1017";
const at = "2026-12-14T13:00:00.000Z";
const line = (value: unknown) => JSON.stringify(value);

it("reads a Claude Code log's replies and shell output, never the user's text, other tools or sub-agents", () => {
  const lines = [
    line({ type: "user", timestamp: at, message: { content: [{ type: "text", text: "look at https://github.com/DTSL/forms-backend-v2/pull/996" }] } }),
    line({ type: "assistant", timestamp: at, message: { content: [{ type: "text", text: "Opening it." }, { type: "tool_use", id: "t1", name: "Bash", input: { command: "gh pr create" } }, { type: "tool_use", id: "t2", name: "Read", input: {} }] } }),
    line({ type: "user", timestamp: at, message: { content: [{ type: "tool_result", tool_use_id: "t1", content: `${PR}\n` }, { type: "tool_result", tool_use_id: "t2", content: "https://github.com/DTSL/forms-backend-v2/pull/5" }] } }),
    line({ type: "assistant", timestamp: at, isSidechain: true, message: { content: [{ type: "text", text: "https://github.com/DTSL/forms-backend-v2/pull/6" }] } }),
    "not json",
  ];
  expect(extractPrLinks(entriesFromLines(lines, "claude")).map((link) => [link.number, link.at])).toEqual([[1017, at]]);
});

it("reads a Codex log's replies and shell call output", () => {
  const lines = [
    line({ type: "response_item", timestamp: at, payload: { type: "message", role: "user", content: [{ type: "input_text", text: "https://github.com/DTSL/forms-backend-v2/pull/996" }] } }),
    line({ type: "response_item", timestamp: at, payload: { type: "function_call", name: "shell", call_id: "c1", arguments: "{}" } }),
    line({ type: "response_item", timestamp: at, payload: { type: "function_call_output", call_id: "c1", output: PR } }),
    line({ type: "response_item", timestamp: at, payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "Merged https://github.com/DTSL/forms-backend-v2/pull/1018" }] } }),
  ];
  expect(extractPrLinks(entriesFromLines(lines, "codex")).map((link) => link.number)).toEqual([1017, 1018]);
});

it("reads only the tail of a long log, dropping the partial first line", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-pr-log-"));
  try {
    const path = join(dir, "log.jsonl");
    const old = line({ type: "assistant", timestamp: at, message: { content: [{ type: "text", text: "https://github.com/DTSL/forms-backend-v2/pull/1" }] } });
    const recent = line({ type: "assistant", timestamp: at, message: { content: [{ type: "text", text: PR }] } });
    await writeFile(path, `${old}\n${recent}\n`);
    const links = extractPrLinks(await logEntries(path, "claude", recent.length + 10));
    expect(links.map((link) => link.number)).toEqual([1017]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
