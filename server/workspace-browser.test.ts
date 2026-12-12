import { describe, expect, it } from "vitest";
import { BROWSER_CHECK_PROMPT } from "../shared/workspace-browser";
import { createBrowserCheckHook } from "./workspace-browser";

describe("browser check instruction", () => {
  const request = (extra: Record<string, unknown> = {}) => ({ purpose: "interactive", background: false, labels: {}, metadata: {}, appendSystemPrompt: ["earlier"], ...extra });

  it("adds one instruction to an agent you talk to while the setting is on, keeping earlier ones", async () => {
    const result = await createBrowserCheckHook(async () => true)({ request: request() });
    expect(result?.appendSystemPrompt).toEqual(["earlier", BROWSER_CHECK_PROMPT]);
  });

  it("adds nothing while off, or for history reads, sub-agents, background helpers and the title helper", async () => {
    const on = createBrowserCheckHook(async () => true);
    expect(await createBrowserCheckHook(async () => false)({ request: request() })).toBeUndefined();
    expect(await on({ request: request({ purpose: "history" }) })).toBeUndefined();
    expect(await on({ request: request({ labels: { "paseo.parent-agent-id": "p" } }) })).toBeUndefined();
    expect(await on({ request: request({ background: true }) })).toBeUndefined();
    expect(await on({ request: request({ metadata: { "morphise.titleHelper": true } }) })).toBeUndefined();
  });

  it("adds nothing when the provider does not apply appended instructions", async () => {
    const capabilities = { tools: true, disabledTools: [], mcpServers: true };
    expect(await createBrowserCheckHook(async () => true)({ request: request({ capabilities: { ...capabilities, appendSystemPrompt: false } }) })).toBeUndefined();
    expect((await createBrowserCheckHook(async () => true)({ request: request({ capabilities: { ...capabilities, appendSystemPrompt: true } }) }))?.appendSystemPrompt).toEqual(["earlier", BROWSER_CHECK_PROMPT]);
  });

  it("stays out when the setting cannot be read", async () => {
    expect(await createBrowserCheckHook(async () => { throw new Error("unreadable"); })({ request: request() })).toBeUndefined();
  });
});
