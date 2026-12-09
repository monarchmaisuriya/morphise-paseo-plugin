import { expect, it, vi } from "vitest";
import { createStatusReader, parseClaudeStatus, parseCodexStatus } from "./status";

it("reads Claude's documented health markers and ignores servers it did not check", () => {
  const output = [
    "Checking MCP server health…",
    "",
    "docs: https://example.test/mcp (HTTP) - ✔ Connected",
    "posthog: https://example.test/mcp (HTTP) - ! Needs authentication",
    "broken: https://example.test/mcp (HTTP) - ✘ Failed to connect",
    "muted: https://example.test/mcp (HTTP) - ⊘ Disabled for this project (re-enable via /mcp)",
    "tablepro: /Applications/TablePro.app/tablepro-mcp - Not checked (folder not trusted; run `claude` here)",
    "claude.ai Intercom: https://example.test/mcp - ✔ Connected",
  ].join("\n");
  expect(Object.fromEntries(parseClaudeStatus(output))).toEqual({ docs: "connected", posthog: "needs-auth", broken: "failed", muted: "disabled", "claude.ai Intercom": "connected" });
});

it("reads Codex sign-in state only, never a connection claim", () => {
  const output = JSON.stringify([
    { name: "argocd", enabled: true, auth_status: "unsupported" },
    { name: "notion", enabled: true, auth_status: "o_auth" },
    { name: "linear", enabled: true, auth_status: "not_logged_in" },
    { name: "off", enabled: false, auth_status: "unsupported" },
  ]);
  expect(Object.fromEntries(parseCodexStatus(output))).toEqual({ linear: "needs-auth", off: "disabled" });
});

it("runs each CLI outside any project, caches per family, and reports nothing when the CLI fails", async () => {
  const run = vi.fn(async (file: string, _args: string[], cwd: string) => {
    if (file === "codex") throw new Error("not installed");
    expect(cwd).toMatch(/morphise-mcp-status-/);
    return "docs: https://example.test (HTTP) - ✔ Connected\n";
  });
  const reader = createStatusReader({ run, ttlMs: 60_000 });
  expect(Object.fromEntries(await reader.get("claude"))).toEqual({ docs: "connected" });
  await reader.get("claude");
  expect(run).toHaveBeenCalledTimes(1);
  await reader.get("claude", true);
  expect(run).toHaveBeenCalledTimes(2);
  expect((await reader.get("codex")).size).toBe(0);
  expect((await reader.get("opencode")).size).toBe(0);
  expect(run.mock.calls.map(call => call[0])).toEqual(["claude", "claude", "codex"]);
});
