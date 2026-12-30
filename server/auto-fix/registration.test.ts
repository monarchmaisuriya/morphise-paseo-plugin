import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { CONSENT_METADATA_KEY } from "../../shared/auto-fix/types";
import { registerAutoFixServer } from "../auto-fix.register";
import { asCall } from "../test-scoped-paseo";
vi.mock("@getpaseo/plugin/server", () => ({ defineAgentTool: (tool: unknown) => tool, execCommand: () => { throw new Error("Real GitHub forbidden"); } }));
it("only consented interactive agents receive tools and cleanup removes hooks", async () => {
  const hooks = new Map<string, (payload: unknown, ctx: unknown) => Promise<any>>();
  const handlers = new Map<string, unknown>();
  const server = {
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }),
    handle: (contract: { name: string }, handler: unknown) => handlers.set(contract.name, handler),
    addHook: (name: string, hook: (payload: unknown, ctx: unknown) => Promise<any>) => { hooks.set(name, hook); return () => hooks.delete(name); },
  } as unknown as PluginServerContext;
  const paseo = { agents: { list: async () => ({ entries: [], pageInfo: { hasMore: false } }) } };
  const stop = registerAutoFixServer(Object.assign(server, { paseo }));
  const open = hooks.get("agent.open.before")!;
  expect(await open({ request: { metadata: {}, tools: [] } }, { paseo })).toBeUndefined();
  expect(await open({ request: { background: true, metadata: { [CONSENT_METADATA_KEY]: true }, tools: [] } }, { paseo })).toBeUndefined();
  const foreignTool = { name: "other_plugin_tool" };
  const result = await open({ request: { metadata: { [CONSENT_METADATA_KEY]: true }, tools: [foreignTool] } }, { paseo });
  expect(result.tools[0]).toBe(foreignTool);
  expect(result.tools.slice(1).map((tool: { name: string }) => tool.name)).toEqual(["autofix_status", "autofix_enable", "autofix_disable"]);
  expect([...handlers.keys()].sort()).toEqual(["autofix.changes", "autofix.check-now", "autofix.disable", "autofix.enable", "autofix.find-pr", "autofix.list", "autofix.status"]);
  await stop(); expect(hooks.size).toBe(0);
});

it("off revokes corrupt persisted state even when the global agent directory is unavailable", async () => {
  const handlers = new Map<string, (input: any, ctx: any) => Promise<any>>();
  const server = {
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }),
    handle: (contract: { name: string }, handler: (input: any, ctx: any) => Promise<any>) => handlers.set(contract.name, handler),
    addHook: () => () => {},
  } as unknown as PluginServerContext;
  let metadata: Record<string, unknown> = { "morphise.auto-fix.state": { corrupt: true }, [CONSENT_METADATA_KEY]: true };
  const list = vi.fn(async () => { throw new Error("directory unavailable"); });
  const paseo = { agents: { list, ref: () => ({ refresh: async () => ({}), get metadata() { return metadata; }, setMetadata: async (patch: Record<string, unknown>) => { metadata = { ...metadata, ...patch }; } }) } };
  const stop = registerAutoFixServer(Object.assign(server, { paseo }));
  await expect(asCall(paseo, (context) => handlers.get("autofix.list")!({}, context))).rejects.toThrow("directory unavailable");
  await expect(asCall(paseo, (context) => handlers.get("autofix.disable")!({ agentId: "owner" }, context))).resolves.toBeNull();
  expect(metadata[CONSENT_METADATA_KEY]).toBe(false);
  expect(metadata["morphise.auto-fix.state"]).toBeNull();
  expect(list).toHaveBeenCalledTimes(1);
  await stop();
});

it("gives consented agents only the Auto-fix tools their session can take", async () => {
  const hooks = new Map<string, (payload: unknown, ctx: unknown) => Promise<any>>();
  const server = { registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }), handle: () => {}, addHook: (name: string, hook: (payload: unknown, ctx: unknown) => Promise<any>) => { hooks.set(name, hook); return () => hooks.delete(name); } } as unknown as PluginServerContext;
  const paseo = { agents: { list: async () => ({ entries: [], pageInfo: { hasMore: false } }) } };
  const stop = registerAutoFixServer(Object.assign(server, { paseo }));
  const open = hooks.get("agent.open.before")!;
  const request = (capabilities: Record<string, unknown>) => ({ request: { metadata: { [CONSENT_METADATA_KEY]: true }, tools: [], capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true, ...capabilities } } });
  expect(await open(request({ tools: false }), { paseo })).toBeUndefined();
  expect((await open(request({ disabledTools: ["autofix_enable"] }), { paseo })).tools.map((tool: { name: string }) => tool.name)).toEqual(["autofix_status", "autofix_disable"]);
  await stop();
});
