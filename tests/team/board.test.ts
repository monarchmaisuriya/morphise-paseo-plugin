import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "vitest";
import { ActivityReader, summarize } from "../../server/team/activity";
import { boardResolver } from "../../server/team/board";
import { SwarmRuntime } from "../../server/team/runtime";
import { COORDINATOR, newMember, Swarm } from "../../server/team/store";
import { buildSwarmSnapshot, readSwarmStatusSummary } from "../../server/team/swarm-engine";
import { SwarmSnapshotSchema } from "../../shared/team/contracts";

const start = Date.now();
const at = (second: number) => new Date(start + second * 1000).toISOString();
const user = { item: { type: "user_message", text: "go" }, timestamp: at(0) };
const call = (name: string, detail: object, second = 1) => ({
  item: { type: "tool_call", callId: "c", name, status: "running", detail },
  timestamp: at(second),
});
const run = (agent: object, entries: object[]) => summarize({ status: "running", ...agent } as any, entries as any, 9);

test("activity comes from the detail type, not from a provider's tool names", () => {
  const cases: [string, object, string][] = [
    ["Bash", { type: "shell", command: "npm test\n" }, "Run npm test"],
    ["view_file", { type: "read", filePath: "/a/b.ts" }, "Read b.ts"],
    ["x", { type: "search", query: "foo" }, "Search foo"],
    ["TodoWrite", { type: "unknown", input: null, output: null }, "TodoWrite"],
    ["mcp__paseo__paseo_swarm_post_message", { type: "unknown", input: null, output: null }, "Posting to the board"],
    ["paseo_paseo_swarm_status", { type: "unknown", input: null, output: null }, "Reading team status"],
  ];
  for (const [name, detail, expected] of cases) {
    const summary = run({}, [user, call(name, detail)]);
    assert.deepEqual([summary.activity, summary.activityKind, summary.idle, summary.steps], [expected, "tool", false, 9]);
  }
  assert.equal(run({}, [user, { item: { type: "reasoning", text: "**Reading the spec**\n\nhm" }, timestamp: at(1) }]).activity, "Reading the spec");
  assert.equal(run({}, [call("Bash", { type: "shell", command: "old" }), user]).activity, "", "nothing from the turn before");
  const message = { item: { type: "tool_call", callId: "m", name: "agent_message", agentMessage: {}, detail: { type: "plain_text" } }, timestamp: at(1) };
  assert.equal(run({}, [message]).activity, "", "a message from another agent is not something it does");
});

test("background work counts as busy, and a question, an error, and a prompt show", () => {
  const reply = { item: { type: "assistant_message", text: "Done. Should I push it?" }, timestamp: at(2) };
  const idle = run({ status: "idle" }, [user, reply]);
  assert.deepEqual([idle.idle, idle.replied], [true, true]);
  assert.match(idle.replyAsk, /Should I push it\?/);
  const background = run({ status: "idle", backgroundWork: { count: 1 } }, [user, reply]);
  assert.deepEqual([background.idle, background.background], [false, true]);
  assert.deepEqual(run({ status: "idle", lastError: "429 quota" }, [user]).last, { type: "ERROR_MESSAGE", status: "ERROR", error: "429 quota" });
  assert.equal(run({ pendingPermissions: [{}] }, [user]).activity, "Waiting for your permission");
});

test("a swarm of two providers shows live activity, state, and the model in use", async () => {
  const LEAD = "11111111-1111-4111-8111-111111111111";
  const WORKER = "22222222-2222-4222-8222-222222222222";
  const root = mkdtempSync(path.join(tmpdir(), "board-"));
  const swarm = Swarm.create(LEAD, newMember({ conversation_id: LEAD, role: "coordinator", model: "claude/opus" }), root);
  swarm.members.author = newMember({ conversation_id: WORKER, role: "worker", model: "agy/old" });
  swarm.title = "Two providers";
  swarm.saveMembers();
  swarm.append({ agent: COORDINATOR, kind: "brief", text: "@author write it", mentions: ["author"] });
  swarm.append({ agent: "monitor", kind: "stall", text: "@author [stall] #1 is for you", mentions: ["author"] });

  const sessions: Record<string, any> = {
    [LEAD]: { agent: { status: "idle", provider: "claude", model: "opus" }, entries: [user] },
    [WORKER]: { agent: { status: "running", provider: "agy", model: "neon" }, entries: [...Array(20).fill(user), call("run", { type: "shell", command: "make" })] },
  };
  let reads = 0;
  const paseo = {
    agents: {
      ref: (id: string) => ({
        current: () => null,
        refresh: async () => (sessions[id] ? { agent: sessions[id].agent } : null),
        timeline: {
          refetch: async ({ limit, cursor }: { limit: number; cursor?: { seq: number } }) => {
            assert.ok(limit > 0 && limit <= 256);
            if (!cursor) reads++;
            const all = (sessions[id]?.entries ?? []).map((entry: object, seqStart: number) => ({ ...entry, seqStart }));
            const end = cursor?.seq ?? all.length;
            const start = Math.max(0, end - limit);
            return { entries: all.slice(start, end), epoch: "e", startCursor: { epoch: "e", seq: start }, hasOlder: start > 0 };
          },
        },
      }),
    },
  } as any;
  const runtime = new SwarmRuntime(root);
  const resolve = boardResolver(runtime);
  const [target] = await Promise.all([resolve(paseo, WORKER, "live"), resolve(paseo, LEAD, "live")]);
  assert.equal(reads, 2, "simultaneous readers share one read");
  assert.equal(target.swarm?.member, "author");

  const snapshot = SwarmSnapshotSchema.parse(buildSwarmSnapshot(root, LEAD, { viewerMember: "author" }));
  const author = snapshot.members.find((m) => m.name === "author")!;
  assert.deepEqual(
    [snapshot.backend, snapshot.state, author.status, author.activity, author.steps, author.model],
    ["paseo", "running", "working", "Run make", 21, "agy/neon"],
  );
  assert.deepEqual(snapshot.edges.map((edge) => `${edge.from}>${edge.to}`), ["coordinator>author"], "the monitor is no one's peer");

  sessions[WORKER].entries.push(call("run", { type: "read", filePath: "/x/y" }, 3));
  const reader = new ActivityReader();
  await reader.refresh(paseo, runtime.find(LEAD)!, true);
  sessions[WORKER].entries.push(call("run", { type: "shell", command: "make again" }, 4));
  (reader as any).reads.clear();
  await reader.refresh(paseo, runtime.find(LEAD)!, true);
  const later = buildSwarmSnapshot(root, LEAD).members.find((m) => m.name === "author")!;
  assert.deepEqual([later.activity, later.steps], ["Run make again", 23], "counts on from what it knows");

  const mine = runtime.find(LEAD)!;
  mine.info.status = "stopped";
  mine.saveInfo();
  const stopped = readSwarmStatusSummary(root, LEAD);
  assert.deepEqual([stopped.state, stopped.swarmId], ["stopped", LEAD]);
  assert.notEqual(buildSwarmSnapshot(root, LEAD, { viewerMember: "author" }).etag, snapshot.etag);
  assert.equal((await resolve(paseo, "33333333-3333-4333-8333-333333333333")).swarm, null);
});
