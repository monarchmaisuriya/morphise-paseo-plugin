import { expect, test } from "vitest";
import type { AgentToolContext, PluginSessionOpenRequest, PluginServerContext } from "@getpaseo/plugin/server";
import { documentSchema } from "../shared/document";
import { createStepsPublication } from "./step-publication";
import { pagedTimeline } from "../shared/test-paged-timeline";
import { buildBrief, stepsAreCurrent } from "../shared/chat-brief";

function setup(provider = "dummy") {
  const document = documentSchema.parse({});
  const publication = createStepsPublication({ read: async () => ({ status: "ready", values: document, revision: "1" }) });
  const handlers = new Map<string, Function>();
  publication.register({ handle: (definition: { name: string }, handler: Function) => handlers.set(definition.name, handler), addHook: () => () => {} } as unknown as PluginServerContext);
  const request = { agentId: "caller", workspaceId: "w", provider, purpose: "interactive", background: false, metadata: {}, env: {}, tools: [], appendSystemPrompt: ["Existing instruction"], capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true } } as unknown as PluginSessionOpenRequest;
  let requestId = "first-request", turnId = "turn-1";
  const rows: any[] = [], past: any[] = [];
  const refs: string[] = [];
  const controller = new AbortController();
  const context = {
    agent: { id: "caller", provider, metadata: {}, background: false }, signal: controller.signal,
    paseo: { agents: { ref: (id: string) => {
      refs.push(id);
      return {
        refresh: async () => ({ agent: { id, provider, activeTurn: { turnId } } }),
        timeline: {
          refetch: async (options: { limit: number }) => ({ entries: [...(options.limit > 1 ? past : []), { turnId, timestamp: "2026-12-27T10:00:00Z", item: { type: "user_message", text: "Verify the change", messageId: requestId } }, ...rows.map(item => ({ turnId, timestamp: "2026-12-27T10:01:00Z", item }))] }),
          append: async (item: unknown) => { rows.push({ ...(item as object), pluginId: "morphise" }); return { seq: rows.length, epoch: "e" }; },
        },
      };
    } } },
  } as unknown as AgentToolContext;
  return { publication, request, context, rows, refs, handlers, controller, document, nextRequest: () => { past.push(...rows.splice(0).map(item => ({ turnId, timestamp: "2026-12-27T10:01:00Z", item }))); requestId = "next-request"; turnId = "turn-2"; } };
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

test("a follow-up recovers the prior list and explicitly reconciles it under the new request", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "in_progress" }] }, s.context);
  s.nextRequest();
  const read = await s.publication.tool.execute({ action: "read" }, s.context);
  expect(read.structuredContent).toMatchObject({ request_id: "next-request", steps: [{ text: "Design", status: "in_progress" }], steps_source: { requestId: "first-request" }, needs_reconciliation: true });
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "completed" }] }, s.context)).rejects.toThrow("request changed");
  await s.publication.tool.execute({ action: "update", request_id: "next-request", steps: [{ text: "Design", status: "completed" }] }, s.context);
  expect(s.rows[0].data.source.requestId).toBe("next-request");
  expect(s.rows[0].data.steps[0].status).toBe("completed");
  await s.publication.tool.execute({ action: "update", request_id: "next-request", steps: [{ text: "Build", status: "pending" }] }, s.context);
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "completed" }] }, s.context)).rejects.toThrow("request changed");
});

test("read pages past a long active turn to recover the latest list", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "in_progress" }] }, s.context);
  const saved = s.rows[0];
  const calls: string[] = [];
  const handle = s.context.paseo.agents.ref("caller");
  const context = { ...s.context, paseo: { agents: { ref: () => ({ ...handle, timeline: { ...handle.timeline, refetch: async ({ direction }: { direction: string }) => {
    calls.push(direction);
    return direction === "tail" ? { entries: [{ turnId: "turn-1", item: { type: "user_message", messageId: "followup", text: "Continue" } }, ...Array.from({ length: 250 }, () => ({ item: { type: "assistant_message", text: "working" } }))], hasOlder: true, startCursor: { epoch: "e", seq: 100 } } : { entries: [{ item: saved }], hasOlder: false };
  } } }) } } } as unknown as AgentToolContext;
  const result = await s.publication.tool.execute({ action: "read" }, context);
  expect(result.structuredContent).toMatchObject({ request_id: "followup", steps: [{ text: "Design", status: "in_progress" }], needs_reconciliation: true });
  expect(calls).toEqual(["tail", "before"]);
});

test("late reconciliation cannot replace tasks, clear them or reopen completed work", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "completed" }] }, s.context);
  s.nextRequest();
  for (const steps of [[], [{ text: "Another task", status: "completed" }], [{ text: "Design", status: "in_progress" }]]) {
    await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps }, s.context)).rejects.toThrow("request changed");
  }
  expect(s.rows).toEqual([]);
});

test("a queued late completion cannot overtake a current-request replacement", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "in_progress" }] }, s.context);
  s.nextRequest();
  const current = s.publication.tool.execute({ action: "update", request_id: "next-request", steps: [{ text: "Build", status: "pending" }] }, s.context);
  const late = s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "completed" }] }, s.context);
  await current;
  await expect(late).rejects.toThrow("request changed");
  expect(s.rows).toHaveLength(1);
  expect(s.rows[0].data.steps).toEqual([{ text: "Build", status: "pending" }]);
});

test("a newer native list blocks reconciliation of an older published list", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  await s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "in_progress" }] }, s.context);
  s.nextRequest();
  s.rows.push({ type: "todo", items: [{ text: "Native task", status: "pending" }] });
  const read = await s.publication.tool.execute({ action: "read" }, s.context);
  expect(read.structuredContent).toMatchObject({ steps: [{ text: "Native task", status: "pending" }], steps_source: null });
  await expect(s.publication.tool.execute({ action: "update", request_id: "first-request", steps: [{ text: "Design", status: "completed" }] }, s.context)).rejects.toThrow("request changed");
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

test("a request further back than one history page is still the current one", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  const turn = [{ turnId: "turn-1", item: { type: "user_message", messageId: "long", text: "Do a lot" } }, ...Array.from({ length: 450 }, (_, index) => ({ turnId: "turn-1", item: { type: "tool_call", callId: `c${index}` } }))];
  const handle = s.context.paseo.agents.ref("caller");
  const context = { ...s.context, paseo: { agents: { ref: () => ({ ...handle, timeline: { ...handle.timeline, ...pagedTimeline(turn) } }) } } } as unknown as AgentToolContext;
  expect((await s.publication.tool.execute({ action: "read" }, context)).structuredContent).toMatchObject({ request_id: "long" });
});

test("a turn the agent began itself fails after one page, not after the whole chat", async () => {
  const s = setup();
  await s.publication.open({ request: s.request });
  const rows = [...Array.from({ length: 5000 }, () => ({ turnId: "older", item: { type: "assistant_message", text: "x" } })), { turnId: "turn-1", item: { type: "tool_call", callId: "c" } }];
  const timeline = pagedTimeline(rows);
  const handle = s.context.paseo.agents.ref("caller");
  const context = { ...s.context, paseo: { agents: { ref: () => ({ ...handle, timeline: { ...handle.timeline, refetch: timeline.refetch } }) } } } as unknown as AgentToolContext;
  await expect(s.publication.tool.execute({ action: "read" }, context)).rejects.toThrow("Current request is not available");
  expect(timeline.reads.length).toBeLessThanOrEqual(2);
});
