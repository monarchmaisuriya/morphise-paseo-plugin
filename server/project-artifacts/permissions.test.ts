import type { PluginHookPayload } from "@getpaseo/plugin/server";
import { describe, expect, it } from "vitest";
import { isOwnToolRequest, registerPermissionHook } from "./permissions";

type PermissionRequest = PluginHookPayload<"agent.permission.before">["request"];

function request(fields: Partial<PermissionRequest>): PermissionRequest {
  return { id: "r1", provider: "claude", name: "other", kind: "tool", ...fields };
}

describe("isOwnToolRequest", () => {
  it.each(["artifacts_save", "artifacts_list", "artifacts_read"])("accepts %s from Paseo's server", (tool) => {
    expect(isOwnToolRequest(request({ name: `mcp__paseo__${tool}`, mcp: { server: "paseo", tool } }))).toBe(true);
  });

  it("refuses another server's tool with the same tool name", () => {
    expect(isOwnToolRequest(request({ name: "artifacts_save", mcp: { server: "other", tool: "artifacts_save" } }))).toBe(false);
  });

  it("refuses Paseo's other tools", () => {
    expect(isOwnToolRequest(request({ mcp: { server: "paseo", tool: "create_agent" } }))).toBe(false);
  });

  it("refuses matching titles from another server", () => {
    const title = "Save project artifact";
    const metadata = { serverName: "other", rawRequest: { toolCall: { title } } };
    expect(isOwnToolRequest(request({ title, metadata }))).toBe(false);
    expect(isOwnToolRequest(request({ title, metadata, mcp: { server: "other", tool: "save" } }))).toBe(false);
  });

  it("refuses text that only spells Paseo's tool, without its server identity", () => {
    expect(isOwnToolRequest(request({ name: "paseo-artifacts_save" }))).toBe(false);
    expect(isOwnToolRequest(request({ name: "paseo-artifacts_save", mcp: { server: "other", tool: "x" } }))).toBe(false);
    expect(isOwnToolRequest(request({ detail: { type: "read", filePath: "paseo-artifacts_save" } }))).toBe(false);
    expect(isOwnToolRequest(request({ metadata: { serverName: "paseo" }, description: 'run tool "artifacts_save"?' }))).toBe(false);
  });

  it("refuses requests that are not for a tool", () => {
    expect(isOwnToolRequest(request({ kind: "question", mcp: { server: "paseo", tool: "artifacts_save" } }))).toBe(false);
  });
});

it("answers its own tools by returning the decision, and leaves every other request to the user", async () => {
  let hook: (event: unknown, context: unknown) => Promise<unknown> = async () => {};
  registerPermissionHook({ addHook: (_name: string, handler: typeof hook) => { hook = handler; return () => {}; } } as never);
  // Paseo has not listed the request yet, so an answer through its API would find nothing to answer.
  const context = { paseo: { agents: { ref: () => { throw new Error("not pending"); } } } };
  expect(await hook({ agent: { id: "a" }, request: request({ mcp: { server: "paseo", tool: "artifacts_save" } }) }, context)).toEqual({ type: "allow" });
  expect(await hook({ agent: { id: "a" }, request: request({ mcp: { server: "paseo", tool: "create_agent" } }) }, context)).toBeUndefined();
});
