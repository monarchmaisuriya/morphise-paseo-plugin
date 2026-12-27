import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished, test } from "vitest";
import { SwarmRuntime } from "../../server/team/runtime";
import { goalTools } from "../../server/team/goal-tools";
import { GoalSnapshot, type GoalTask } from "../../shared/team/goal";

function setup(coordinator: Record<string, unknown> = {}, goalDriven = true) {
  const root = mkdtempSync(path.join(tmpdir(), "goal-runtime-"));
  const runtimes: SwarmRuntime[] = [];
  onTestFinished(() => {
    for (const runtime of runtimes) runtime.dispose();
    rmSync(root, { recursive: true, force: true });
  });
  const agents = new Map<string, any>();
  const sent: { to: string; text: string; options: any }[] = [];
  const notices: unknown[] = [];
  const capabilities = { tools: true, disabledTools: [] as string[], appendSystemPrompt: true, mcpServers: true };
  const hooks = {
    create: undefined as undefined | ((input: any) => void),
    send: undefined as undefined | ((input: { to: string; text: string; options: any }) => void),
  };
  const makeRuntime = (goal = true) => {
    const runtime = new SwarmRuntime(root, { send: async (input) => { notices.push(input); return { status: "sent", notificationId: "dummy-notice" }; } }, async () => false, name => `id-${name}`, goal);
    runtimes.push(runtime);
    return runtime;
  };
  let runtime = makeRuntime(goalDriven);
  const open = (id: string) => {
    if (runtime.identify(id, agents.get(id).metadata)) runtime.noteOpen(id, capabilities);
  };
  const ref = (id: string) => ({
    id,
    refresh: async () => agents.has(id) ? { agent: { ...agents.get(id) } } : null,
    setMetadata: async (patch: any) => {
      const metadata = { ...agents.get(id).metadata, ...patch };
      for (const key of Object.keys(metadata)) if (metadata[key] === null) delete metadata[key];
      agents.get(id).metadata = metadata;
    },
    reload: async () => { open(id); },
    send: async (text: string, options: any) => {
      const message = { to: id, text, options };
      sent.push(message);
      hooks.send?.(message);
    },
    archive: async () => { agents.get(id).archived = true; },
  });
  const paseo = {
    agents: { ref },
    workspaces: {
      ref: (workspaceId: string) => ({ agents: { create: async (input: any) => {
        hooks.create?.(input);
        const { agentId, config, metadata, parent } = input;
        const [provider, ...model] = config.provider.split("/");
        agents.set(agentId, { id: agentId, provider, model: model.join("/"), currentModeId: config.modeId ?? null, thinkingOptionId: config.thinkingOptionId, options: config.options ?? {}, metadata, parent, workspaceId, cwd: "/dummy-workspace", status: "idle" });
        open(agentId);
        return ref(agentId);
      } } }),
    },
    providers: {
      waitForReady: async () => ({ entries: [{ provider: "claude", status: "ready", defaultModeId: "auto", modes: [{ id: "auto", isUnattended: false }, { id: "bypass", isUnattended: true }] }] }),
      listControls: async () => ({ controls: [] }),
    },
  };
  agents.set("lead", { id: "lead", provider: "claude", model: "opus", currentModeId: "auto", thinkingOptionId: "high", options: {}, metadata: {}, workspaceId: "ws", cwd: "/dummy-workspace", status: "idle", ...coordinator });
  runtime.attach(paseo as any);
  const file = (name: string) => path.join(root, "brain/lead/.system_generated/swarm", name);
  const snapshot = () => GoalSnapshot.parse(JSON.parse(readFileSync(file("goal.json"), "utf8")));
  const tool = (name: string, worker = false) => {
    const found = goalTools(runtime, worker).find(tool => tool.name === name);
    assert.ok(found, `Missing goal tool ${name}`);
    return found;
  };
  const execute = async (name: string, input: any, actor = "lead") => {
    const result = await tool(name, actor !== "lead").execute(input, { agent: agents.get(actor), paseo } as any);
    return result as { text: string };
  };
  const recreate = (goal = goalDriven) => {
    runtime.dispose();
    runtime = makeRuntime(goal);
    runtime.attach(paseo as any);
    return runtime;
  };
  return { root, runtime, agents, sent, notices, capabilities, hooks, paseo, file, snapshot, tool, execute, recreate, makeRuntime };
}

const assignment = { id: "verify", title: "Verify package", actor: "author", criteria: "Package checks pass", resources: ["src/package.ts"], dependencies: [] };

async function started() {
  const s = setup();
  await s.runtime.start("lead", "Verify the package", undefined, "Package checks pass; no installation requested");
  s.sent.length = 0;
  return s;
}

async function assigned() {
  const s = await started();
  const result = await s.execute("paseo_goal_manage", { action: "assign", assignment });
  return { ...s, task: JSON.parse(result.text) as GoalTask };
}

test("starts a goal on an idle session with immutable criteria and goal metadata", async () => {
  const s = setup({ metadata: { "dummy.keep": "preserved" } });
  await s.runtime.start("lead", "Verify the package", undefined, "Package checks pass; no installation requested");
  assert.deepEqual(s.agents.get("lead").metadata, { "dummy.keep": "preserved", "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" });
  assert.equal(s.runtime.identify("lead", s.agents.get("lead").metadata)?.name, "coordinator");
  assert.deepEqual({ goal: s.snapshot().goal, criteria: s.snapshot().criteria, tasks: s.snapshot().tasks, accepted: s.snapshot().accepted }, { goal: "Verify the package", criteria: "Package checks pass; no installation requested", tasks: [], accepted: false });
  assert.equal(s.sent.length, 1, "starting an idle goal must send exactly one initial instruction");
  assert.equal(s.sent[0].to, "lead");
  assert.match(s.runtime.protocolFor("coordinator", "lead"), /paseo_goal_manage/);
  assert.deepEqual(goalTools(s.runtime, false).map(tool => tool.name), ["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"]);
});

test.each([undefined, "", "   "])("rejects missing acceptance criteria %j without changing the idle session", async criteria => {
  const s = setup();
  await assert.rejects(s.runtime.start("lead", "Verify package", undefined, criteria), /acceptance criteria/i);
  assert.deepEqual(s.agents.get("lead").metadata, {});
  assert.deepEqual(s.sent, []);
  assert.deepEqual(readdirSync(s.root), []);
});

test("rejects a busy session before starting a goal", async () => {
  const s = setup({ status: "running" });
  await assert.rejects(s.runtime.start("lead", "Verify package", undefined, "Checks pass"), /busy/);
  assert.deepEqual(s.agents.get("lead").metadata, {});
  assert.deepEqual(s.sent, []);
  assert.deepEqual(readdirSync(s.root), []);
});

test.each(["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"])("requires coordinator capability %s before sending instructions", async name => {
  const s = setup();
  s.capabilities.disabledTools.push(name);
  await assert.rejects(s.runtime.start("lead", "Verify package", undefined, "Checks pass"), /cannot use Paseo tools/);
  assert.deepEqual(s.sent, []);
});

test("does not replay the initial message when start is repeated", async () => {
  const s = await started();
  await assert.rejects(s.runtime.start("lead", "Repeat package verification", undefined, "Different criteria"), /already exists/);
  assert.equal(s.snapshot().criteria, "Package checks pass; no installation requested");
  assert.deepEqual(s.sent, []);
});

test("persists the assignment and worker identity before host create and dispatch", async () => {
  const s = await started();
  const observations: { boundary: string; state: string; delivery: string; claimed: boolean; member: string }[] = [];
  const observe = (boundary: string) => {
    const task = s.snapshot().tasks[0];
    const roster = JSON.parse(readFileSync(s.file("members.json"), "utf8"));
    observations.push({ boundary, state: task.state, delivery: task.attempt.delivery, claimed: task.attempt.claimed, member: roster.members.author.conversation_id });
  };
  s.hooks.create = () => observe("create");
  s.hooks.send = () => observe("send");
  const result = await s.execute("paseo_goal_manage", { action: "assign", assignment });
  const task = JSON.parse(result.text) as GoalTask;
  assert.deepEqual(observations, [
    { boundary: "create", state: "queued", delivery: "pending", claimed: false, member: "id-author" },
    { boundary: "send", state: "queued", delivery: "pending", claimed: false, member: "id-author" },
  ]);
  assert.deepEqual(s.agents.get("id-author").metadata, { "morphise.goal.id": "lead", "morphise.goal.member": "author" });
  assert.equal(s.agents.get("id-author").parent, "lead");
  assert.equal(s.agents.get("id-author").workspaceId, "ws");
  assert.equal(task.attempt.delivery, "sent");
  assert.equal(s.sent.length, 1, "creating a goal worker must not send a separate legacy brief");
  assert.equal(s.sent[0].to, "id-author");
  assert.deepEqual(s.sent[0].options, { sourceAgentId: "lead", activeTurnBehavior: "queue", messageId: task.attempt.messageId });
  assert.ok(s.sent[0].text.includes(task.attempt.id), "dispatch must carry the exact persisted attempt ID");
  assert.match(s.sent[0].text, /Goal acceptance: Package checks pass; no installation requested/);
  assert.match(s.sent[0].text, /Execute only if execute:true/);
  assert.equal(s.runtime.find("lead")?.head, 0, "goal dispatch must not create legacy board posts");
});

test("a worker can claim only its exact attempt and receives execution authority once", async () => {
  const s = await assigned();
  await assert.rejects(s.execute("paseo_goal_work", { action: "claim", taskId: "missing", attemptId: s.task.attempt.id }, "id-author"), /Stale or missing/);
  await assert.rejects(s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: "stale-attempt" }, "id-author"), /Stale or missing/);
  assert.equal(s.snapshot().tasks[0].attempt.claimed, false);
  const claim = await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  assert.equal(JSON.parse(claim.text).execute, true);
  const claimed = s.snapshot();
  const duplicate = await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  assert.equal(JSON.parse(duplicate.text).execute, false);
  assert.deepEqual(s.snapshot(), claimed, "duplicate claim must not change the attempt or grant new authority");
  assert.equal(s.snapshot().tasks[0].state, "running");
});

test("another worker cannot claim or submit an assignment owned by author", async () => {
  const s = await assigned();
  const lead = s.runtime.identify("lead", s.agents.get("lead").metadata)!;
  await s.runtime.add(lead, { name: "outsider", brief: "Independent observer" });
  await assert.rejects(s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-outsider"), /another executor/);
  await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  await assert.rejects(s.execute("paseo_goal_work", { action: "submit", taskId: "verify", attemptId: s.task.attempt.id, result: "Not my work", evidence: "Dummy evidence" }, "id-outsider"), /running claim/);
  const read = await s.execute("paseo_goal_work", { action: "read" }, "id-outsider");
  assert.deepEqual(JSON.parse(read.text).tasks, []);
  assert.equal(s.snapshot().tasks[0].state, "running");
  assert.equal(s.snapshot().tasks[0].attempt.result, "");
});

test("submission waits for the completed reporting turn before notification and coordinator acceptance", async () => {
  const s = await assigned();
  await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  s.runtime.turnStarted("id-author", s.agents.get("id-author").metadata);
  s.sent.length = 0;
  await s.execute("paseo_goal_work", { action: "submit", taskId: "verify", attemptId: s.task.attempt.id, result: "Package verified", evidence: "Dummy package check: PASS" }, "id-author");
  assert.equal(s.snapshot().tasks[0].state, "submitted");
  assert.equal(s.snapshot().tasks[0].attempt.turnEnded, false);
  assert.equal(s.snapshot().accepted, false);
  assert.deepEqual([...s.sent], [], "submit must not notify before the worker turn ends");
  await assert.rejects(s.execute("paseo_goal_manage", { action: "accept", taskId: "verify", attemptId: s.task.attempt.id, evidence: "Checked output" }), /completed reporting turn/);
  await assert.rejects(s.execute("paseo_goal_manage", { action: "complete", evidence: "Checks pass" }), /unaccepted work/);
  s.runtime.turnEnded("id-author", s.agents.get("id-author").metadata, { kind: "completed" });
  await Promise.resolve();
  assert.equal(s.snapshot().tasks[0].attempt.turnEnded, true);
  assert.equal(s.sent.length, 1, "a completed reporting turn must notify the coordinator once");
  assert.equal(s.sent[0].to, "lead");
  assert.match(s.sent[0].text, /Read paseo_goal_status/);
  assert.equal(s.sent[0].options.messageId, s.snapshot().notice?.messageId);
  assert.equal(s.snapshot().notice?.state, "sent");
  await s.execute("paseo_goal_manage", { action: "accept", taskId: "verify", attemptId: s.task.attempt.id, evidence: "Read passing dummy package check" });
  assert.equal(s.snapshot().tasks[0].state, "accepted");
  assert.equal(s.snapshot().tasks[0].acceptance, "Read passing dummy package check");
  assert.equal(s.snapshot().accepted, false, "accepting a task must not implicitly accept the goal");
  await s.execute("paseo_goal_manage", { action: "complete", evidence: "Package checks pass; no installation requested" });
  assert.equal(s.snapshot().accepted, true);
});

test("submission without a claim cannot produce a submitted result", async () => {
  const s = await assigned();
  await assert.rejects(s.execute("paseo_goal_work", { action: "submit", taskId: "verify", attemptId: s.task.attempt.id, result: "Unchecked result", evidence: "Dummy evidence" }, "id-author"), /running claim/);
  assert.equal(s.snapshot().tasks[0].state, "queued");
  assert.equal(s.snapshot().tasks[0].attempt.result, "");
});

test("safe recovery can retry a settled failure to a newly created worker", async () => {
  const s = await assigned();
  await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  await s.execute("paseo_goal_work", { action: "block", taskId: "verify", attemptId: s.task.attempt.id, reason: "Known failed check; no effect" }, "id-author");
  s.runtime.turnEnded("id-author", s.agents.get("id-author").metadata, { kind: "completed" });
  await Promise.resolve();
  const result = await s.execute("paseo_goal_manage", { action: "retry", taskId: "verify", attemptId: s.task.attempt.id, evidence: "Confirmed old actor idle and no side effect", actor: "replacement" });
  const retry = JSON.parse(result.text);
  assert.equal(s.agents.has("id-replacement"), true);
  assert.equal(s.snapshot().tasks[0].attempt.number, 2);
  assert.equal(s.snapshot().tasks[0].attempt.delivery, "sent");
  assert.notEqual(retry.attempt.id, s.task.attempt.id);
});

test("a definite missing created worker can be reconciled without blind creation replay", async () => {
  const s = await started();
  s.hooks.create = () => { throw new Error("synthetic creation rejected before effect"); };
  await assert.rejects(s.execute("paseo_goal_manage", { action: "assign", assignment }), /creation rejected/);
  assert.equal(s.snapshot().tasks[0].state, "unknown");
  const failed = s.snapshot().tasks[0];
  await s.execute("paseo_goal_manage", { action: "reconcile", taskId: failed.id, attemptId: failed.attempt.id, evidence: "Exact assigned ID refresh confirms absent; no effect" });
  assert.equal(s.snapshot().tasks[0].state, "blocked");
  s.hooks.create = undefined;
  await s.execute("paseo_goal_manage", { action: "retry", taskId: failed.id, attemptId: failed.attempt.id, evidence: "Missing prior creation settled", actor: "replacement" });
  assert.equal(s.agents.has("id-replacement"), true);
  assert.equal(s.snapshot().tasks[0].attempt.number, 2);
});

test("coordinator can reconcile a stopped inline attempt from its current recovery turn", async () => {
  const s = await started();
  const assigned = await s.execute("paseo_goal_manage", { action: "assign", assignment: { ...assignment, actor: "coordinator" } });
  const task = JSON.parse(assigned.text);
  await s.execute("paseo_goal_work", { action: "claim", taskId: task.id, attemptId: task.attempt.id });
  s.runtime.turnEnded("lead", s.agents.get("lead").metadata, { kind: "canceled", reason: "user" });
  const swarm = s.runtime.find("lead")!;
  s.runtime.goalState(swarm).resume("coordinator", "Explicit user Resume");
  s.agents.get("lead").status = "running";
  await s.execute("paseo_goal_manage", { action: "reconcile", taskId: task.id, attemptId: task.attempt.id, evidence: "Previous inline turn ended; no side effect remains" });
  assert.equal(s.snapshot().tasks[0].state, "blocked");
  await s.execute("paseo_goal_manage", { action: "retry", taskId: task.id, attemptId: task.attempt.id, actor: "coordinator", evidence: "Safe to recheck" });
  assert.equal(s.snapshot().tasks[0].attempt.number, 2);
});

test("unknown assignment delivery does not resume after runtime restart", async () => {
  const s = await started();
  s.hooks.send = message => { if (message.to !== "lead") throw new Error("synthetic lost acknowledgement"); };
  await assert.rejects(s.execute("paseo_goal_manage", { action: "assign", assignment }), /lost acknowledgement/);
  assert.equal(s.snapshot().tasks[0].state, "unknown");
  const saved = s.snapshot();
  s.sent.length = 0; s.hooks.send = undefined;
  s.recreate();
  await Promise.resolve();
  assert.equal(s.sent.length, 0);
  assert.deepEqual(s.snapshot(), saved);
});

test("retry cannot replace an executor whose reporting turn left background work", async () => {
  const s = await assigned();
  await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  await s.execute("paseo_goal_work", { action: "block", taskId: "verify", attemptId: s.task.attempt.id, reason: "test failed" }, "id-author");
  s.runtime.turnEnded("id-author", s.agents.get("id-author").metadata, { kind: "completed" });
  await Promise.resolve();
  s.agents.get("id-author").backgroundWork = { count: 1 };
  const attempt = s.snapshot().tasks[0].attempt.id;
  await assert.rejects(s.execute("paseo_goal_manage", { action: "retry", taskId: "verify", attemptId: attempt, evidence: "try again", actor: "replacement" }), /Previous executor/);
  assert.equal(s.snapshot().tasks[0].attempt.id, attempt);
  assert.equal(s.agents.has("id-replacement"), false);
});

test.each(["canceled", "archived"])("%s worker remains paused after runtime recreation without automatic sends", async action => {
  const s = await assigned();
  await s.execute("paseo_goal_work", { action: "claim", taskId: "verify", attemptId: s.task.attempt.id }, "id-author");
  const metadata = s.agents.get("id-author").metadata;
  const interrupt = {
    canceled: () => s.runtime.turnEnded("id-author", metadata, { kind: "canceled", reason: "user" }),
    archived: () => s.runtime.archived("id-author", metadata),
  };
  interrupt[action as keyof typeof interrupt]();
  assert.deepEqual(s.snapshot().paused, ["author"]);
  assert.equal(s.snapshot().tasks[0].state, "paused");
  const saved = s.snapshot();
  s.sent.length = 0;
  const again = s.recreate();
  await again.checkStalls();
  await Promise.resolve();
  assert.deepEqual(s.snapshot(), saved, "attach and stall checks must preserve the persisted pause");
  assert.deepEqual(s.sent, []);
  await assert.rejects(again.dispatchGoal(again.find("lead")!, "verify", s.task.attempt.id), /cannot dispatch/);
  assert.deepEqual(s.snapshot(), saved);
});

test("stop survives runtime recreation and retains metadata without replaying work", async () => {
  const s = await assigned();
  assert.deepEqual(await s.runtime.stop("lead"), ["author"]);
  assert.equal(s.snapshot().stopped, true);
  assert.equal(s.agents.get("id-author").archived, true);
  assert.deepEqual(s.agents.get("lead").metadata, { "morphise.goal.id": "lead", "morphise.goal.member": "coordinator" });
  const saved = s.snapshot();
  s.sent.length = 0;
  const again = s.recreate();
  await again.checkStalls();
  await Promise.resolve();
  assert.equal(again.identify("lead", s.agents.get("lead").metadata), null);
  assert.equal(again.find("lead")?.running, false);
  assert.deepEqual(s.snapshot(), saved);
  assert.deepEqual(s.sent, []);
  await assert.rejects(again.dispatchGoal(again.find("lead")!, "verify", s.task.attempt.id), /cannot dispatch/);
  assert.deepEqual(s.sent, []);
});

test("active queued work is not automatically replayed when a new runtime attaches", async () => {
  const s = await assigned();
  const saved = s.snapshot();
  s.sent.length = 0;
  const again = s.recreate();
  await again.checkStalls();
  await Promise.resolve();
  assert.equal(again.identify("id-author", s.agents.get("id-author").metadata)?.name, "author");
  assert.deepEqual(s.snapshot(), saved);
  assert.deepEqual(s.sent, []);
});

test("lost assignment acknowledgement remains unknown across restart and cannot be replayed", async () => {
  const s = await started();
  s.hooks.send = () => { throw new Error("dummy acknowledgement lost after enqueue"); };
  await assert.rejects(s.execute("paseo_goal_manage", { action: "assign", assignment }), /dummy acknowledgement lost after enqueue/);
  assert.equal(s.sent.length, 1, "the dummy host enqueued the assignment before losing its acknowledgement");
  const task = s.snapshot().tasks[0];
  assert.equal(task.state, "unknown");
  assert.equal(task.attempt.delivery, "unknown");
  assert.equal(task.attempt.number, 1);
  assert.equal(task.attempt.claimed, false);
  s.hooks.send = undefined;
  const saved = s.snapshot();
  s.sent.length = 0;
  const again = s.recreate();
  await again.checkStalls();
  await Promise.resolve();
  assert.deepEqual(s.snapshot(), saved);
  assert.deepEqual(s.sent, []);
  await assert.rejects(again.dispatchGoal(again.find("lead")!, "verify", task.attempt.id), /cannot dispatch/);
  await assert.rejects(s.execute("paseo_goal_manage", { action: "retry", taskId: "verify", attemptId: task.attempt.id, actor: "author", evidence: "No settled effect evidence" }), /Reconcile unknown/);
  assert.deepEqual(s.snapshot(), saved);
  assert.deepEqual(s.sent, []);
});

test("workers receive only work and status tools and cannot change criteria", async () => {
  const s = await assigned();
  assert.deepEqual(goalTools(s.runtime, true).map(tool => tool.name), ["paseo_goal_work", "paseo_goal_status"]);
  assert.equal(s.tool("paseo_goal_work", true).input.safeParse({ action: "accept", taskId: "verify", attemptId: s.task.attempt.id, evidence: "Forbidden" }).success, false);
  assert.equal(s.tool("paseo_goal_manage").input.safeParse({ action: "criteria", criteria: "Weaker criteria" }).success, false);
  assert.equal(s.tool("paseo_goal_manage").input.safeParse({ action: "assign", assignment: { ...assignment, criteria: "Weaker criteria", goalCriteria: "Weaker goal" } }).success, false);
  assert.equal(s.snapshot().criteria, "Package checks pass; no installation requested");
});

test.each([
  { action: "assign", assignment: { ...assignment, id: "forbidden", actor: "outsider" } },
  { action: "accept", taskId: "verify", attemptId: "forbidden-attempt", evidence: "Forbidden" },
  { action: "retry", taskId: "verify", attemptId: "forbidden-attempt", actor: "outsider", evidence: "Forbidden" },
  { action: "reconcile", taskId: "verify", attemptId: "forbidden-attempt", evidence: "Forbidden" },
  { action: "complete", evidence: "Forbidden" },
])("worker cannot call coordinator management action $action directly", async input => {
  const s = await assigned();
  const saved = s.snapshot();
  await assert.rejects(async () => s.tool("paseo_goal_manage").execute(input as any, { agent: s.agents.get("id-author"), paseo: s.paseo } as any), /Only coordinator/);
  assert.deepEqual(s.snapshot(), saved);
  assert.equal(s.agents.has("id-outsider"), false);
});

test("copied goal metadata cannot authorize a different session through a goal handler", async () => {
  const s = await assigned();
  const saved = s.snapshot();
  const metadata = s.agents.get("id-author").metadata;
  assert.equal(s.runtime.identify("outsider", metadata), null);
  await assert.rejects(async () => s.tool("paseo_goal_status", true).execute({}, { agent: { id: "outsider", metadata }, paseo: s.paseo } as any), /Not a current member/);
  assert.deepEqual(s.snapshot(), saved);
});

test.each(["paseo_goal_work", "paseo_goal_status"])("a worker missing %s cannot receive its assignment", async name => {
  const s = await started();
  s.capabilities.disabledTools.push(name);
  await assert.rejects(s.execute("paseo_goal_manage", { action: "assign", assignment }), /cannot use Paseo tools/);
  assert.deepEqual(s.sent, []);
  assert.equal(s.agents.get("id-author").archived, true);
  assert.equal(s.snapshot().tasks[0].state, "unknown");
});

test("a worker does not require the coordinator management capability", async () => {
  const s = await started();
  s.capabilities.disabledTools.push("paseo_goal_manage");
  await s.execute("paseo_goal_manage", { action: "assign", assignment });
  assert.equal(s.sent.length, 1);
  assert.equal(s.snapshot().tasks[0].attempt.delivery, "sent");
});

test("legacy runtime rejects goal metadata and refuses to take over the goal session", async () => {
  const s = await assigned();
  const legacy = s.makeRuntime(false);
  legacy.attach(s.paseo as any);
  assert.equal(legacy.identify("lead", s.agents.get("lead").metadata), null);
  assert.equal(legacy.identify("id-author", s.agents.get("id-author").metadata), null);
  s.sent.length = 0;
  await assert.rejects(legacy.start("lead", "Legacy takeover"), /another swarm runtime/);
  assert.deepEqual(s.sent, []);
  assert.equal(s.snapshot().criteria, "Package checks pass; no installation requested");
});

test("goal runtime rejects legacy metadata and refuses to take over the legacy session", async () => {
  const s = setup({}, false);
  await s.runtime.start("lead", "Legacy work");
  const lead = s.runtime.identify("lead", s.agents.get("lead").metadata)!;
  await s.runtime.add(lead, { name: "author", brief: "Legacy worker" });
  const goal = s.makeRuntime(true);
  goal.attach(s.paseo as any);
  assert.equal(goal.identify("lead", s.agents.get("lead").metadata), null);
  assert.equal(goal.identify("id-author", s.agents.get("id-author").metadata), null);
  s.sent.length = 0;
  await assert.rejects(goal.start("lead", "Goal takeover", undefined, "Checks pass"), /another swarm runtime/);
  assert.deepEqual(s.sent, []);
  assert.deepEqual(s.agents.get("lead").metadata, { "morphise.team.id": "lead", "morphise.team.name": "coordinator" });
});
