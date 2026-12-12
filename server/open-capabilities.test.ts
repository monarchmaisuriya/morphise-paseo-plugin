import { describe, expect, it } from "vitest";
import { MORPHISE_AGENT_TOOLS, toolPolicyLines } from "../shared/tool-policy";
import { SHOW_TOOL } from "../shared/show";
import { acceptsMcpServers, appliesSystemPrompt, createToolPolicyNote, deliverableTools } from "./open-capabilities";

const capabilities = (extra: Partial<{ tools: boolean; disabledTools: string[]; appendSystemPrompt: boolean; mcpServers: boolean }> = {}) => ({ tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true, ...extra });
const tools = [{ name: "a" }, { name: "b" }];

describe("what a session can take", () => {
  it("gives every tool, prompt and MCP server when the host sends no capabilities", () => {
    expect(deliverableTools(undefined, tools)).toEqual(tools);
    expect(acceptsMcpServers(undefined)).toBe(true);
    expect(appliesSystemPrompt(undefined)).toBe(true);
  });

  it("gives no tools when Paseo delivers none, and leaves out tools the policy blocks", () => {
    expect(deliverableTools(capabilities({ tools: false }), tools)).toEqual([]);
    expect(deliverableTools(capabilities({ disabledTools: ["b"] }), tools)).toEqual([{ name: "a" }]);
  });

  it("follows the provider for MCP servers and appended instructions", () => {
    expect(acceptsMcpServers(capabilities({ mcpServers: false }))).toBe(false);
    expect(appliesSystemPrompt(capabilities({ appendSystemPrompt: false }))).toBe(false);
  });
});

describe("tool policy note", () => {
  it("remembers Morphise's blocked tools per provider, replaced on each open, and ignores other tools", async () => {
    const note = createToolPolicyNote(MORPHISE_AGENT_TOOLS);
    await note.hook({ request: { provider: "codex", capabilities: capabilities({ disabledTools: ["workspace_checkpoint", "other_plugin", SHOW_TOOL] }) } });
    await note.hook({ request: { provider: "claude", capabilities: capabilities({ disabledTools: ["autofix_status"] }) } });
    expect(note.read()).toEqual({ blocked: [{ provider: "claude", tools: ["autofix_status"] }, { provider: "codex", tools: [SHOW_TOOL, "workspace_checkpoint"] }] });
    expect(toolPolicyLines(note.read())).toEqual(["Blocked by tool policy for claude: autofix_status", `Blocked by tool policy for codex: ${SHOW_TOOL}, workspace_checkpoint`]);
    await note.hook({ request: { provider: "codex", capabilities: capabilities({ disabledTools: ["other_plugin"] }) } });
    expect(note.read().blocked.map((entry) => entry.provider)).toEqual(["claude"]);
  });

  it("keeps what it knew when an older host sends no capabilities", async () => {
    const note = createToolPolicyNote(MORPHISE_AGENT_TOOLS);
    await note.hook({ request: { provider: "codex", capabilities: capabilities({ disabledTools: [SHOW_TOOL] }) } });
    await note.hook({ request: { provider: "codex" } });
    expect(note.read().blocked).toHaveLength(1);
  });
});
