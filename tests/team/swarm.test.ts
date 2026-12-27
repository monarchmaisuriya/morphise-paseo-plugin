import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "vitest";
import { parseMentions } from "../../server/team/mentions";
import { recentSetups } from "../../client/team/setups";
import { buildSwarmSnapshot } from "../../server/team/swarm-engine";
import { SwarmRuntime } from "../../server/team/runtime";
import { swarmTools } from "../../server/team/tools";

const MODES = {
  claude: { defaultModeId: "auto", modes: [{ id: "auto" }, { id: "bypass", isUnattended: true }] },
  agy: { defaultModeId: "full", modes: [{ id: "default", isUnattended: false }, { id: "plan" }, { id: "full", isUnattended: true }] },
  opencode: { defaultModeId: null, modes: [{ id: "build" }] },
} as Record<string, any>;

function setup(coordinator: Record<string, unknown> = {}, mixedProviders = false) {
  const root = mkdtempSync(path.join(tmpdir(), "swarm-"));
  const notices: any[] = [];
  const runtime = new SwarmRuntime(root, { send: async (input) => (notices.push(input), { status: "sent", notificationId: "n" }) }, async () => mixedProviders, (name) => `id-${name}`);
  const agents = new Map<string, any>();
  const sent: { to: string; text: string; options: any }[] = [];
  const capabilities = { tools: true, disabledTools: [] as string[], appendSystemPrompt: true, mcpServers: true };
  const open = (id: string) => {
    const caller = runtime.identify(id, agents.get(id).metadata);
    agents.get(id).loadedProtocol = caller ? runtime.protocolFor(caller.name, id) : "";
    if (caller) runtime.noteOpen(id, capabilities);
  };
  const ref = (id: string) => ({
    id,
    refresh: async () => (agents.has(id) ? { agent: { ...agents.get(id) } } : null),
    setMetadata: async (patch: any) => {
      if (patch["morphise.team.id"] === null) await agents.get(id).beforeClear?.();
      const metadata = { ...agents.get(id).metadata, ...patch };
      for (const key of Object.keys(metadata)) if (metadata[key] === null) delete metadata[key];
      agents.get(id).metadata = metadata;
    },
    reload: async () => { open(id); await agents.get(id).afterOpen?.(); },
    send: async (text: string, options: any) => void sent.push({ to: id, text, options }),
    archive: async () => {
      if (agents.get(id).archiveFails) throw new Error("offline");
      agents.get(id).archived = true;
    },
  });
  const paseo = {
    agents: { ref },
    workspaces: {
      ref: (workspaceId: string) => ({
        agents: {
          create: async ({ agentId, config, metadata, parent, title }: any) => {
            const id = agentId ?? `id-${title}`;
            const [provider, ...model] = config.provider.split("/");
            agents.set(id, { id, provider, model: model.join("/"), currentModeId: config.modeId ?? null, thinkingOptionId: config.thinkingOptionId, options: config.options ?? {}, metadata, parent, workspaceId, cwd: "/w", status: "idle" });
            open(id);
            return ref(id);
          },
        },
      }),
    },
    providers: {
      waitForReady: async () => ({ entries: Object.entries(MODES).map(([provider, m]) => ({ provider, status: "ready", ...m })) }),
      listControls: async ({ provider }: any) => ({ controls: provider.startsWith("opencode") ? [{ key: "auto_accept" }] : [] }),
    },
  };
  agents.set("lead", { id: "lead", provider: "claude", model: "opus", thinkingOptionId: "high", currentModeId: "bypass", options: {}, metadata: {}, workspaceId: "ws", cwd: "/w", status: "idle", ...coordinator });
  runtime.attach(paseo as any);
  const who = (name: string) => {
    const id = name === "coordinator" ? "lead" : `id-${name}`;
    const found = runtime.identify(id, agents.get(id).metadata);
    assert.ok(found, `${name} is not a member`);
    return found;
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  return { root, runtime, agents, sent, notices, capabilities, who, settle };
}

async function team(coordinator?: Record<string, unknown>, mixedProviders = false) {
  const s = setup(coordinator, mixedProviders);
  await s.runtime.start("lead", "build it");
  await s.runtime.add(s.who("coordinator"), { name: "author", brief: "write it" });
  await s.runtime.add(s.who("coordinator"), { name: "verifier", brief: "check it, talk to @author" });
  s.sent.length = 0;
  return s;
}

test("mentions skip code, packages, decorators, and mail addresses", () => {
  const names = ["author", "verifier"];
  assert.deepEqual(parseMentions("@verifier check `@nope` and @types/node, a@b.com, @app.route. @author's too", "author", names), { mentions: ["verifier"], unknown: [] });
  assert.deepEqual(parseMentions("@Verifier. @ghost", "author", names), { mentions: ["verifier"], unknown: ["ghost"] });
  assert.deepEqual(parseMentions("@all go", "author", names).mentions, ["verifier"]);
});

test("a worker copies provider, model, thinking, mode, and options", async () => {
  const s = await team({ options: { fast_mode: true } });
  const { provider, model, thinkingOptionId, currentModeId, options, parent, workspaceId } = s.agents.get("id-author");
  assert.deepEqual({ provider, model, thinkingOptionId, currentModeId, options, parent, workspaceId }, { provider: "claude", model: "opus", thinkingOptionId: "high", currentModeId: "bypass", options: { fast_mode: true }, parent: "lead", workspaceId: "ws" });
});

test("another provider gets its unattended mode, or auto_accept", async () => {
  const s = await team({}, true);
  await s.runtime.add(s.who("coordinator"), { name: "gem", brief: "b", model: "agy/neon" });
  await s.runtime.add(s.who("coordinator"), { name: "open", brief: "b", model: "opencode/com/deepseek" });
  assert.equal(s.agents.get("id-gem").currentModeId, "full");
  assert.deepEqual(s.agents.get("id-open").options, { auto_accept: true });
  assert.equal(s.agents.get("id-open").model, "com/deepseek");
});

test("a session with prompts on never yields an unattended worker", async () => {
  const s = await team({ currentModeId: "auto" }, true);
  await s.runtime.add(s.who("coordinator"), { name: "gem", brief: "b", model: "agy/neon" });
  assert.equal(s.agents.get("id-gem").currentModeId, "default");
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "x", brief: "b", mode: "bypass" }), /cannot choose/);
});

test("OpenCode with auto_accept counts as unattended", async () => {
  const s = await team({ provider: "opencode", model: "m", currentModeId: "build", options: { auto_accept: true } }, true);
  await s.runtime.add(s.who("coordinator"), { name: "c", brief: "b", model: "claude/opus" });
  assert.equal(s.agents.get("id-c").currentModeId, "bypass");
});

test("a mention wakes an idle member once, with every unread post", async () => {
  const s = await team();
  s.runtime.post(s.who("author"), "a note for nobody");
  s.runtime.post(s.who("author"), "@verifier [done] see #3");
  await s.settle();
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].to, "id-verifier");
  assert.deepEqual(s.sent[0].options, { sourceAgentId: "id-author", activeTurnBehavior: "queue" });
  assert.match(s.sent[0].text, /#3 author[\s\S]*#4 author[\s\S]*Calls you: #4\./);
});

test("a busy member hears when its turn ends, and a brief wakes only its worker", async () => {
  const s = await team();
  const meta = s.agents.get("id-verifier").metadata;
  s.agents.get("id-verifier").status = "running";
  s.runtime.turnStarted("id-verifier", meta);
  s.runtime.post(s.who("author"), "@verifier one");
  s.runtime.post(s.who("author"), "@verifier two");
  await s.settle();
  assert.equal(s.sent.length, 0);
  s.runtime.turnEnded("id-verifier", meta, { kind: "completed" });
  await s.settle();
  assert.equal(s.sent.length, 1);
  assert.match(s.sent[0].text, /Calls you: #3, #4\./);
});

test("a canceled turn is not restarted, and a failed one is reported", async () => {
  const s = await team();
  const meta = s.agents.get("id-verifier").metadata;
  s.agents.get("id-verifier").status = "running";
  s.runtime.turnStarted("id-verifier", meta);
  s.runtime.post(s.who("author"), "@verifier one");
  await s.settle();
  s.runtime.turnEnded("id-verifier", meta, { kind: "canceled", reason: "user" });
  await s.settle();
  assert.equal(s.sent.length, 0);
  s.runtime.turnEnded("id-verifier", meta, { kind: "failed", error: { message: "quota" } });
  await s.settle();
  assert.deepEqual(s.sent.map((m) => m.to), ["lead"]);
  assert.match(s.sent[0].text, /\[failed\] verifier: quota/);
});

test("long posts are listed, and wake the member once until it reads", async () => {
  const s = await team();
  const meta = s.agents.get("id-verifier").metadata;
  s.runtime.post(s.who("author"), `@verifier ${"x".repeat(9000)}`);
  await s.settle();
  assert.match(s.sent[0].text, /too long to quote/);
  s.runtime.turnEnded("id-verifier", meta, { kind: "completed" });
  await s.settle();
  assert.equal(s.sent.length, 1);
  assert.match(s.runtime.read(s.who("verifier")), /xxxx[\s\S]*End of the board/);
  assert.match(s.runtime.read(s.who("verifier")), /Nothing after/);
});

test("reading ahead does not mark skipped posts as read", async () => {
  const s = await team();
  s.agents.get("id-verifier").status = "running";
  s.runtime.turnStarted("id-verifier", s.agents.get("id-verifier").metadata);
  for (const n of [1, 2, 3]) s.runtime.post(s.who("author"), `@verifier ${n}`);
  s.runtime.read(s.who("verifier"), 4);
  assert.equal(s.who("verifier").swarm.members.verifier.last_read_seq, 2);
});

test("unknown names are refused, and names are never reused", async () => {
  const s = await team();
  assert.throws(() => s.runtime.post(s.who("author"), "@ghost hi"), /@ghost\. Live: coordinator, author, verifier/);
  await s.runtime.kill(s.who("coordinator"), "author");
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "author", brief: "b" }), /author-2/);
});

test("only the coordinator can launch or remove workers", async () => {
  const s = await team();
  await assert.rejects(s.runtime.add(s.who("author"), { name: "helper", brief: "b" }), /coordinator/);
  await assert.rejects(s.runtime.kill(s.who("verifier"), "author"), /coordinator/);
  assert.equal(s.agents.has("id-helper"), false);
  assert.equal(s.agents.get("id-author").archived, undefined);
});

test("stop archives the workers, clears the coordinator, and a restart keeps the board", async () => {
  const s = await team();
  assert.deepEqual(await s.runtime.stop("lead"), ["author", "verifier"]);
  await s.settle();
  assert.deepEqual(s.agents.get("lead").metadata, {});
  assert.equal(s.runtime.identify("id-author", s.agents.get("id-author").metadata), null);
  await s.runtime.start("lead", "again");
  assert.match(s.sent.at(-1)!.text, /ran a swarm in this session before/);
  assert.equal(s.who("coordinator").swarm.head, 2);
});

test("a retained coordinator tool releases the role after Stop without reloading or sending work", async () => {
  const s = await team();
  try {
    assert.match(s.agents.get("lead").loadedProtocol, /Do not do the work/);
    assert.match(s.agents.get("lead").loadedProtocol, /role applies only while your legacy swarm is running/);
    const manage = swarmTools(s.runtime)[0];
    const context = { agent: s.agents.get("lead"), paseo: (s.runtime as any).paseo } as any;
    await s.runtime.stop("lead");
    assert.deepEqual(s.agents.get("lead").metadata, {});
    const result = JSON.parse((await manage.execute({ action: "status" }, context)).text!);
    assert.equal(result.state, "stopped");
    assert.match(result.instruction, /coordinator-only and delegation-only instructions no longer apply/);
    assert.deepEqual(result.cleanupPending, []);
    await assert.rejects(async () => manage.execute({ action: "add", name: "new", brief: "work" }, context), /not in a running swarm/);
    assert.equal(s.runtime.find("lead")?.running, false);
    assert.equal(s.sent.length, 0, "ending coordination must not send another work prompt");
    assert.equal(s.runtime.stoppedCoordinator("id-author", {}), null);
    assert.equal(s.runtime.stoppedCoordinator("lead", { "morphise.goal.id": "other" }), null);
    assert.equal(s.runtime.stoppedCoordinator("lead", { "morphise.team.id": "other" }), null);
    const worker = swarmTools(s.runtime, true)[0];
    await assert.rejects(async () => worker.execute({ action: "status" }, { ...context, agent: s.agents.get("id-author") }), /not in a running swarm/);
    const restored = new SwarmRuntime(s.root);
    try {
      restored.attach((s.runtime as any).paseo);
      const own = restored.stoppedCoordinator("lead", {});
      assert.ok(own);
      assert.equal((await restored.status(own)).state, "stopped");
    } finally { restored.dispose(); }
    s.runtime.dispose();
    assert.equal(s.runtime.stoppedCoordinator("lead", {}), null);
  } finally { s.runtime.dispose(); }
});

test("start refuses a busy session and undoes itself without tools", async () => {
  const busy = setup({ status: "running" });
  await assert.rejects(busy.runtime.start("lead", "x"), /busy/);
  const s = setup();
  s.capabilities.tools = false;
  await assert.rejects(s.runtime.start("lead", "x"), /cannot use Paseo tools/);
  assert.deepEqual(s.agents.get("lead").metadata, {});
});

test("without a system prompt, the protocol and a reminder travel in messages", async () => {
  const s = setup();
  s.capabilities.appendSystemPrompt = false;
  await s.runtime.start("lead", "x");
  assert.match(s.sent[0].text, /^<paseo_swarm>/);
  await s.runtime.add(s.who("coordinator"), { name: "author", brief: "b" });
  assert.match(s.sent[1].text, /^<paseo_swarm>\nYou are author/);
  s.runtime.post(s.who("coordinator"), "@author go");
  await s.settle();
  assert.match(s.sent[2].text, /End your turn to wait\.\)$/);
});

test("state survives a plugin restart, in agy's file layout", async () => {
  const s = await team();
  const again = new SwarmRuntime(s.root);
  assert.equal(again.identify("id-author", s.agents.get("id-author").metadata)?.swarm.head, 2);
  const dir = path.join(s.root, "brain/lead/.system_generated/swarm");
  const roster = JSON.parse(readFileSync(path.join(dir, "members.json"), "utf8"));
  assert.equal(roster.members.author.conversation_id, "id-author");
  assert.equal(readFileSync(path.join(dir, "board.jsonl"), "utf8").trim().split("\n").length, 2);
});

/** Everyone's turn has ended; time passes and the check runs. */
async function quiet(s: Awaited<ReturnType<typeof team>>, minutes = 3) {
  const later = s.runtime.now() + minutes * 60_000 + 1;
  s.runtime.now = () => later;
  await s.runtime.checkStalls();
  await s.settle();
}

test("a worker that ignores a call is reminded once, then the coordinator hears, then the user", async () => {
  const s = await team();
  s.runtime.post(s.who("author"), "@verifier [done] check #1");
  s.runtime.post(s.who("verifier"), "@author [fix] one bug");
  s.runtime.post(s.who("author"), "@verifier fixed");
  await s.settle();
  s.sent.length = 0;
  await s.runtime.checkStalls();
  assert.equal(s.sent.length, 0, "three minutes have not passed");

  await quiet(s);
  assert.equal(s.sent[0].to, "id-verifier");
  assert.equal(s.sent[0].options.sourceAgentId, "lead");
  assert.match(s.sent[0].text, /monitor.*@verifier \[stall\] #5 is for you/);

  await quiet(s);
  assert.equal(s.sent[1].to, "lead");
  assert.notEqual(s.sent[1].options.sourceAgentId, "lead", "a message must not come from its recipient");
  assert.match(s.sent[1].text, /@coordinator \[stall\].*verifier was called in #5 and has not posted, even after a reminder/);

  await quiet(s);
  assert.equal(s.sent.length, 3);
  await quiet(s);
  await quiet(s);
  assert.equal(s.sent.length, 3, "three reminders at most");
  assert.equal(s.notices.length, 1);
  assert.deepEqual(s.notices[0].open, { type: "agent", agentId: "lead" });

  s.runtime.post(s.who("author"), "@verifier again");
  await s.settle();
  s.sent.length = 0;
  await quiet(s);
  assert.equal(s.sent.length, 1, "a new post starts over");
});

test("a result that named nobody goes to the coordinator", async () => {
  const s = await team();
  s.runtime.post(s.who("author"), "finished");
  s.runtime.post(s.who("verifier"), "all fine");
  await quiet(s);
  assert.deepEqual(s.sent.map((m) => m.to), ["lead"]);
  assert.match(s.sent[0].text, /#3 \(author\), #4 \(verifier\) named nobody/);
});

test("no stall while someone works, has background work, or the user must act", async () => {
  const s = await team();
  const author = s.agents.get("id-author");
  s.runtime.turnStarted("id-author", author.metadata);
  await quiet(s);
  s.runtime.turnEnded("id-author", author.metadata, { kind: "completed" });
  for (const state of [{ backgroundWork: { count: 1 } }, { pendingPermissions: [{}] }, { status: "running" }]) {
    Object.assign(author, state);
    await quiet(s);
    Object.assign(author, { backgroundWork: undefined, pendingPermissions: [], status: "idle" });
  }
  for (const phase of ["waiting_user", "done"] as const) {
    s.runtime.setPlan(s.who("coordinator"), { phase });
    await quiet(s);
  }
  assert.equal(s.sent.length, 0);
  // The next turn hands out work, so the job goes on even if the coordinator does not say so.
  s.runtime.turnEnded("lead", s.agents.get("lead").metadata, { kind: "completed" });
  s.runtime.post(s.who("coordinator"), "@author one more");
  assert.equal(s.who("coordinator").swarm.info.phase, "working");
});

test("a worker the user interrupted is not restarted by the stall check", async () => {
  const s = await team();
  const meta = s.agents.get("id-author").metadata;
  s.runtime.post(s.who("verifier"), "ready");
  s.runtime.turnStarted("id-author", meta);
  s.runtime.turnEnded("id-author", meta, { kind: "canceled", reason: "user" });
  await quiet(s);
  assert.deepEqual(s.sent.map((m) => m.to), ["lead"]);
  assert.match(s.sent[0].text, /author was called in #1, but the user interrupted its turn/);
});

test("a restart delivers calls that were missed", async () => {
  const s = await team();
  s.agents.get("id-verifier").status = "running";
  s.runtime.turnStarted("id-verifier", s.agents.get("id-verifier").metadata);
  s.runtime.post(s.who("author"), "@verifier look");
  await s.settle();
  assert.equal(s.sent.length, 0);
  s.agents.get("id-verifier").status = "idle";
  const again = new SwarmRuntime(s.root);
  again.attach((s.runtime as any).paseo);
  await s.settle();
  assert.deepEqual(s.sent.map((m) => m.to), ["id-verifier"]);
  again.dispose();
});

test("a new session opens as the coordinator, without a reopen", async () => {
  const s = setup();
  const config = { provider: "claude/opus", modeId: "bypass", thinkingOptionId: "high" };
  const id = await s.runtime.startNew({ workspaceId: "ws", config, metadata: { "linear.issue": "A-1" }, task: "build it" });
  const agent = s.agents.get(id);
  assert.deepEqual([agent.model, agent.currentModeId, agent.workspaceId], ["opus", "bypass", "ws"]);
  assert.deepEqual(agent.metadata, { "linear.issue": "A-1", "morphise.team.id": id, "morphise.team.name": "coordinator" });
  assert.deepEqual(s.sent, [{ to: id, text: "Run this as a swarm. You are the coordinator.\n\nbuild it", options: { activeTurnBehavior: "queue" } }]);
  const caller = s.runtime.identify(id, agent.metadata)!;
  await s.runtime.add(caller, { name: "author", brief: "write it" });
  assert.equal(s.agents.get("id-author").parent, id);
});

test("a new session that cannot use the tools leaves nothing behind", async () => {
  const s = setup();
  s.capabilities.tools = false;
  await assert.rejects(s.runtime.startNew({ workspaceId: "ws", config: { provider: "claude" }, metadata: {}, task: "x" }), /cannot use Paseo tools/);
  assert.deepEqual(readdirSync(path.join(s.root, "brain")), []);
  assert.equal([...s.agents.values()].at(-1).archived, true);
});

test("setups to choose from: the picked one, then recent ones without repeats", () => {
  const agent = (model: string, lastUserMessageAt: string | null) =>
    ({ provider: "pi", model, currentModeId: null, thinkingOptionId: "low", options: {}, createdAt: "2026-01-01", lastUserMessageAt }) as any;
  const picked = { provider: "claude", model: "opus", mode: "auto", thinking: null, options: {}, metadata: {} };
  const agents = [agent("a", "2026-01-02"), agent("b", "2026-01-04"), agent("a", "2026-01-03"), agent("c", null)];
  assert.deepEqual(recentSetups(agents, picked).map(({ model }) => model), ["opus", "b", "a", "c"]);
  assert.deepEqual(recentSetups(agents, null).map(({ model }) => model), ["b", "a", "c"]);
});

test("the five-worker limit includes starts waiting on the host", async () => {
  const s = await team();
  const who = s.who("coordinator");
  const results = await Promise.allSettled(["a", "b", "c", "d"].map((name) => s.runtime.add(who, { name, brief: "work" })));
  assert.deepEqual(results.map((r) => r.status), ["fulfilled", "fulfilled", "fulfilled", "rejected"]);
  assert.equal(s.agents.size, 6);
  await s.runtime.kill(who, "author");
  await s.runtime.add(who, { name: "d", brief: "work" });
});

test("a coordinator cannot leave the workspace or change provider without opt-in", async () => {
  const s = await team();
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "remote", brief: "b", workspaceId: "other" }), /workspace/);
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "gem", brief: "b", model: "agy/neon" }), /provider/);
  assert.equal(s.agents.size, 3);
});

test("mixed providers require a proven prompt-preserving mode", async () => {
  const s = await team({ currentModeId: "auto" }, true);
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "other", brief: "b", model: "opencode/deepseek" }), /permission prompts/);
  assert.equal(s.agents.has("id-other"), false);
});

test("partial stop keeps the failed worker visible and retryable after reload", async () => {
  const s = await team();
  s.agents.get("id-verifier").archiveFails = true;
  await assert.rejects(s.runtime.stop("lead"), /verifier/);
  const stopped = s.runtime.stoppedCoordinator("lead", s.agents.get("lead").metadata);
  assert.ok(stopped);
  assert.deepEqual((await s.runtime.status(stopped)).cleanupPending, ["verifier"]);
  const again = new SwarmRuntime(s.root);
  again.attach((s.runtime as any).paseo);
  assert.equal(again.find("lead")?.members.verifier.killed, false);
  await assert.rejects(again.start("lead", "new work"), /Retry/);
  s.agents.get("id-verifier").archiveFails = false;
  assert.deepEqual(await again.stop("lead"), ["verifier"]);
  assert.equal(s.agents.get("id-verifier").archived, true);
  again.dispose();
});

test("unsafe session ids and blank tasks never start teams", async () => {
  const s = setup();
  await assert.rejects(s.runtime.start("lead", "  "), /task/);
  await assert.rejects(s.runtime.stop("../../team/outside"), /Invalid/);
  assert.equal(s.runtime.identify("lead", { "morphise.team.id": "../../team/outside", "morphise.team.name": "coordinator" }), null);
  assert.deepEqual(readdirSync(s.root), []);
});

test("copied team metadata does not give another session access", async () => {
  const s = await team();
  const workerMetadata = s.agents.get("id-author").metadata;
  assert.equal(s.runtime.identify("id-verifier", workerMetadata), null);
  assert.equal(s.runtime.identify("lead", { "swarm.id": "lead", "swarm.name": "coordinator" }), null);
  assert.equal(s.runtime.identify("ordinary", {}), null);
  s.runtime.dispose();
  assert.equal(s.runtime.identify("id-author", workerMetadata), null);
});

test("the worker tool only accepts status and rechecks the session identity", async () => {
  const s = await team();
  const { swarmTools } = await import("../../server/team/tools");
  const [tool] = swarmTools(s.runtime, true);
  assert.equal(tool.input.safeParse({ action: "add" }).success, false);
  assert.equal(tool.input.safeParse({ action: "status" }).success, true);
  const context = { agent: { id: "outsider", metadata: s.agents.get("id-author").metadata }, paseo: (s.runtime as any).paseo };
  await assert.rejects(async () => tool.execute({ action: "status" }, context as any), /not in a running swarm/);
  s.runtime.dispose();
});

test.each(["add", "kill", "plan", "stop"])("workers cannot execute coordinator %s even through its handler", async action => {
  const s = await team();
  const { swarmTools } = await import("../../server/team/tools");
  const [management] = swarmTools(s.runtime);
  const context = { agent: s.agents.get("id-author"), paseo: (s.runtime as any).paseo };
  await assert.rejects(async () => management.execute({ action, name: "verifier", brief: "forbidden", title: "forbidden" }, context as any), /coordinator/);
  assert.equal(s.agents.get("id-verifier").archived, undefined);
  assert.equal(s.who("author").swarm.running, true);
  s.runtime.dispose();
});

test("worker status policy does not block coordinators but blocks workers", async () => {
  const s = setup();
  s.capabilities.disabledTools.push("paseo_swarm_status");
  await s.runtime.start("lead", "work");
  await assert.rejects(s.runtime.add(s.who("coordinator"), { name: "reader", brief: "read" }), /cannot use Paseo tools/);
  assert.equal(s.agents.get("id-reader").archived, true);
  s.runtime.dispose();
});

test("coordinator management policy does not block workers", async () => {
  const s = await team();
  s.capabilities.disabledTools.push("paseo_swarm");
  await s.runtime.add(s.who("coordinator"), { name: "reader", brief: "read" });
  assert.equal(s.who("reader").name, "reader");
  s.runtime.dispose();
});

test.each(["stop", "dispose"])("%s during reload cancels the pending task", async (action) => {
  const s = setup();
  s.agents.get("lead").afterOpen = () => action === "stop" ? s.runtime.stop("lead") : s.runtime.dispose();
  await assert.rejects(s.runtime.start("lead", "work"), /stopped/);
  assert.deepEqual(s.sent, []);
});

test("restart waits for the last stop to finish clearing the coordinator", async () => {
  const s = await team();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let entered!: () => void;
  const clearing = new Promise<void>((resolve) => { entered = resolve; });
  s.agents.get("lead").beforeClear = () => { entered(); return gate; };
  const stop = s.runtime.stop("lead");
  await clearing;
  await assert.rejects(s.runtime.start("lead", "too early"), /stopping/);
  release();
  await stop;
  await s.runtime.start("lead", "now");
  assert.equal(s.who("coordinator").name, "coordinator");
});

test("a local coordinator id resolves to its actual board snapshot", async () => {
  const s = await team();
  const snapshot = buildSwarmSnapshot(s.root, "lead");
  assert.equal(snapshot.swarmId, "lead");
  assert.equal(snapshot.head, 2);
});

test("disabled board tools prevent coordinator startup", async () => {
  const s = setup();
  s.capabilities.disabledTools.push("paseo_swarm_read_board");
  await assert.rejects(s.runtime.start("lead", "work"), /cannot use Paseo tools/);
  assert.deepEqual(s.sent, []);
});

test("a recent setup offers only visible choices even when the newest session ran unattended", () => {
  const setup = { provider: "opencode", model: "m", currentModeId: "build", thinkingOptionId: "low" };
  const agents = [false, true].map((auto_accept, i) => ({
    ...setup, createdAt: String(i), options: { auto_accept }, metadata: { hidden: true },
  })) as unknown as Parameters<typeof recentSetups>[0];
  assert.deepEqual(recentSetups(agents, null), [{ provider: "opencode", model: "m", mode: "build", thinking: "low" }]);
});

test("an approval is claimed only on an idle lead without an active coordinator", async () => {
  const s = setup({ status: "running" });
  let claims = 0;
  const claim = async () => { claims++; };
  await assert.rejects(s.runtime.start("lead", "go", claim), /busy/);
  assert.equal(claims, 0);
  s.agents.get("lead").status = "idle";
  await s.runtime.start("lead", "go", claim);
  await assert.rejects(s.runtime.start("lead", "go", claim), /already has a team/);
  assert.equal(claims, 1);
  assert.equal(s.sent.length, 1);
});
