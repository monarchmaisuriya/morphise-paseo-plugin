import { expect, test } from "vitest";
import type { AgentToolContext, PluginSessionOpenRequest, PluginServerContext } from "@getpaseo/plugin/server";
import { documentSchema } from "../shared/document";
import { createStepsPublication } from "./step-publication";
import { buildBrief, stepsAreCurrent } from "../shared/chat-brief";

function setup(provider = "dummy") {
  const document = documentSchema.parse({});
  const publication = createStepsPublication({ read: async () => ({ status: "ready", values: document, revision: "1" }) });
  const handlers = new Map<string, Function>();
  publication.register({ handle: (definition: { name: string }, handler: Function) => handlers.set(definition.name, handler), addHook: () => () => {} } as unknown as PluginServerContext);
  const request = { agentId: "caller", workspaceId: "w", provider, purpose: "interactive", background: false, metadata: {}, env: {}, tools: [], appendSystemPrompt: ["Existing instruction"], capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true } } as unknown as PluginSessionOpenRequest;
  let requestId = "first-request", turnId = "turn-1";
  const rows: any[] = [];
  const refs: string[] = [];
  const controller = new AbortController();
  const context = {
    agent: { id: "caller", provider, metadata: {}, background: false }, signal: controller.signal,
    paseo: { agents: { ref: (id: string) => {
      refs.push(id);
      return {
        refresh: async () => ({ agent: { id, provider, activeTurn: { turnId } } }),
        timeline: {
          refetch: async () => ({ entries: [{ turnId, timestamp: "2026-12-27T10:00:00Z", item: { type: "user_message", text: "Verify the change", messageId: requestId } }, ...rows.map(item => ({ turnId, timestamp: "2026-12-27T10:01:00Z", item }))] }),
          append: async (item: unknown) => { rows.push({ ...(item as object), pluginId: "morphise" }); return { seq: rows.length, epoch: "e" }; },
        },
      };
    } } },
  } as unknown as AgentToolContext;
  return { publication, request, context, rows, refs, handlers, controller, document, nextRequest: () => { requestId = "next-request"; turnId = "turn-2"; } };
}

test.each(["claude", "codex", "opencode", "copilot", "pi", "mistral-vibe", "custom-provider"])("%s receives the same publication contract when session tools are supported", async provider => {
  const s = setup(provider);
  const opened = await s.publication.open({ request: s.request });
  expect(opened?.tools.map(tool => tool.name)).toEqual(["morphise_steps_update"]);
  expect(opened?.appendSystemPrompt?.[0]).toBe("Existing instruction");
  expect(await s.handlers.get("steps.support")!({ agentId: "caller" })).toEqual({ status: "available", reason: "" });
});

test("publisher binds updates to a read request token, replaces and clears only its caller's list", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  const read = await s.publication.tool.execute({ action: "read" }, s.context);
  expect(read.structuredContent).toMatchObject({ request_id: "first-request" });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Verify", status: "pending" }] }, s.context);
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Verify", status: "completed" }] }, s.context);
  const brief = buildBrief({ id: "caller", title: null, parentAgentId: null }, [{ turnId: "turn-1", item: { type: "user_message", text: "Verify the change", messageId: "first-request" } }, ...s.rows.map(item => ({ turnId: "turn-1", item }))], { running: true, outcome: null, since: null, permissions: [] }, new Map(), 0);
  expect(brief.steps).toEqual([{ text: "Verify", status: "completed" }]);
  expect(stepsAreCurrent(brief)).toBe(true);
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [] }, s.context);
  expect(s.rows[2].data.steps).toEqual([]);
  expect(new Set(s.refs)).toEqual(new Set(["caller"]));
});

test("another request rejects an old token instead of attributing old work to the latest prompt", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "read" }, s.context);
  s.nextRequest();
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Old work", status: "completed" }] }, s.context)).rejects.toThrow("request changed");
  expect(s.rows).toEqual([]);
});

test("unsupported and policy-blocked opens replace per-agent support and attach no tool", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  expect(await s.publication.open({ request: { ...s.request, capabilities: { ...s.request.capabilities, tools: false } } })).toBeUndefined();
  expect(await s.handlers.get("steps.support")!({ agentId: "caller" })).toMatchObject({ status: "unavailable", reason: expect.stringContaining("does not accept") });
  expect(await s.publication.open({ request: { ...s.request, capabilities: { ...s.request.capabilities, disabledTools: ["morphise_steps_update"] } } })).toBeUndefined();
  await expect(s.publication.tool.execute({ action: "read" }, s.context)).rejects.toThrow("unconfirmed");
  expect(await s.handlers.get("steps.support")!({ agentId: "unopened" })).toMatchObject({ status: "unknown" });
});

test("bounded schema rejects other-agent targets, missing tokens and invalid task data", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", agentId: "other", steps: [] }, s.context)).rejects.toThrow();
  await expect(s.publication.tool.execute({ action: "update", steps: [] }, s.context)).rejects.toThrow();
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "", status: "completed" }] }, s.context)).rejects.toThrow();
  expect(s.rows).toEqual([]);
});

test("background, helpers, goal sessions and disabled settings do not receive a parallel publisher", async () => {
  const s = setup();
  expect(await s.publication.open({ request: { ...s.request, background: true } })).toBeUndefined();
  expect(await s.publication.open({ request: { ...s.request, metadata: { "morphise.goal.id": "goal" } } })).toBeUndefined();
  s.document.layouts[0]!.profile.sidebar.view.stepsCard = false;
  expect(await s.publication.open({ request: s.request })).toBeUndefined();
});

test("a rejected settings read leaves session opening usable and reports Steps unavailable", async () => {
  const s = setup();
  const publication = createStepsPublication({ read: async () => { throw new Error("settings disk unavailable"); } });
  const handlers = new Map<string, Function>();
  publication.register({ handle: (definition: { name: string }, handler: Function) => handlers.set(definition.name, handler), addHook: () => () => {} } as unknown as PluginServerContext);
  expect(await publication.open({ request: s.request })).toBeUndefined();
  expect(await handlers.get("steps.support")!({ agentId: "caller" })).toMatchObject({ status: "unavailable", reason: expect.stringContaining("settings") });
});
