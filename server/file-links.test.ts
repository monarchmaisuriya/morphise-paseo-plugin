import { describe, expect, it } from "vitest";
import { createFileLinkHook, FILE_LINK_PROMPT } from "./file-links";

describe("file link instruction", () => {
  const request = (extra: Record<string, unknown> = {}) => ({ purpose: "interactive", background: false, metadata: {}, appendSystemPrompt: ["earlier"], ...extra });
  const hook = createFileLinkHook();

  it("asks an agent to name files by absolute path, keeping earlier instructions", async () => {
    expect((await hook({ request: request() }))?.appendSystemPrompt).toEqual(["earlier", FILE_LINK_PROMPT]);
    expect(FILE_LINK_PROMPT).toContain("absolute path");
  });

  it("also reaches sub-agents and background agents, whose replies show file links too", async () => {
    expect((await hook({ request: request({ background: true }) }))?.appendSystemPrompt).toContain(FILE_LINK_PROMPT);
    expect((await hook({ request: request({ labels: { "paseo.parent-agent-id": "p" } }) }))?.appendSystemPrompt).toContain(FILE_LINK_PROMPT);
  });

  it("adds nothing for history reads, the title helper, a provider without appended instructions, or twice", async () => {
    expect(await hook({ request: request({ purpose: "history" }) })).toBeUndefined();
    expect(await hook({ request: request({ metadata: { "morphise.titleHelper": true } }) })).toBeUndefined();
    expect(await hook({ request: request({ capabilities: { tools: true, disabledTools: [], mcpServers: true, appendSystemPrompt: false } }) })).toBeUndefined();
    expect(await hook({ request: request({ appendSystemPrompt: [FILE_LINK_PROMPT] }) })).toBeUndefined();
  });
});
