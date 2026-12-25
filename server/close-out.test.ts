import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createBriefStore, type BriefAgent, type BriefDeps, type BriefPaseo } from "./chat-brief";
import { closeOutActions, gitOutput, type OtherChat } from "./close-out";

const run = promisify(execFile);
let dir = "", app = "";
const git = async (cwd: string, ...args: string[]) => (await run("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd })).stdout.trim();
const commit = async (cwd: string, name: string) => { await writeFile(join(cwd, name), name); await git(cwd, "add", name); await git(cwd, "commit", "-qm", name); };
beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), "close-out-")));
  app = join(dir, "app");
  await git(dir, "init", "-q", "--bare", "-b", "main", "origin.git");
  await git(dir, "clone", "-q", "origin.git", "app");
  await git(app, "checkout", "-q", "-b", "main");
  await commit(app, "one");
  await git(app, "push", "-q", "-u", "origin", "main");
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const logged: string[] = [];
const made = (path: string, branch: string | null = null, from: string | null = null) => ({ path, from, branch });
const offered = (created: ReturnType<typeof made>[], more: { cwd?: string; shipped?: boolean; others?: OtherChat[] } = {}) => closeOutActions(created, { cwd: more.cwd ?? app, shipped: more.shipped ?? false }, more.others ?? [], gitOutput, (message) => logged.push(message));
const items = async (...given: Parameters<typeof offered>) => (await offered(...given)).map(({ item }) => item);
const other = (cwd: string, more: Partial<OtherChat> = {}): OtherChat => ({ cwd, running: false, child: false, ...more });
/** origin/main moves on, and the main checkout knows it. */
const ship = async (branch: string) => { await git(app, "push", "-q", "origin", `${branch}:main`); await git(app, "fetch", "-q"); };

it("offers a worktree the chat made, and git removes it without its branch", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  await commit(join(dir, "fix"), "two");
  const [action, ...rest] = await offered([made("../fix", "fix")]);
  expect(rest).toEqual([]);
  expect(action!.item).toEqual({ id: `worktree:${dir}/fix`, kind: "worktree", name: "fix", blocked: null, notes: ["Branch fix stays with 1 commit not in origin/main.", "Files git ignores, such as .env, go with the folder."], running: false });
  await gitOutput(action!.cwd, action!.args, 10_000);
  expect(existsSync(join(dir, "fix"))).toBe(false);
  expect(await git(app, "branch", "--list", "fix")).toContain("fix");
  // Not merged, so neither the branch nor anything else is offered.
  expect(await items([made("../fix", "fix")])).toEqual([]);
});

it("does not remove one that holds work, is locked, is open in another chat, or holds another worktree", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  const fix = join(dir, "fix"), blocked = async (others: OtherChat[] = []) => (await items([made(fix, "fix")], { others }))[0]!.blocked;
  for (const name of ["a", "b", "c", "d"]) await writeFile(join(fix, name), name);
  expect(await blocked()).toBe("It has uncommitted files, and removing the folder deletes them: a, b, c and 1 more.");
  // The check does not rest on ours alone.
  const [action] = await offered([made(fix)]);
  await expect(gitOutput(action!.cwd, action!.args, 10_000)).rejects.toThrow("contains modified or untracked files");
  await git(fix, "clean", "-fdq");
  expect(await blocked()).toBeNull();
  expect(await blocked([other(fix)])).toBe("1 other chat is open in it.");
  expect(await blocked([other(join(fix, "src"), { child: true, running: true }), other(fix)])).toBe("2 other chats are open in it.");
  expect(await blocked([other(fix, { child: true }), other(`${fix}-two`), other(app)])).toBeNull();
  await git(app, "worktree", "lock", fix);
  expect(await blocked()).toBe("Git has it locked.");
  await git(app, "worktree", "unlock", fix);
  await writeFile(join(app, ".git/info/exclude"), "inner\n");
  await git(app, "worktree", "add", "-q", "-b", "inner", join(fix, "inner"));
  expect(await blocked()).toBe("Another worktree is inside it.");
});

it("does not remove a detached one whose commits are on no branch", async () => {
  await git(app, "worktree", "add", "-q", "--detach", "../look");
  expect((await items([made("../look")]))[0]).toMatchObject({ blocked: null, notes: ["Files git ignores, such as .env, go with the folder."] });
  await commit(join(dir, "look"), "two");
  expect((await items([made("../look")]))[0]!.blocked).toMatch(/on no branch/);
});

it("never offers the main checkout, the folder the chat works in, a plain folder, or one git does not know", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  await mkdir(join(dir, "plain")); await mkdir(join(app, "sub"));
  expect(await items([made(app), made(join(app, "sub")), made(join(dir, "plain")), made(join(dir, "never"))])).toEqual([]);
  expect(await items([made(join(dir, "fix"), "fix")], { cwd: join(dir, "fix") })).toEqual([]);
});

it("offers a branch once its worktree is gone and origin's main has it, and no other branch", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  await commit(join(dir, "fix"), "two");
  await ship("fix");
  await git(app, "push", "-q", "origin", "fix");
  expect((await items([made("../fix", "fix")])).map((item) => [item.kind, item.name])).toEqual([["worktree", "fix"], ["forward", "app"]]);
  await git(app, "worktree", "remove", "../fix");
  const [branch] = await offered([made("../fix", "fix", app)]);
  expect(branch!.item).toMatchObject({ kind: "branch", name: "fix", blocked: null, notes: ["origin/main has all its commits. Its copy on origin stays."] });
  // One it did not name when it made the worktree may be someone else's.
  expect((await items([made("../fix", null)])).map((item) => item.kind)).toEqual(["forward"]);
  expect((await items([made("../gone", "main")])).map((item) => item.kind)).toEqual(["forward"]);
  await gitOutput(branch!.cwd, branch!.args, 10_000);
  expect(await git(app, "branch", "--list", "fix")).toBe("");
  expect(await git(app, "branch", "-r", "--list", "origin/fix")).toContain("origin/fix");
});

it("offers to fast-forward a main checkout that is only behind", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  await commit(join(dir, "fix"), "two");
  await ship("fix");
  expect(await items([])).toEqual([]);
  const forward = async (others: OtherChat[] = []) => (await offered([], { shipped: true, others })).find(({ item }) => item.kind === "forward");
  expect((await forward())!.item).toMatchObject({ name: "app", blocked: null, notes: ["Its main is 1 commit behind origin/main, as of the last fetch."] });
  expect((await forward([other(app, { running: true })]))!.item.blocked).toBe("1 other chat is working in it.");
  expect((await forward([other(app), other(join(dir, "fix"), { running: true })]))!.item.blocked).toBeNull();
  // Git keeps a local change it would have to overwrite.
  await writeFile(join(app, "two"), "mine");
  const blockedByGit = (await forward())!;
  await expect(gitOutput(blockedByGit.cwd, blockedByGit.args, 10_000)).rejects.toThrow("would be overwritten");
  await rm(join(app, "two"));
  await gitOutput(blockedByGit.cwd, blockedByGit.args, 10_000);
  expect(existsSync(join(app, "two"))).toBe(true);
  expect(await forward()).toBeUndefined();
});

it("does not fast-forward a checkout with commits of its own or on another branch", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  await commit(join(dir, "fix"), "two");
  await ship("fix");
  await git(app, "checkout", "-q", "-b", "side");
  expect(await items([], { shipped: true })).toEqual([]);
  await git(app, "checkout", "-q", "main");
  await commit(app, "three");
  expect(await items([], { shipped: true })).toEqual([]);
});

// ---- Through the store: from the chat's own command to the press ----

const agent: BriefAgent = { id: "chat", parentAgentId: null, title: "chat", provider: "claude", background: false, metadata: {} };
const shell = (command: string) => ({ turnId: "t1", item: { type: "tool_call", callId: command, name: "Bash", status: "completed", detail: { type: "shell", command, output: "", exitCode: 0 } } });
function storeOf(deps: Partial<BriefDeps> = {}, chats: { id: string; cwd: string; status: string }[][] = [[]]) {
  const user = { turnId: "t1", item: { type: "user_message", text: "go", messageId: "u1" } };
  const paseo = { agents: {
    ref: () => ({ timeline: { refetch: async () => ({ entries: [user, shell("git worktree add -q -b fix ../fix")] }) }, refresh: async () => ({ agent: { title: "chat", labels: {}, cwd: app, status: "idle" } }) }),
    list: async ({ filter, page }: { filter: { labels?: unknown }; page: { cursor?: string } }) => { const at = Number(page.cursor ?? 0); return filter.labels ? { entries: [] } : { entries: chats[at]!.map((entry) => ({ agent: entry })), pageInfo: { hasMore: at < chats.length - 1, nextCursor: String(at + 1) } }; },
  }, config: { get: async () => ({ config: {} }) } } as unknown as BriefPaseo;
  const store = createBriefStore({ dir: () => join(dir, "briefs"), now: Date.now, helperOn: async () => false, log: () => {}, gh: async () => { throw new Error("no gh here"); }, git: async () => null, gitOutput, trash: async () => ({ ok: false, location: null, message: "no Trash here" }), ...deps });
  store.use(paseo);
  return store;
}

it("does an item by its id, looked at again first, and tells the panel", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  const store = storeOf();
  await store.turnEnded(agent, "t1", "completed");
  const [item] = await store.closeOut("chat");
  expect(item).toMatchObject({ kind: "worktree", name: "fix" });
  await expect(store.runCloseOut("chat", `worktree:${app}`)).rejects.toThrow("no longer offered");
  await writeFile(join(dir, "fix/new"), "x");
  await expect(store.runCloseOut("chat", item!.id)).rejects.toThrow("uncommitted files");
  await rm(join(dir, "fix/new"));
  let told = 0;
  store.listen("chat", () => told++);
  // Pressed in two windows at once, it runs once.
  expect(await Promise.all([store.runCloseOut("chat", item!.id), store.runCloseOut("chat", item!.id)])).toEqual([{ done: true }, { done: true }]);
  expect(told).toBe(1);
  expect(existsSync(join(dir, "fix"))).toBe(false);
  expect((await store.closeOut("chat")).map((entry) => entry.kind)).toEqual(["branch"]);
  await store.dismiss("chat", (await store.closeOut("chat"))[0]!.id);
  expect(await store.closeOut("chat")).toEqual([]);
});

it("offers nothing while the chat works, and sees chats on every page of Paseo's list", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  const store = storeOf({}, [[{ id: "chat", cwd: join(dir, "fix"), status: "idle" }], [{ id: "late", cwd: join(dir, "fix"), status: "idle" }]]);
  await store.turnStarted(agent);
  expect(await store.closeOut("chat")).toEqual([]);
  await store.turnEnded(agent, "t1", "completed");
  expect((await store.closeOut("chat"))[0]!.blocked).toBe("1 other chat is open in it.");
});

it("says why the last try failed, and shows one that is still running", async () => {
  await git(app, "worktree", "add", "-q", "-b", "fix", "../fix");
  let finish: (error?: Error) => void = () => {}, started = () => {};
  const removing = new Promise<void>((resolve) => { started = resolve; });
  const store = storeOf({ gitOutput: (cwd, args, timeout) => (args[1] === "remove" ? new Promise((resolve, reject) => { finish = (error) => (error ? reject(error) : resolve("")); started(); }) : gitOutput(cwd, args, timeout)) });
  await store.turnEnded(agent, "t1", "completed");
  const id = (await store.closeOut("chat"))[0]!.id;
  const pressed = store.runCloseOut("chat", id);
  pressed.catch(() => {});
  await removing;
  expect(await store.closeOut("chat")).toMatchObject([{ id, running: true }]);
  finish(new Error("Directory not empty"));
  await expect(pressed).rejects.toThrow("Directory not empty");
  expect((await store.closeOut("chat"))[0]).toMatchObject({ id, running: false, notes: ["The last try failed: Directory not empty", "Branch fix stays; origin/main has all its commits.", "Files git ignores, such as .env, go with the folder."] });
});
