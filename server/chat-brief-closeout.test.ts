import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createBriefStore, type BriefAgent, type BriefDeps, type BriefPaseo } from "./chat-brief";

let dir = "", cwd = "";
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "brief-")); cwd = await realpath(await mkdtemp(join(tmpdir(), "work-"))); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); await rm(cwd, { recursive: true, force: true }); });

const agent: BriefAgent = { id: "chat", parentAgentId: null, title: "chat", provider: "claude", background: false, metadata: {} };
const user = { turnId: "t1", item: { type: "user_message", text: "go", messageId: "u1" } };
const answer = (id: string) => ({ turnId: "t1", item: { type: "assistant_message", text: "Which one?", messageId: id } });
const wrote = (path: string) => ({ turnId: "t1", item: { type: "tool_call", callId: path, status: "completed", detail: { type: "write", filePath: path, content: "x" } } });
function setup(entries: unknown[], extra: Partial<BriefDeps> = {}, helperReply = "", list: BriefPaseo["agents"]["list"] = async () => ({ entries: [] })) {
  const paseo = { agents: {
    ref: () => ({ timeline: { refetch: async () => ({ entries }) }, refresh: async () => ({ agent: { title: "chat", labels: {}, cwd } }) }),
    list,
    create: async () => ({ waitForFinish: async () => ({ status: "idle", error: null, lastMessage: helperReply }), archive: async () => {} }),
  }, config: { get: async () => ({ config: {} }) } } as unknown as BriefPaseo;
  const store = createBriefStore({ dir: () => dir, now: Date.now, helperOn: async () => !!helperReply, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, gitOutput: async () => { throw new Error("no git here"); }, trash: async () => ({ ok: false, location: null, message: "no Trash here" }), ...extra });
  store.use(paseo);
  return store;
}

it("moves only a plan file it offers to the Trash, by its id", async () => {
  await mkdir(join(cwd, "docs"));
  const mine = join(cwd, "docs/x_plan.md"), gone = join(cwd, "docs/gone_plan.md");
  await writeFile(mine, "x");
  const binned: string[] = [];
  const store = setup([user, wrote(mine), wrote(gone)], { git: async () => 128, trash: async (path) => { binned.push(path); await rm(path); return { ok: true, location: null, message: null }; } });
  await store.turnEnded(agent, "t1", "completed");
  expect((await store.view("chat")).brief!.files.map((file) => file.name)).toEqual(["x_plan.md"]);
  await expect(store.trashFile("chat", `file:${gone}`)).rejects.toThrow("no longer");
  await expect(store.trashFile("chat", "file:/etc/plan.md")).rejects.toThrow("no longer");
  await store.trashFile("chat", `file:${mine}`, (await store.view("chat")).brief!.files[0]!.identity);
  expect(binned).toEqual([mine]);
  expect((await store.view("chat")).brief!.files).toEqual([]);
});

it("says why a file could not be moved, and keeps offering it", async () => {
  const mine = join(cwd, "x_plan.md");
  await writeFile(mine, "x");
  const store = setup([user, wrote(mine)], { git: async () => 128, trash: async () => ({ ok: false, location: null, message: "It sits on another volume." }) });
  await store.turnEnded(agent, "t1", "completed");
  await expect(store.trashFile("chat", `file:${mine}`, (await store.view("chat")).brief!.files[0]!.identity)).rejects.toThrow("another volume");
  expect((await store.view("chat")).brief!.files).toHaveLength(1);
});

it("gives the sidebar a chat's question or ready text, and says when it changes", async () => {
  const entries = [user, answer("a1")];
  const reply = JSON.stringify({ questions: [{ text: "Which one?", answers: [] }], paste: [{ label: "RCA", text: "draft" }] });
  const store = setup(entries, {}, reply);
  let changed = 0;
  store.listenLines(() => changed++);
  await store.turnEnded(agent, "t1", "completed");
  await expect.poll(() => changed).toBe(1);
  expect(await store.lines()).toEqual([{ agentId: "chat", kind: "question", text: "Which one?" }]);
  const { brief } = await store.view("chat");
  await store.dismiss("chat", brief!.questions[0]!.id);
  expect(await store.lines()).toEqual([{ agentId: "chat", kind: "paste", text: "RCA" }]);
  await store.archived("chat");
  expect(await store.lines()).toEqual([]);
  expect(changed).toBe(3);
});

it("reads the lines of chats stored before a restart, and gives none while the helper is off", async () => {
  const reply = JSON.stringify({ questions: [{ text: "Which one?" }] });
  const first = setup([user, answer("a1")], {}, reply);
  await first.turnEnded(agent, "t1", "completed");
  await expect.poll(async () => (await first.lines()).length).toBe(1);
  expect(await setup([user, answer("a1")], {}, reply).lines()).toHaveLength(1);
  expect(await setup([user, answer("a1")]).lines()).toEqual([]);
});

it("shows the brief first and the pull request's status when GitHub answers", async () => {
  const printed = { turnId: "t1", item: { type: "tool_call", callId: "c", status: "completed", detail: { type: "shell", command: "gh pr create", output: "https://github.com/acme/web/pull/4", exitCode: 0 } } };
  const store = setup([user, printed], { gh: async () => JSON.stringify({ number: 4, url: "https://github.com/acme/web/pull/4", title: "x", state: "OPEN", statusCheckRollup: [] }) });
  await store.turnEnded(agent, "t1", "completed");
  let changes = 0;
  store.listen("chat", () => changes++);
  expect((await store.view("chat")).brief!.prs[0]!.status).toBeNull();
  await expect.poll(() => changes).toBe(1);
  expect((await store.view("chat")).brief!.prs[0]!.status?.state).toBe("open");
});

it("offers and moves no file while the chat works again", async () => {
  const mine = join(cwd, "x_plan.md");
  await writeFile(mine, "x");
  let asked = 0;
  const binned: string[] = [];
  const store = setup([user, wrote(mine)], { git: async () => { asked++; return 1; }, trash: async (path) => { binned.push(path); return { ok: true, location: null, message: null }; } });
  await store.turnStarted(agent);
  expect((await store.view("chat")).brief!.files).toEqual([]);
  await expect(store.trashFile("chat", `file:${mine}`)).rejects.toThrow("no longer");
  expect([asked, binned]).toEqual([0, []]);
  await store.turnEnded(agent, "t1", "completed");
  expect((await store.view("chat")).brief!.files).toHaveLength(1);
});

it("refuses a different plan file after review", async () => {
  const mine = join(cwd, "x_plan.md");
  await writeFile(mine, "x");
  const store = setup([user, wrote(mine)], { git: async () => 128 });
  await store.turnEnded(agent, "t1", "completed");
  const file = (await store.view("chat")).brief!.files[0]!;
  await writeFile(mine, "changed");
  await expect(store.trashFile("chat", file.id, file.identity)).rejects.toThrow("file changed");
});

it("withholds cleanup when child status fails or a background child on the next page is active", async () => {
  const mine = join(cwd, "x_plan.md");
  await writeFile(mine, "x");
  let failed = true;
  const store = setup([user, wrote(mine)], { git: async () => 128 }, "", async ({ page }) => {
    if (failed) throw new Error("offline");
    return page?.cursor ? { entries: [{ agent: { id: "second", status: "running", background: true } }] }
      : { entries: [], pageInfo: { hasMore: true, nextCursor: "next" } };
  });
  await store.turnEnded(agent, "t1", "completed");
  expect((await store.view("chat")).cleanupBlocked).toBe(true);
  failed = false;
  expect((await store.view("chat")).brief!.files).toEqual([]);
});
