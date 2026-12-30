import { expect, onTestFinished, test, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asCall } from "../../server/test-scoped-paseo";

async function setup() {
  const home = await mkdtemp(join(tmpdir(), "goal-hooks-"));
  let dispose = () => {};
  onTestFinished(async () => {
    dispose();
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(home, { recursive: true, force: true });
  });
  vi.stubEnv("PASEO_HOME", home);
  vi.resetModules();
  const { default: register } = await import("../../server/team/index.server");
  const { createSwarms } = await import("../../server/swarm");
  const { DATA_ROOT, Swarm } = await import("../../server/team/store");
  const { GoalSnapshot } = await import("../../shared/team/goal");
  const file = join(Swarm.dir("lead", join(DATA_ROOT, "goals")), "goal.json");
  const snapshot = () => GoalSnapshot.parse(JSON.parse(readFileSync(file, "utf8")));
  const agents = new Map<string, any>([["lead", {
    id: "lead", provider: "dummy", model: "test", status: "idle", metadata: {},
    workspaceId: "dummy-workspace", cwd: home, currentModeId: "review", options: {},
  }]]);
  const sent: { to: string; text: string; options: any; durableNotice: unknown }[] = [];
  const opened = new Map<string, any>();
  const handlers = new Map<string, { input: any; output: any; run: (...args: any[]) => any }>();
  const hooks = new Map<string, (...args: any[]) => any>();
  const open = async (agentId: string, capabilities = { tools: true, disabledTools: [] as string[], appendSystemPrompt: true }) => {
    const request = { agentId, metadata: agents.get(agentId).metadata, purpose: "interactive", tools: [], capabilities };
    const result = await hooks.get("agent.open.before")!({ request }, { paseo });
    opened.set(agentId, result);
    return result;
  };
  const ref = (id: string) => ({
    id,
    refresh: async () => agents.has(id) ? { agent: agents.get(id) } : null,
    setMetadata: async (patch: object) => { Object.assign(agents.get(id).metadata, patch); },
    reload: async () => { await open(id); },
    send: async (text: string, options: any) => {
      sent.push({ to: id, text, options, durableNotice: snapshot().notice });
    },
    archive: async () => { agents.get(id).status = "closed"; },
  });
  const paseo = {
    agents: { ref },
    providers: { waitForReady: async () => ({ entries: [{ provider: "dummy", status: "ready", modes: [{ id: "review", isUnattended: false }] }] }) },
    workspaces: { ref: (workspaceId: string) => ({ agents: { create: async (input: any) => {
      agents.set(input.agentId, {
        id: input.agentId, provider: "dummy", model: "test", status: "idle", metadata: input.metadata,
        workspaceId, cwd: home, currentModeId: input.config.modeId, options: input.config.options ?? {}, parent: input.parent,
      });
      await open(input.agentId);
      return ref(input.agentId);
    } } }) },
  };
  const host = {
    paseo,
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }),
    handle: (definition: any, run: (...args: any[]) => any) => {
      expect(handlers.has(definition.name), `duplicate RPC ${definition.name}`).toBe(false);
      handlers.set(definition.name, { ...definition, run });
      return () => handlers.delete(definition.name);
    },
    addHook: (name: string, run: (...args: any[]) => any) => {
      expect(hooks.has(name), `duplicate hook ${name}`).toBe(false);
      hooks.set(name, run);
      return () => { hooks.delete(name); };
    },
  } as unknown as PluginServerContext;
  const proposals = createSwarms({ dir: () => home, now: Date.now, log: () => {}, changed: () => {} });
  const restart = () => {
    dispose();
    handlers.clear();
    hooks.clear();
    opened.clear();
    dispose = register(host, proposals);
  };
  restart();
  const rpc = async (name: string, input: unknown) => {
    const handler = handlers.get(name)!;
    return handler.output.parse(await asCall(paseo, (context) => handler.run(handler.input.parse(input), context)));
  };
  const execute = async (name: string, input: unknown, agentId = "lead") => {
    const definition = opened.get(agentId).tools.find((tool: any) => tool.name === name);
    expect(definition, `${name} must come from the registered opening hook`).toBeDefined();
    return definition.execute(definition.input.parse(input), { agent: agents.get(agentId), paseo });
  };
  const start = () => rpc("team.goal-start", { agentId: "lead", goal: "Verify the package", criteria: "Package checks pass; no installation requested" });
  const turn = (kind: "canceled" | "completed", agentId = "lead") => hooks.get("agent.turn.after")!({ agent: agents.get(agentId), outcome: { kind, reason: "user" } }, { paseo });
  return { home, file, snapshot, agents, sent, opened, open, rpc, execute, start, turn, restart };
}

test("goal-start injects only the exact coordinator goal definitions through the real opening hook", async () => {
  const s = await setup();
  expect(await s.start()).toEqual({ started: true });
  const request = s.opened.get("lead");
  expect(request.tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
  expect(request.tools.map((tool: any) => typeof tool.execute)).toEqual(["function", "function", "function"]);
  expect(request.tools[0].input.safeParse({ action: "complete", evidence: "Checked package" }).success).toBe(true);
  expect(request.tools[0].input.safeParse({ action: "post", text: "legacy board message" }).success).toBe(false);
  expect(request.appendSystemPrompt).toHaveLength(1);
  expect(request.appendSystemPrompt[0]).toContain("You are coordinator in a goal-driven run.");
  expect(request.appendSystemPrompt[0]).not.toContain("paseo_swarm");
  expect(s.agents.get("lead").metadata).toEqual({ "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" });
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0].options.messageId).toBe(s.snapshot().notice!.messageId);
});

test("Resume after Stop and a stopped reopen restores executable coordinator tools", async () => {
  const s = await setup();
  await s.start();
  await s.rpc("team.goal-stop", { agentId: "lead" });
  s.restart();
  expect(await s.open("lead")).toBeUndefined();
  s.sent.length = 0;
  await s.rpc("team.goal-resume", { agentId: "lead" });
  expect(s.opened.get("lead").tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
  expect(s.sent).toHaveLength(1);
  expect(s.snapshot().stopped).toBe(false);
});

test("failed initial metadata enrollment stays visible and can recover through Resume", async () => {
  const s = await setup();
  const original = s.agents.get("lead").metadata;
  s.agents.get("lead").metadata = Object.freeze({});
  await expect(s.start()).rejects.toThrow();
  s.agents.get("lead").metadata = original;
  const summary = await s.rpc("team.goal-summary", { agentId: "lead" });
  expect(summary.status).toBe("error");
  expect(summary.goal?.goal).toBe("Verify the package");
  await s.rpc("team.goal-resume", { agentId: "lead" });
  expect(s.opened.get("lead").tools[0].name).toBe("paseo_goal_manage");
  expect((await s.rpc("team.goal-summary", { agentId: "lead" })).status).toBe("ready");
});

test("an assigned worker opens with executable goal work/status definitions and no legacy brief", async () => {
  const s = await setup();
  await s.start();
  const assigned = JSON.parse((await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "verify", title: "Verify package", actor: "reader", criteria: "Package checks pass", resources: ["src/package.ts"], dependencies: [],
  } })).text);
  const worker = [...s.agents.keys()].find(id => id !== "lead")!;
  const request = s.opened.get(worker);
  expect(request.tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_work", "paseo_goal_status"]);
  expect(request.tools.map((tool: any) => typeof tool.execute)).toEqual(["function", "function"]);
  expect(request.appendSystemPrompt[0]).toContain("You are reader in a goal-driven run.");
  expect(request.appendSystemPrompt[0]).not.toContain("paseo_swarm");
  expect(s.agents.get(worker).metadata).toEqual({ "morphise.goal.id": "lead", "morphise.goal.member": "reader" });
  expect(s.sent).toHaveLength(2);
  expect(s.sent[1]).toMatchObject({ to: worker, options: { sourceAgentId: "lead", messageId: assigned.attempt.messageId } });
  expect(s.sent[1].text).toContain(assigned.attempt.id);
  expect(s.sent[1].text).not.toContain("Your brief from");
  expect(JSON.parse((await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: assigned.attempt.id }, worker)).text)).toMatchObject({ execute: true });
  expect(JSON.parse((await s.execute("paseo_goal_status", {}, worker)).text)).toMatchObject({ goal: "Verify the package", tasks: [{ id: "verify", state: "running" }] });
});

test.each(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"])("the opening hook denies the whole coordinator tool set when %s is disabled", async disabled => {
  const s = await setup();
  await s.start();
  expect(await s.open("lead", { tools: true, disabledTools: [disabled], appendSystemPrompt: true })).toBeUndefined();
});

test("the opening hook denies goal tools when the host disables tools entirely", async () => {
  const s = await setup();
  await s.start();
  expect(await s.open("lead", { tools: false, disabledTools: [], appendSystemPrompt: true })).toBeUndefined();
});

test.each(["paseo_goal_work", "paseo_goal_status"])("the opening hook denies the whole worker tool set when %s is disabled", async disabled => {
  const s = await setup();
  await s.start();
  await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "verify", title: "Verify package", actor: "reader", criteria: "Package checks pass", resources: ["src/package.ts"], dependencies: [],
  } });
  const worker = [...s.agents.keys()].find(id => id !== "lead")!;
  expect(await s.open(worker, { tools: true, disabledTools: [disabled], appendSystemPrompt: true })).toBeUndefined();
});

test("disabling coordinator management does not deny a worker's permitted goal tools", async () => {
  const s = await setup();
  await s.start();
  await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "verify", title: "Verify package", actor: "reader", criteria: "Package checks pass", resources: ["src/package.ts"], dependencies: [],
  } });
  const worker = [...s.agents.keys()].find(id => id !== "lead")!;
  const request = await s.open(worker, { tools: true, disabledTools: ["paseo_goal_manage"], appendSystemPrompt: true });
  expect(request.tools.map((tool: any) => tool.name)).toEqual(["paseo_goal_work", "paseo_goal_status"]);
});

test("the real goal-summary RPC reports ready with the persisted goal and immutable criteria", async () => {
  const s = await setup();
  await s.start();
  expect(await s.rpc("team.goal-summary", { agentId: "lead" })).toEqual({ status: "ready", error: "", goal: s.snapshot() });
  expect(s.snapshot()).toMatchObject({ goal: "Verify the package", criteria: "Package checks pass; no installation requested", tasks: [], accepted: false });
});

test("damaged goal state is an error rather than absent and the injected claim handler cannot mutate it", async () => {
  const s = await setup();
  await s.start();
  const assigned = JSON.parse((await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "inline", title: "Check package", actor: "coordinator", criteria: "Checks pass", resources: ["src/package.ts"], dependencies: [],
  } })).text);
  await writeFile(s.file, "{damaged goal state", "utf8");
  const summary = await s.rpc("team.goal-summary", { agentId: "lead" });
  expect(summary).toMatchObject({ status: "error", goal: null });
  expect(summary.error).not.toBe("");
  await expect(s.execute("paseo_goal_work", { action: "claim", taskId: "inline", attemptId: assigned.attempt.id })).rejects.toThrow();
  expect(await readFile(s.file, "utf8")).toBe("{damaged goal state");
  expect(s.sent).toHaveLength(1);
});

test("missing host agent lookup is an error even when goal state exists on disk", async () => {
  const s = await setup();
  await s.start();
  s.agents.delete("lead");
  expect(await s.rpc("team.goal-summary", { agentId: "lead" })).toEqual({ status: "error", error: "Agent lookup unavailable. Goal status is unknown.", goal: null });
  expect(s.snapshot().goal).toBe("Verify the package");
});

test("an ordinary session with no goal metadata has an absent goal rather than a lookup error", async () => {
  const s = await setup();
  expect(await s.rpc("team.goal-summary", { agentId: "lead" })).toEqual({ status: "absent", error: "", goal: null });
  expect(s.sent).toEqual([]);
});

test("resume after a canceled coordinator durably sends one recovery notice without replaying its claimed assignment", async () => {
  const s = await setup();
  await s.start();
  const assigned = JSON.parse((await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "inline", title: "Check package", actor: "coordinator", criteria: "Checks pass", resources: ["src/package.ts"], dependencies: [],
  } })).text);
  await s.execute("paseo_goal_work", { action: "claim", taskId: "inline", attemptId: assigned.attempt.id });
  await s.turn("canceled");
  expect(s.snapshot()).toMatchObject({ paused: ["coordinator"], tasks: [{ id: "inline", state: "paused", attempt: { claimed: true } }] });
  expect(s.sent).toHaveLength(1);
  s.restart();
  expect(await s.rpc("team.goal-summary", { agentId: "lead" })).toMatchObject({ status: "ready", goal: { paused: ["coordinator"] } });
  expect(s.sent).toHaveLength(1);
  expect(await s.rpc("team.goal-resume", { agentId: "lead" })).toEqual({ resumed: true });
  const resumed = s.snapshot();
  expect(s.sent).toHaveLength(2);
  expect(s.sent[1]).toMatchObject({ to: "lead", options: { activeTurnBehavior: "queue", messageId: resumed.notice!.messageId }, durableNotice: { messageId: resumed.notice!.messageId, state: "unknown" } });
  expect(s.sent[1].options.messageId).not.toBe(s.sent[0].options.messageId);
  expect(s.sent[1].options.messageId).not.toBe(assigned.attempt.messageId);
  expect(s.sent[1].text).toContain("not a new assignment");
  expect(s.sent[1].text).not.toContain("Your assignment (data)");
  expect(resumed).toMatchObject({ paused: [], notice: { state: "sent" }, tasks: [{ id: "inline", state: "unknown", attempt: { id: assigned.attempt.id, number: 1, claimed: true }, history: [] }] });
  await s.open("lead");
  expect(JSON.parse((await s.execute("paseo_goal_work", { action: "claim", taskId: "inline", attemptId: assigned.attempt.id })).text)).toMatchObject({ execute: false });
  s.restart();
  expect(await s.rpc("team.goal-summary", { agentId: "lead" })).toMatchObject({ status: "ready", goal: { notice: { messageId: resumed.notice!.messageId, state: "sent" } } });
  await s.open("lead");
  expect(s.sent).toHaveLength(2);
});

test("resume does not authorize an unclaimed assignment left by a canceled coordinator", async () => {
  const s = await setup();
  await s.start();
  const assigned = JSON.parse((await s.execute("paseo_goal_manage", { action: "assign", assignment: {
    id: "inline", title: "Check package", actor: "coordinator", criteria: "Checks pass", resources: ["src/package.ts"], dependencies: [],
  } })).text);
  await s.turn("canceled");
  await s.rpc("team.goal-resume", { agentId: "lead" });
  await expect(s.execute("paseo_goal_work", { action: "claim", taskId: "inline", attemptId: assigned.attempt.id })).rejects.toThrow(/cannot start in this state/i);
  expect(s.snapshot().tasks[0]).toMatchObject({ state: "unknown", attempt: { id: assigned.attempt.id, number: 1, claimed: false }, history: [] });
  expect(s.sent).toHaveLength(2);
});

test.each(["coordinator", "reader"])("goal metadata alone prevents a %s session from starting a legacy team", async member => {
  const s = await setup();
  s.agents.get("lead").metadata = { "morphise.goal.id": "existing-goal", "morphise.goal.member": member };
  await expect(s.rpc("team.start", { agentId: "lead", task: "Do not take over goal work" })).rejects.toThrow(/another swarm runtime/i);
  expect(s.agents.get("lead").metadata).toEqual({ "morphise.goal.id": "existing-goal", "morphise.goal.member": member });
  expect(s.sent).toEqual([]);
});
