import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { BRIEF_HELPER, createBriefStore, type BriefAgent, type BriefPaseo } from "./chat-brief";
import { TITLE_HELPER } from "./titles";

let dir = "";
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "brief-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const prompt = (turnId: string, text: string) => ({ turnId, timestamp: "2026-12-25T09:00:00Z", item: { type: "user_message", text, messageId: `u-${turnId}` } });
const reply = (turnId: string, text: string) => ({ turnId, timestamp: "2026-12-25T09:01:00Z", item: { type: "assistant_message", text, messageId: `a-${turnId}` } });

function fakePaseo(timelines: Record<string, unknown[]>, children: Record<string, string[]> = {}, helperReply = "", hold?: Promise<void>, snapshot: Record<string, unknown> = {}) {
  const created: unknown[] = [];
  const archived: string[] = [];
  const paseo: BriefPaseo = {
    agents: {
      ref: (id) => ({
        timeline: { refetch: async () => ({ entries: timelines[id] ?? [] }) },
        refresh: async () => (timelines[id] ? { agent: { title: id, labels: {}, model: "opus-4", ...snapshot } } : null),
      }),
      list: async ({ filter }) => ({ entries: (children[filter.labels?.["paseo.parent-agent-id"] ?? ""] ?? []).map((id) => ({ agent: { id } })) }),
      create: async (options) => { created.push(options); return { waitForFinish: async () => { await hold; return { status: "idle", error: null, lastMessage: helperReply }; }, archive: async () => { archived.push("helper"); } }; },
    },
    config: { get: async () => ({ config: {} }) },
  };
  return { paseo, created, archived };
}
const agentOf = (id: string, extra: Partial<BriefAgent> = {}): BriefAgent => ({ id, parentAgentId: null, title: id, provider: "claude/opus", background: false, metadata: {}, ...extra });
const storeWith = (paseo: BriefPaseo, helperOn = false) => { const store = createBriefStore({ dir: () => dir, now: () => Date.parse("2026-12-25T10:00:00Z"), helperOn: async () => helperOn, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, trash: async () => ({ ok: false, location: null, message: "no Trash here" }) }); store.use(paseo); return store; };

it("skips background agents and Morphise's helpers, keeps sub-agents, and lists a parent's members", async () => {
  const { paseo } = fakePaseo({ lead: [prompt("t1", "Split the work")], kid: [prompt("t2", "Part one")], hidden: [prompt("t3", "x")], title: [prompt("t4", "x")] }, { lead: ["kid"] });
  const store = storeWith(paseo);
  await store.turnEnded(agentOf("hidden", { background: true }), "t3", "completed");
  await store.turnEnded(agentOf("title", { metadata: { [TITLE_HELPER]: true } }), "t4", "completed");
  await store.turnEnded(agentOf("helper", { metadata: { [BRIEF_HELPER]: true } }), "t5", "completed");
  expect(await readdir(dir).catch(() => [])).toEqual([]);
  await store.turnEnded(agentOf("lead"), "t1", "completed");
  await store.turnStarted(agentOf("kid", { parentAgentId: "lead" }));
  const view = await store.view("lead");
  expect(view.brief?.goal?.text).toBe("Split the work");
  expect(view.members).toEqual([{ agentId: "kid", title: "kid", state: "working", goal: "Part one", needsYou: 0 }]);
});

it("marks a chat waiting on a permission, clears it when answered, and notifies its listeners", async () => {
  const { paseo } = fakePaseo({ chat: [prompt("t1", "deploy")] });
  const store = storeWith(paseo);
  let changes = 0;
  const stop = store.listen("chat", () => changes++);
  await store.turnStarted(agentOf("chat"));
  await store.permissionOpened(agentOf("chat"), { id: "p1", name: "Bash", title: "Run deploy.sh" });
  expect((await store.view("chat")).brief).toMatchObject({ state: "waiting", permissions: [{ id: "p1", title: "Run deploy.sh" }] });
  await store.permissionClosed(agentOf("chat"), "p1");
  expect((await store.view("chat")).brief?.state).toBe("working");
  stop();
  expect(changes).toBe(3);
});

it("keeps dismissals across a rebuild, and archive deletes both files", async () => {
  const { paseo } = fakePaseo({ chat: [prompt("t1", "x"), { turnId: "t1", item: { type: "tool_call", callId: "c1", status: "failed", detail: { type: "shell", command: "npm test", exitCode: 1 } } }] });
  const store = storeWith(paseo);
  await store.turnEnded(agentOf("chat"), "t1", "failed");
  const [failed] = (await store.view("chat")).brief!.failed;
  await store.dismiss("chat", failed!.id);
  await store.rebuildNow("chat");
  expect((await store.view("chat")).brief!.failed).toEqual([]);
  expect((await readdir(dir)).sort()).toEqual(["chat.brief.json", "chat.dismissed.json"]);
  await store.archived("chat");
  expect(await readdir(dir)).toEqual([]);
});

it("makes no model call while the helper is off, and runs it once for a top-level chat when on", async () => {
  const off = fakePaseo({ chat: [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")] });
  await storeWith(off.paseo, false).turnEnded(agentOf("chat"), "t1", "completed");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(off.created).toEqual([]);

  const on = fakePaseo({ chat: [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")], kid: [prompt("t2", "y"), reply("t2", "z?")] }, {}, '{"goal":"Fix X","questions":[{"text":"Merge it?","answers":["Yes","No"]}]}');
  const store = storeWith(on.paseo, true);
  await store.turnEnded(agentOf("kid", { parentAgentId: "chat" }), "t2", "completed");
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(on.created).toHaveLength(1);
  expect(on.created[0]).toMatchObject({ background: true, metadata: { [BRIEF_HELPER]: true }, config: { provider: "claude/opus-4", modeId: "default" } });
  expect(on.archived).toEqual(["helper"]);
  const brief = (await store.view("chat")).brief!;
  expect(brief.goal).toEqual({ text: "Fix X", source: "model" });
  expect(brief.questions.map((question) => question.answers)).toEqual([["Yes", "No"]]);
  // A later rule rebuild keeps the helper's fields.
  await store.permissionOpened(agentOf("chat"), { id: "p", name: "Bash" });
  expect((await store.view("chat")).brief!.questions).toHaveLength(1);
});

it("refuses an id that is not an agent id", async () => {
  const store = storeWith(fakePaseo({}).paseo);
  await expect(store.dismiss("../x", "item")).rejects.toThrow("Not an agent id");
});

const ANSWER = '{"goal":"Fix X","questions":[{"text":"Merge it?","answers":["Yes","No"]}]}';
const settleSoon = () => new Promise((resolve) => setTimeout(resolve, 30));

it("keeps the helper's answer when other rebuilds run while it waits", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  const fake = fakePaseo({ chat: [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")] }, {}, ANSWER, hold);
  const store = storeWith(fake.paseo, true);
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  // A permission prompt and a new turn start while the helper is still thinking.
  await Promise.all([store.permissionOpened(agentOf("chat"), { id: "p1", name: "Bash" }), store.turnStarted(agentOf("chat"))]);
  release();
  await settleSoon();
  await store.permissionClosed(agentOf("chat"), "p1");
  const brief = (await store.view("chat")).brief!;
  expect(brief.questions.map((question) => question.text)).toEqual(["Merge it?"]);
  expect(brief.helperRead).toBe("a-t1");
});

it("drops the helper's questions once a newer reply arrives or the helper is turned off, and never asks twice about one reply", async () => {
  const timeline: unknown[] = [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")];
  const fake = fakePaseo({ chat: timeline }, {}, ANSWER);
  let on = true;
  const store = createBriefStore({ dir: () => dir, now: () => 0, helperOn: async () => on, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, trash: async () => ({ ok: false, location: null, message: "no Trash here" }) });
  store.use(fake.paseo);
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  expect((await store.view("chat")).brief!.questions).toHaveLength(1);
  // A canceled turn with no new reply: the same reply, so no second helper call, and the question stays.
  await store.turnEnded(agentOf("chat"), "t2", "canceled");
  await settleSoon();
  expect(fake.created).toHaveLength(1);
  expect((await store.view("chat")).brief!.questions).toHaveLength(1);
  on = false;
  await store.rebuildNow("chat");
  expect((await store.view("chat")).brief!.questions).toEqual([]);
  on = true;
  timeline.push(prompt("t3", "Yes"), reply("t3", "Merged."));
  await store.permissionOpened(agentOf("chat"), { id: "p", name: "Bash" });
  expect((await store.view("chat")).brief!.questions).toEqual([]);
});

it("clears open prompts when the turn ends, and settles a stored working brief after a restart", async () => {
  const fake = fakePaseo({ chat: [prompt("t1", "deploy")] }, {}, "", undefined, { status: "idle", pendingPermissions: [] });
  const store = storeWith(fake.paseo);
  await store.permissionOpened(agentOf("chat"), { id: "p1", name: "Bash", title: "Run deploy.sh" });
  await store.turnEnded(agentOf("chat"), "t1", "canceled");
  expect((await store.view("chat")).brief).toMatchObject({ state: "done", permissions: [] });
  await store.turnStarted(agentOf("chat"));
  const restarted = storeWith(fake.paseo);
  expect((await restarted.view("chat")).brief?.state).toBe("done");
});

it("writes nothing for an archived chat, even from a rebuild or helper already running", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  const fake = fakePaseo({ chat: [prompt("t1", "Fix X"), reply("t1", "Merge it?")] }, {}, ANSWER, hold);
  const store = storeWith(fake.paseo, true);
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  await store.archived("chat");
  release();
  await settleSoon();
  await store.permissionOpened(agentOf("chat"), { id: "p", name: "Bash" });
  expect(await readdir(dir)).toEqual([]);
});

it("hides secrets in permission titles and in what the helper is sent", async () => {
  const fake = fakePaseo({ chat: [prompt("t1", "use sk-abcdefghijklmnopqrstuvwx"), reply("t1", "token ghp_abcdefghijklmnopqrstuvwxyz12 set. Ok?")] }, {}, ANSWER);
  const store = storeWith(fake.paseo, true);
  await store.permissionOpened(agentOf("chat"), { id: "p", name: "Bash", title: "curl -H 'x-api-key: sk-abcdefghijklmnopqrstuvwx'" });
  expect((await store.view("chat")).brief!.permissions[0]!.title).toContain("[hidden]");
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  const sentPrompt = (fake.created[0] as { prompt: string }).prompt;
  expect(sentPrompt).not.toContain("sk-abcdefghijklmnopqrstuvwx");
  expect(sentPrompt).not.toContain("ghp_abcdefghijklmnopqrstuvwxyz12");
});
