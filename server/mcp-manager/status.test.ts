import { expect, it, vi } from "vitest";
import { createStatusReader, parseClaudeStatus, parseCodexStatus, parseOpencodeStatus } from "./status";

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

it("reads Codex app-server status: a tool catalog is connected, a discovery error failed, no login needs sign-in", () => {
  const result = { data: [
    { name: "argocd", authStatus: "unsupported", runtimeStatus: null, tools: { list: {} }, toolsError: null },
    { name: "empty", authStatus: "oAuth", runtimeStatus: null, tools: {}, toolsError: null },
    { name: "broken", authStatus: "unsupported", runtimeStatus: null, tools: null, toolsError: "connection refused" },
    { name: "linear", authStatus: "notLoggedIn", runtimeStatus: null, tools: null, toolsError: null },
    { name: "off", authStatus: "unsupported", runtimeStatus: "disabled", tools: null, toolsError: null },
    { name: "unknown", authStatus: "unsupported", runtimeStatus: null, tools: null, toolsError: null },
  ], nextCursor: null };
  expect(Object.fromEntries(parseCodexStatus(result))).toEqual({ argocd: "connected", empty: "connected", broken: "failed", linear: "needs-auth", off: "disabled" });
  expect(parseCodexStatus(null).size).toBe(0);
});

it("reads OpenCode's documented list output", () => {
  const output = ["⚠ brevo-amplitude                 needs authentication", "✓ brevo-argocd                    connected", "✗ broken                          failed", "○ later                           disabled", "○ waiting                         pending", "No MCP servers configured"].join("\n");
  expect(Object.fromEntries(parseOpencodeStatus(output))).toEqual({ "brevo-amplitude": "needs-auth", "brevo-argocd": "connected", broken: "failed", later: "disabled" });
});

it("runs each CLI outside any project, caches per family, and reports nothing when the CLI fails", async () => {
  const run = vi.fn(async (file: string, _args: string[], cwd: string) => {
    if (file === "opencode") { expect(cwd).toBe("/fixture-home"); return "✓ docs  connected\n"; }
    expect(cwd).toMatch(/morphise-mcp-status-/);
    return "docs: https://example.test (HTTP) - ✔ Connected\n";
  });
  const codex = vi.fn(async () => { throw new Error("not installed"); });
  const reader = createStatusReader({ run, codex, home: "/fixture-home", ttlMs: 60_000 });
  expect(Object.fromEntries(await reader.get("claude"))).toEqual({ docs: "connected" });
  await reader.get("claude");
  expect(run).toHaveBeenCalledTimes(1);
  await reader.get("claude", true);
  expect(run).toHaveBeenCalledTimes(2);
  expect((await reader.get("codex")).size).toBe(0);
  expect(codex).toHaveBeenCalledTimes(1);
  expect(Object.fromEntries(await reader.get("opencode-v2"))).toEqual({ docs: "connected" });
  expect((await reader.get("pi")).size).toBe(0);
  expect(run.mock.calls.map(call => call[0])).toEqual(["claude", "claude", "opencode"]);
});
