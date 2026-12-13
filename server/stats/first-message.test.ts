import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { firstUserMessage } from "./messages";

const fixtures = resolve(__dirname, "fixtures");

it("reads the first user message from a Claude Code and a Codex log, skipping Codex's instruction blocks", async () => {
  expect(await firstUserMessage(join(fixtures, "claude/projects/-repo-app/claude-session-1.jsonl"), "claude")).toBe("Please fix the login timeout in auth");
  expect(await firstUserMessage(join(fixtures, "codex/sessions/2026/11/16/rollout-2026-11-16T12-00-00-0199aaaa-bbbb-7ccc-8ddd-eeeeffff0000.jsonl"), "codex")).toBe("Find the parser bug");
});

it("skips tool-result-only user rows and sub-agent rows, and answers null for a log with no user text", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-first-"));
  try {
    const rows = [
      { type: "user", isSidechain: true, message: { role: "user", content: "a sub-agent prompt" } },
      { type: "user", message: { role: "user", content: [{ type: "tool_result", content: "ok" }] } },
      { type: "user", message: { role: "user", content: [{ type: "text", text: "scan https://acme.slack.com/archives/C1/p2" }] } },
    ];
    await writeFile(join(dir, "a.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n"));
    expect(await firstUserMessage(join(dir, "a.jsonl"), "claude")).toBe("scan https://acme.slack.com/archives/C1/p2");
    await writeFile(join(dir, "b.jsonl"), JSON.stringify({ type: "assistant", message: { content: "hi" } }));
    expect(await firstUserMessage(join(dir, "b.jsonl"), "claude")).toBeNull();
  } finally { await rm(dir, { recursive: true, force: true }); }
});
