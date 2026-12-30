import { expect, onTestFinished, test, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { GoalSnapshot } from "../../shared/team/goal";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asCall } from "../../server/test-scoped-paseo";

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function setup(withTeam = true) {
  const home = await mkdtemp(join(tmpdir(), "default-goal-start-"));
  const stops: (() => void)[] = [];
  onTestFinished(async () => {
    stops.reverse().forEach(stop => stop());
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(home, { recursive: true, force: true });
  });
  vi.stubEnv("PASEO_HOME", home);
  vi.resetModules();
  const { registerActivities } = await import("../../server/activities.register");
  const { default: registerTeam } = await import("../../server/team/index.server");
  const { DATA_ROOT, Swarm, newMember } = await import("../../server/team/store");
  const { swarmDir } = await import("../../server/swarm");
  const { GoalSnapshot: schema } = await import("../../shared/team/goal");
  const goalFile = (id: string) => join(Swarm.dir(id, join(DATA_ROOT, "goals")), "goal.json");
  const snapshot = (id = "lead"): GoalSnapshot | null => existsSync(goalFile(id)) ? schema.parse(JSON.parse(readFileSync(goalFile(id), "utf8"))) : null;
  const agents = new Map<string, any>([["lead", {
    id: "lead", provider: "dummy", model: "test", status: "idle", metadata: {},
    workspaceId: "test-workspace", cwd: home, currentModeId: "review", options: {},
    parentAgentId: null, background: false, title: "Test lead",
  }]]);
  const handlers = new Map<string, { input: any; output: any; run: (...args: any[]) => any }>();
  const hooks = new Map<string, Set<(...args: any[]) => any>>();
  const opened = new Map<string, any>();
  const sent: { to: string; text: string; options: any; metadata: object; goal: GoalSnapshot | null; proposal: unknown }[] = [];
  const created: { input: any; goal: GoalSnapshot | null }[] = [];
  const legacyCreated: unknown[] = [];
  let sendGate: { entered: ReturnType<typeof deferred>; release: ReturnType<typeof deferred> } | null = null;
  let sendFailure = false;
  const open = async (id: string) => {
    let request = { agentId: id, metadata: agents.get(id).metadata, purpose: "interactive", tools: [], capabilities: { tools: true, disabledTools: [] as string[], appendSystemPrompt: true } };
    for (const hook of hooks.get("agent.open.before") ?? []) request = await hook({ request }, { paseo }) ?? request;
    opened.set(id, request);
    return request;
  };
  const ref = (id: string) => ({
    id,
    refresh: async () => agents.has(id) ? { agent: agents.get(id) } : null,
    setMetadata: async (patch: object) => { Object.assign(agents.get(id).metadata, patch); },
    reload: async () => { await open(id); },
    send: async (text: string, options: any) => {
      sent.push({ to: id, text, options, metadata: { ...agents.get(id).metadata }, goal: snapshot(id), proposal: await activities.swarms.read(id) });
      if (sendFailure) throw new Error("Delivery acknowledgment lost");
      if (sendGate) {
        sendGate.entered.resolve();
        await sendGate.release.promise;
      }
    },
    archive: async () => { agents.get(id).status = "closed"; },
    timeline: { refetch: async () => ({ entries: [] }) },
  });
  const paseo = {
    agents: {
      ref,
      create: async (input: unknown) => {
        legacyCreated.push(input);
        throw new Error("A new start must not create a legacy split worker");
      },
    },
    providers: { waitForReady: async () => ({ entries: [{ provider: "dummy", status: "ready", modes: [{ id: "review", isUnattended: false }] }] }) },
    workspaces: { ref: (workspaceId: string) => ({ agents: { create: async (input: any) => {
      created.push({ input, goal: snapshot(input.agentId) });
      agents.set(input.agentId, {
        id: input.agentId, provider: "dummy", model: "test", status: "idle", metadata: { ...input.metadata },
        workspaceId, cwd: home, currentModeId: input.config.modeId, options: input.config.options ?? {},
        parentAgentId: input.parent ?? null, background: false, title: input.title ?? null,
      });
      await open(input.agentId);
      return ref(input.agentId);
    } } }) },
  };
  const host = {
    paseo,
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }), subscribe: () => () => {} }),
    handle: (definition: any, run: (...args: any[]) => any) => {
      expect(handlers.has(definition.name), `duplicate RPC ${definition.name}`).toBe(false);
      handlers.set(definition.name, { ...definition, run });
      return () => handlers.delete(definition.name);
    },
    addHook: (name: string, run: (...args: any[]) => any) => {
      const entries = hooks.get(name) ?? new Set();
      entries.add(run);
      hooks.set(name, entries);
      return () => { entries.delete(run); };
    },
  } as unknown as PluginServerContext;
  const activities = registerActivities(host);
  stops.push(activities);
  if (withTeam) stops.push(registerTeam(host, activities.swarms));
  const rpc = async (name: string, input: unknown) => {
    const handler = handlers.get(name);
    expect(handler, `${name} must be registered on the real host`).toBeDefined();
    const result = await asCall(paseo, (context) => handler!.run(handler!.input.parse(input), context));
    const parsed = handler!.output.parse(result);
    expect(result, `${name} must preserve its declared RPC output shape`).toEqual(parsed);
    return parsed;
  };
  const propose = async () => {
    await rpc("swarm.read", { leadId: "lead" });
    return activities.swarms.propose("lead", {
      summary: "Verify the package without installing dependencies",
      parts: [
        { title: "Check runtime", goal: "Verify runtime behavior", files: ["server/runtime.ts"], done: "Runtime checks pass" },
        { title: "Check UI", goal: "Verify UI behavior", files: ["client/view.ts"], done: "UI checks pass" },
      ],
    });
  };
  const seedLegacyTeam = () => {
    const swarm = Swarm.create("lead", newMember({ conversation_id: "lead", role: "coordinator", model: "dummy/test" }));
    swarm.title = "Existing legacy board";
    swarm.saveMembers();
    swarm.append({ agent: "coordinator", text: "Keep this board history", mentions: [] });
    swarm.savePlan({ goal: { title: "Existing goal" }, tasks: { legacy: "done" } });
    agents.get("lead").metadata = { "morphise.team.id": "lead", "morphise.team.name": "coordinator" };
    return swarm;
  };
  const pauseSend = () => {
    const gate = { entered: deferred(), release: deferred() };
    sendGate = gate;
    onTestFinished(() => gate.release.resolve());
    return gate;
  };
  return { agents, opened, sent, created, legacyCreated, snapshot, goalFile, rpc, propose, seedLegacyTeam, pauseSend, failSend: () => { sendFailure = true; }, proposalDir: swarmDir(), dataRoot: DATA_ROOT };
}

test("draft retry after uncertain delivery reopens its original coordinator without resending", async () => {
  const s = await setup();
  s.failSend();
  const input = { workspaceId: "test-workspace", requestId: "draft-tab", config: { provider: "dummy/test" }, metadata: {}, task: "Verify draft" };
  await expect(s.rpc("team.start-new", input)).rejects.toThrow("Delivery acknowledgment lost");
  const id = s.created[0].input.agentId;
  expect(await s.rpc("team.start-new", input)).toEqual({ agentId: id });
  expect(s.created).toHaveLength(1);
  expect(s.sent).toHaveLength(1);
  expect(s.snapshot(id)!.notice!.state).toBe("unknown");
  await expect(s.rpc("team.start-new", { ...input, task: "Different goal" })).rejects.toThrow("already started a different goal");
});

test("team.start enrolls a new idle coordinator in goals before its first send", async () => {
  const s = await setup();
  expect(await s.rpc("team.start", { agentId: "lead", task: "Verify the package | Package checks pass; do not install" })).toEqual({ started: true });
  expect(s.agents.get("lead").metadata).toEqual({ "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" });
  expect(s.opened.get("lead").tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
  expect(s.opened.get("lead").tools.map((tool: any) => typeof tool.execute)).toEqual(["function", "function", "function"]);
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0]).toMatchObject({ to: "lead", metadata: { "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" }, goal: { goal: "Verify the package", criteria: "Package checks pass; do not install", tasks: [], notice: { state: "unknown" } } });
  expect(s.sent[0].options).toEqual({ activeTurnBehavior: "queue", messageId: s.snapshot()!.notice!.messageId });
  expect(s.snapshot()!.notice!.state).toBe("sent");
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
  expect(existsSync(join(s.dataRoot, "brain", "lead"))).toBe(false);
});

test("team.start without a separator persists evidence-based criteria for the requested outcome", async () => {
  const s = await setup();
  expect(await s.rpc("team.start", { agentId: "lead", task: "Verify the package" })).toEqual({ started: true });
  expect(s.snapshot()).toMatchObject({ goal: "Verify the package", criteria: "Verify the requested outcome with relevant evidence: Verify the package" });
  expect(s.sent).toHaveLength(1);
});

test("batch status projects goal outcomes and marks unreadable goal state unknown", async () => {
  const s = await setup();
  await s.rpc("team.start", { agentId: "lead", task: "Verify package" });
  const summary = await s.rpc("team.status-batch", { agentIds: ["lead"] });
  expect(summary.byAgentId.lead).toMatchObject({ backend: "goal", outcome: "working", acceptedTasks: 0, totalTasks: 0, member: "coordinator" });
  await writeFile(s.goalFile("lead"), "damaged state");
  const broken = await s.rpc("team.status-batch", { agentIds: ["lead"] });
  expect(broken.byAgentId.lead).toMatchObject({ hasSwarm: true, outcome: "unknown", attentionCount: 1 });
  expect(broken.byAgentId.lead.error).toBeTruthy();
  expect(broken.byAgentId.lead.acceptedTasks).toBeUndefined();
});

test("team.start-new creates the draft coordinator with durable goal state and goal metadata before opening or sending", async () => {
  const s = await setup();
  const result = await s.rpc("team.start-new", { workspaceId: "test-workspace", config: { provider: "dummy/test", modeId: "review" }, metadata: {}, task: "Verify draft | Draft checks pass" });
  expect(result).toEqual({ agentId: expect.any(String) });
  expect(s.created).toHaveLength(1);
  expect(s.created[0]).toMatchObject({ input: { agentId: result.agentId, metadata: { "morphise.goal.id": result.agentId, "morphise.goal.member": "coordinator" } }, goal: { goal: "Verify draft", criteria: "Draft checks pass", notice: { state: "pending" } } });
  expect(s.opened.get(result.agentId).tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0]).toMatchObject({ to: result.agentId, metadata: { "morphise.goal.id": result.agentId, "morphise.goal.member": "coordinator" }, goal: { goal: "Verify draft", criteria: "Draft checks pass", notice: { state: "unknown" } } });
  expect(s.sent[0].options.messageId).toBe(s.snapshot(result.agentId)!.notice!.messageId);
  expect(s.snapshot(result.agentId)!.notice!.state).toBe("sent");
  expect(s.legacyCreated).toEqual([]);
});

test("team.start continues an active legacy coordinator without migrating or rewriting its board history", async () => {
  const s = await setup();
  const legacy = s.seedLegacyTeam();
  const before = readFileSync(join(legacy.dir, "board.jsonl"), "utf8");
  expect(await s.rpc("team.start", { agentId: "lead", task: "Continue the existing work" })).toEqual({ started: true });
  expect(s.agents.get("lead").metadata).toEqual({ "morphise.team.id": "lead", "morphise.team.name": "coordinator" });
  expect(s.sent).toEqual([{ to: "lead", text: "Continue the existing work", options: { activeTurnBehavior: "queue" }, metadata: { "morphise.team.id": "lead", "morphise.team.name": "coordinator" }, goal: null, proposal: null }]);
  expect(s.snapshot()).toBeNull();
  expect(readFileSync(join(legacy.dir, "board.jsonl"), "utf8")).toBe(before);
  expect(legacy.loadPlan()).toEqual({ goal: { title: "Existing goal" }, tasks: { legacy: "done" } });
  const history = await s.rpc("team.messages-page", { agentId: "lead", before: 2, limit: 10 });
  expect(history).toMatchObject({ totalMessages: 1, messages: [{ seq: 1, agent: "coordinator", text: "Keep this board history" }] });
  expect((await s.rpc("team.raw", { agentId: "lead" })).board).toBe(before);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test.each(["swarm.start-board", "swarm.start"])("%s consumes the approved split through goals without creating legacy workers", async endpoint => {
  const s = await setup();
  const approved = await s.propose();
  const result = await s.rpc(endpoint, endpoint === "swarm.start-board" ? approved : { leadId: "lead", ownWorktrees: true });
  expect(result).toEqual(endpoint === "swarm.start-board" ? { started: true } : { ...approved, status: "discarded" });
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual({ ...approved, status: "discarded" });
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0].proposal).toEqual({ ...approved, status: "discarded" });
  expect(s.sent[0].text).toContain(JSON.stringify({ summary: approved.summary, parts: approved.parts }));
  expect(s.snapshot()).toMatchObject({ criteria: "1. Check runtime: Runtime checks pass. Scope: server/runtime.ts\n2. Check UI: UI checks pass. Scope: client/view.ts", tasks: [], notice: { state: "sent" } });
  expect(s.agents.get("lead").metadata).toEqual({ "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" });
  expect(s.opened.get("lead").tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("swarm.start-board rejects a changed proposal without consuming the saved proposal", async () => {
  const s = await setup();
  const approved = await s.propose();
  await expect(s.rpc("swarm.start-board", { ...approved, parts: [approved.parts[0], { ...approved.parts[1], done: "A different acceptance condition" }] })).rejects.toThrow(/proposal changed or was already used/i);
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual(approved);
  expect(s.sent).toEqual([]);
  expect(s.snapshot()).toBeNull();
  expect(s.agents.get("lead").metadata).toEqual({});
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("a consumed proposal cannot be replayed through either registered start endpoint", async () => {
  const s = await setup();
  const approved = await s.propose();
  await s.rpc("swarm.start-board", approved);
  const before = readFileSync(s.goalFile("lead"), "utf8");
  await expect(s.rpc("swarm.start-board", approved)).rejects.toThrow(/proposal changed or was already used/i);
  await expect(s.rpc("swarm.start", { leadId: "lead", ownWorktrees: false })).rejects.toThrow(/no pending approved proposal/i);
  expect(readFileSync(s.goalFile("lead"), "utf8")).toBe(before);
  expect(s.sent).toHaveLength(1);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("an exact proposal is not consumed when the lead model changed since approval", async () => {
  const s = await setup();
  const approved = await s.propose();
  s.agents.get("lead").model = "changed-model";
  await expect(s.rpc("swarm.start", { leadId: "lead", ownWorktrees: false })).rejects.toThrow(/model or permissions changed/i);
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual(approved);
  expect(s.snapshot()).toBeNull();
  expect(s.sent).toEqual([]);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("team.start cannot bypass an unconsumed proposal or replay an existing goal", async () => {
  const s = await setup();
  const approved = await s.propose();
  await expect(s.rpc("team.start", { agentId: "lead", task: "Bypass approval" })).rejects.toThrow(/pending proposal/i);
  expect(s.sent).toEqual([]);
  expect(s.snapshot()).toBeNull();
  await s.rpc("swarm.start-board", approved);
  const before = readFileSync(s.goalFile("lead"), "utf8");
  await expect(s.rpc("team.start", { agentId: "lead", task: "Replay coordinator launch" })).rejects.toThrow(/goal already exists/i);
  expect(readFileSync(s.goalFile("lead"), "utf8")).toBe(before);
  expect(s.sent).toHaveLength(1);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("concurrent board and Activities starts consume the same proposal only once", async () => {
  const s = await setup();
  const approved = await s.propose();
  const results = await Promise.allSettled([
    s.rpc("swarm.start-board", approved),
    s.rpc("swarm.start", { leadId: "lead", ownWorktrees: true }),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
  expect(s.sent).toHaveLength(1);
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual({ ...approved, status: "discarded" });
  expect(s.snapshot()!.notice!.state).toBe("sent");
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("concurrent default and explicit goal starts cannot send the coordinator twice", async () => {
  const s = await setup();
  const gate = s.pauseSend();
  const first = s.rpc("team.start", { agentId: "lead", task: "Verify package | Package checks pass" });
  await gate.entered.promise;
  const second = s.rpc("team.goal-start", { agentId: "lead", goal: "A competing goal", criteria: "Competing checks pass" });
  const results = Promise.allSettled([first, second]);
  gate.release.resolve();
  expect((await results).map(result => result.status)).toEqual(["fulfilled", "rejected"]);
  expect(s.snapshot()).toMatchObject({ goal: "Verify package", criteria: "Package checks pass" });
  expect(s.sent).toHaveLength(1);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});

test("Activities start fails closed when the goal starter was not registered", async () => {
  const s = await setup(false);
  const approved = await s.propose();
  await expect(s.rpc("swarm.start", { leadId: "lead", ownWorktrees: true })).rejects.toThrow(/goal-driven swarm admission is unavailable/i);
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual(approved);
  expect(s.sent).toEqual([]);
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
  expect(s.agents.get("lead").metadata).toEqual({});
});

test("existing legacy split results can still finish once and remain readable as history", async () => {
  const s = await setup();
  const approved = await s.propose();
  const legacy = { ...approved, status: "running", startedAt: "2026-01-01T00:00:00.000Z", members: [
    { agentId: "legacy-runtime", title: "Check runtime", result: "Runtime checks passed", latest: null, gone: false },
    { agentId: "legacy-ui", title: "Check UI", result: null, latest: null, gone: false },
  ] };
  await mkdir(s.proposalDir, { recursive: true });
  await writeFile(join(s.proposalDir, "lead.json"), JSON.stringify(legacy));
  const result = await s.rpc("swarm.finish", { leadId: "lead" });
  expect(result).toEqual({ ...legacy, resultsSentAt: expect.any(String) });
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0].text).toContain("Runtime checks passed");
  expect(s.sent[0].text).toContain("Not reported (stopped before finishing): Check UI.");
  expect(s.sent[0].options).toEqual({ activeTurnBehavior: "queue" });
  expect(await s.rpc("swarm.read", { leadId: "lead" })).toEqual(result);
  expect(await s.rpc("swarm.finish", { leadId: "lead" })).toEqual(result);
  expect(s.sent).toHaveLength(1);
  expect(s.snapshot()).toBeNull();
  expect(s.agents.get("lead").metadata).toEqual({});
  expect(s.created).toEqual([]);
  expect(s.legacyCreated).toEqual([]);
});
