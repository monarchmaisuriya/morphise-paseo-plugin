import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { BRIEF_HELPER, createBriefStore, type BriefAgent, type BriefPaseo } from "./chat-brief";
import { TITLE_HELPER } from "./titles";
import { pagedTimeline } from "../shared/test-paged-timeline";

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
const storeWith = (paseo: BriefPaseo, helperOn = false) => { const store = createBriefStore({ dir: () => dir, now: () => Date.parse("2026-12-25T10:00:00Z"), helperOn: async () => helperOn, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, gitOutput: async () => { throw new Error("no git here"); }, trash: async () => ({ ok: false, location: null, message: "no Trash here" }) }); store.use(paseo); return store; };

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

it("reopening after a missed rewind does not trust a complete cached task list", async () => {
  const timelines: Record<string, unknown[]> = { chat: [prompt("old", "Old request"), { turnId: "old", timestamp: "2026-12-25T09:00:30Z", item: { type: "todo", items: [{ text: "Retired task", status: "in_progress" }] } }] };
  const fake = fakePaseo(timelines);
  const store = storeWith(fake.paseo);
  const leave = store.listen("chat", () => {});
  await store.turnEnded(agentOf("chat"), "old", "completed");
  expect((await store.view("chat")).brief?.steps).toHaveLength(1);
  leave();
  timelines.chat = [prompt("new", "Replacement request")];
  const reopened = await store.view("chat");
  expect(reopened.brief?.steps).toEqual([]);
  expect(reopened.brief?.stepsSource).toBeNull();
  const restarted = storeWith(fake.paseo);
  expect((await restarted.view("chat")).brief?.steps).toEqual([]);
});

it("reset rebuild removes stored plan fallback when a rewind is observed", async () => {
  const timelines: Record<string, unknown[]> = { chat: [prompt("old", "Old request"), { turnId: "old", item: { type: "todo", items: [{ text: "Retired task", status: "pending" }] } }] };
  const fake = fakePaseo(timelines);
  const store = storeWith(fake.paseo);
  await store.turnEnded(agentOf("chat"), "old", "completed");
  await store.view("chat");
  timelines.chat = [prompt("new", "Replacement request")];
  expect((await store.rebuildNow("chat", false, true)).brief?.steps).toEqual([]);
});

it("a hook before first view cannot validate retired tasks from a previous store", async () => {
  const timelines: Record<string, unknown[]> = { chat: [prompt("old", "Old request"), { turnId: "old", item: { type: "todo", items: [{ text: "Retired task", status: "pending" }] } }] };
  const fake = fakePaseo(timelines);
  const first = storeWith(fake.paseo);
  await first.turnEnded(agentOf("chat"), "old", "completed");
  first.stop();
  timelines.chat = [prompt("new", "Replacement request")];
  const restarted = storeWith(fake.paseo);
  await restarted.turnStarted(agentOf("chat"));
  expect((await restarted.view("chat")).brief?.steps).toEqual([]);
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
  const store = createBriefStore({ dir: () => dir, now: () => 0, helperOn: async () => on, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, gitOutput: async () => { throw new Error("no git here"); }, trash: async () => ({ ok: false, location: null, message: "no Trash here" }) });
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

it("clears a question as soon as the chat gets a message after it, and keeps the text to paste and what the chat is for", async () => {
  const timeline: unknown[] = [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")];
  const fake = fakePaseo({ chat: timeline }, {}, '{"goal":"Ship X","questions":[{"text":"Merge it?","answers":["Yes","No"]}],"paste":[{"label":"Slack","text":"X is fixed."}]}');
  const store = storeWith(fake.paseo, true);
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  expect((await store.view("chat")).brief!.questions).toHaveLength(1);
  timeline.push(prompt("t2", "Yes"));
  await store.turnStarted(agentOf("chat"));
  expect((await store.view("chat")).brief).toMatchObject({ questions: [], paste: [{ label: "Slack" }], goal: { text: "Ship X", source: "model" } });
  // A new reply under way: its own questions are not read yet, but what the chat is for stays.
  timeline.push(reply("t2", "Merging."));
  await store.rebuildNow("chat");
  expect((await store.view("chat")).brief).toMatchObject({ questions: [], paste: [], goal: { text: "Ship X", source: "model" } });
  // Stopped before a new reply: still answered, and the helper is not asked again about the old one.
  timeline.pop();
  await store.turnEnded(agentOf("chat"), "t2", "canceled");
  await settleSoon();
  expect((await store.view("chat")).brief!.questions).toEqual([]);
});

it("leaves out a question answered while the helper was still reading the reply", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  const timeline: unknown[] = [prompt("t1", "Fix X"), reply("t1", "Done. Merge it?")];
  const store = storeWith(fakePaseo({ chat: timeline }, {}, ANSWER, hold).paseo, true);
  await store.turnEnded(agentOf("chat"), "t1", "completed");
  await settleSoon();
  timeline.push(prompt("t2", "Yes"));
  await store.turnStarted(agentOf("chat"));
  release();
  await settleSoon();
  expect((await store.view("chat")).brief).toMatchObject({ questions: [], goal: { text: "Fix X", source: "model" }, helperRead: "a-t1" });
});

it("shows the title Paseo has now, not the one of the last rebuild", async () => {
  const snapshot: Record<string, unknown> = { title: "Old name", status: "idle" };
  const store = storeWith(fakePaseo({ chat: [prompt("t1", "Fix X")] }, {}, "", undefined, snapshot).paseo);
  await store.turnEnded(agentOf("chat", { title: "Old name" }), "t1", "completed");
  snapshot.title = "New name";
  expect((await store.view("chat")).brief!.title).toBe("New name");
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

// A chat longer than one read: Paseo gives the last `limit` entries, or those before a cursor, from the start of a turn.
function longChat(turnCount: number) {
  const at = (minute: number) => new Date(Date.parse("2026-12-24T00:00:00Z") + minute * 60_000).toISOString();
  const entries: { turnId: string; timestamp: string; item: unknown }[] = [];
  const add = (index: number) => entries.push(
    { turnId: `t${index}`, timestamp: at(index * 2), item: { type: "user_message", text: `ask ${index}`, messageId: `u${index}` } },
    ...Array.from({ length: 8 }, (_, call) => ({ turnId: `t${index}`, timestamp: at(index * 2), item: { type: "tool_call", callId: `c${index}-${call}`, status: "completed", detail: { type: "read", filePath: `f${call}.ts` } } })),
    { turnId: `t${index}`, timestamp: at(index * 2 + 1), item: { type: "assistant_message", text: `answer ${index}`, messageId: `a${index}` } });
  for (let index = 0; index < turnCount; index++) add(index);
  const reads: string[] = [];
  let fail = false;
  const fake = fakePaseo({ chat: entries }, {}, "", undefined, { status: "idle" });
  const { ref } = fake.paseo.agents;
  fake.paseo.agents.ref = (id) => ({ ...ref(id), timeline: { refetch: async ({ direction, cursor, limit }) => {
    reads.push(direction);
    if (fail && direction === "before") throw new Error("offline");
    const end = direction === "tail" ? entries.length : cursor!.seq;
    let start = Math.max(0, end - limit);
    while (start > 0 && (entries[start]!.item as { type: string }).type !== "user_message") start--;
    return { entries: entries.slice(start, end), hasOlder: start > 0, startCursor: { epoch: "e", seq: start } };
  } } });
  return { paseo: fake.paseo, add, reads, setFail: (value: boolean) => { fail = value; } };
}

it("covers a long chat from its first message, reading the older ones once", async () => {
  const chat = longChat(120);
  const store = storeWith(chat.paseo);
  await store.turnEnded(agentOf("chat"), "t119", "completed");
  await settleSoon();
  const { brief } = await store.view("chat");
  expect(brief).toMatchObject({ whole: true, source: { text: "ask 0" }, goal: { text: "ask 0" } });
  expect(brief!.activity.map((turn) => turn.request)).toEqual(Array.from({ length: 120 }, (_, index) => `ask ${119 - index}`));
  expect(chat.reads.filter((read) => read === "before")).toHaveLength(5);
  // An older turn's reply stays on the daemon until it is opened.
  expect(brief!.activity[100]).toMatchObject({ reply: null, replyKept: true });
  expect(await store.reply("chat", brief!.activity[100]!.at!)).toBe("answer 19");
  chat.add(120);
  await store.turnEnded(agentOf("chat"), "t120", "completed");
  await settleSoon();
  expect((await store.view("chat")).brief).toMatchObject({ whole: true, source: { text: "ask 0" }, activity: { length: 121 } });
  expect(chat.reads.filter((read) => read === "before")).toHaveLength(5);
});

it("reads a chat once when it is opened if its brief is missing or covers only its end, and keeps its state", async () => {
  const chat = longChat(60);
  const never = storeWith(chat.paseo);
  expect((await never.view("chat")).brief).toBeNull();
  await settleSoon();
  expect((await never.view("chat")).brief).toMatchObject({ whole: true, activity: { length: 60 } });

  // As an earlier version stored it: the last turns only, and nothing that says so.
  const path = join(dir, "chat.brief.json");
  const { whole: _whole, ...stored } = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify({ ...stored, state: "failed", stateSince: "2026-12-24T09:00:00Z", activity: stored.activity.slice(0, 10).map(({ request: _request, ...turn }: { request: string }) => turn) }));
  const later = storeWith(chat.paseo);
  await later.view("chat");
  await settleSoon();
  const { brief } = await later.view("chat");
  expect(brief).toMatchObject({ whole: true, state: "failed", stateSince: "2026-12-24T09:00:00Z" });
  expect(brief!.activity.map((turn) => turn.request)).toEqual(Array.from({ length: 60 }, (_, index) => `ask ${59 - index}`));
});

it("shows the latest turns when the older messages cannot be read, and tries again after the next turn", async () => {
  const chat = longChat(60);
  chat.setFail(true);
  const store = storeWith(chat.paseo);
  await store.turnEnded(agentOf("chat"), "t59", "completed");
  await settleSoon();
  await store.view("chat");
  await settleSoon();
  expect((await store.view("chat")).brief).toMatchObject({ whole: false, activity: { length: 20 } });
  expect(chat.reads.filter((read) => read === "before")).toHaveLength(1);
  chat.setFail(false);
  await store.turnEnded(agentOf("chat"), "t59", "completed");
  await settleSoon();
  expect((await store.view("chat")).brief).toMatchObject({ whole: true, activity: { length: 60 } });
});

it("shows a running child before its first brief, excluding background and archived sessions", async () => {
  const { paseo } = fakePaseo({});
  paseo.agents.list = async () => ({ entries: [{ agent: { id: "kid", status: "running", title: "Check" } }, { agent: { id: "hidden", background: true } }, { agent: { id: "old", archivedAt: "now" } }] });
  expect((await storeWith(paseo).view("lead")).members).toEqual([{ agentId: "kid", title: "Check", state: "working", goal: null, needsYou: 0 }]);
});

it("keeps the request, reply and edits of a turn longer than one history page, also far back in the chat", async () => {
  const long = (turn: string, minute: string) => [
    { turnId: turn, timestamp: `2026-12-24T00:${minute}:00Z`, item: { type: "user_message", text: `ask ${turn}`, messageId: `u-${turn}` } },
    ...Array.from({ length: 430 }, (_, index) => ({ turnId: turn, timestamp: `2026-12-24T00:${minute}:00Z`, item: { type: "tool_call", callId: `${turn}-${index}`, status: "completed", detail: { type: "read", filePath: `f${index}.ts` } } })),
    { turnId: turn, timestamp: `2026-12-24T00:${minute}:30Z`, item: { type: "assistant_message", text: `answer ${turn}`, messageId: `a-${turn}` } },
  ];
  const timeline = pagedTimeline([...long("t1", "01"), ...long("t2", "02"), ...long("t3", "03")]);
  const fake = fakePaseo({ chat: [] }, {}, "", undefined, { status: "idle" });
  const { ref } = fake.paseo.agents;
  fake.paseo.agents.ref = (id) => ({ ...ref(id), timeline });
  const store = storeWith(fake.paseo);
  await store.turnEnded(agentOf("chat"), "t3", "completed");
  await settleSoon();
  const { brief } = await store.view("chat");
  expect(brief).toMatchObject({ whole: true, source: { text: "ask t1" } });
  expect(brief!.activity.map(({ request, text }) => [request, text])).toEqual([["ask t3", "answer t3"], ["ask t2", "answer t2"], ["ask t1", "answer t1"]]);
});
