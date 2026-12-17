import { describe, expect, it } from "vitest";
import { createClaudeArtifactsHook } from "./claude-artifacts";

const open = (request: { provider: string; purpose?: string; env?: Record<string, string> }) => ({ request: { purpose: "interactive", env: {}, ...request } });

describe("the Claude Artifacts switch", () => {
  it("turns the tools on for Claude agents, custom Claude providers included, while the setting is on", async () => {
    const hook = createClaudeArtifactsHook(async () => true);
    expect((await hook(open({ provider: "claude", env: { A: "1" } })))?.env).toEqual({ A: "1", CLAUDE_CODE_ARTIFACT: "1" });
    expect((await hook(open({ provider: "claude-work" })))?.env).toEqual({ CLAUDE_CODE_ARTIFACT: "1" });
  });

  it("leaves other providers, history reads and a value set elsewhere alone", async () => {
    const hook = createClaudeArtifactsHook(async () => true);
    expect(await hook(open({ provider: "codex" }))).toBeUndefined();
    expect(await hook(open({ provider: "opencode/litellm/claude-opus" }))).toBeUndefined();
    expect(await hook(open({ provider: "claude", purpose: "history" }))).toBeUndefined();
    expect(await hook(open({ provider: "claude", env: { CLAUDE_CODE_ARTIFACT: "0" } }))).toBeUndefined();
  });

  it("does nothing while the setting is off or can't be read", async () => {
    expect(await createClaudeArtifactsHook(async () => false)(open({ provider: "claude" }))).toBeUndefined();
    expect(await createClaudeArtifactsHook(async () => { throw new Error("unreadable"); })(open({ provider: "claude" }))).toBeUndefined();
  });
});
