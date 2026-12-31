import { existsSync, lstatSync, readlinkSync } from "node:fs";
import { mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// Each test drives real git (clones, fetches, resets), which runs slower under the full suite.
vi.setConfig({ testTimeout: 30_000 });
import { checkMemberName, isCloneUrl, memberNameFrom } from "../shared/independent-projects";
import { cliProjectRegistrar, createIndependentProjects, runGit } from "./independent-projects";

const COMMIT = ["-c", "user.name=Synthetic Test", "-c", "user.email=test@example.invalid"];

async function upstream(name: string) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), `morphise-ip-${name}-`)));
  await runGit(dir, ["init", "-q", "-b", "main"]);
  await writeFile(join(dir, "README.md"), `${name}\n`);
  await runGit(dir, ["add", "README.md"]);
  await runGit(dir, [...COMMIT, "commit", "-q", "-m", "Synthetic initial commit"]);
  return dir;
}

async function setup() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "morphise-ip-root-")));
  const registered: string[] = [];
  const projects = createIndependentProjects({ root: () => root, registerProject: async (anchor) => { registered.push(anchor); return null; } });
  return { root, projects, registered };
}

async function project(members: number) {
  const env = await setup();
  const created = await env.projects.create("Checkout");
  if (!created.ok) throw new Error(created.error);
  const sources: string[] = [];
  for (let index = 0; index < members; index++) {
    const source = await upstream(`repo${index}`);
    sources.push(source);
    // One member by file URL (cloned), the rest by path (the user's own checkout).
    const added = await env.projects.addMember(created.id, index === 0 ? `file://${source}` : source, `repo${index}`);
    if (!added.ok) throw new Error(added.error);
  }
  const anchor = join(env.root, created.id, "anchor");
  return { ...env, id: created.id, anchor, sources };
}

const branchOff = (anchor: string, path: string, slug: string, branch = slug) => ({ repoRoot: anchor, sourceCheckout: anchor, branch, slug, path, kind: "branch-off" as const, baseRef: "main", untrusted: false });

describe("independent project checks", () => {
  it("accepts clone URLs and safe member names only", () => {
    expect(["https://github.com/a/b.git", "ssh://git@host/a/b", "git@github.com:a/b.git", "file:///tmp/x"].every(isCloneUrl)).toBe(true);
    expect(["/tmp/x", "-u", "ext::sh -c x", "https://a b", ""].some(isCloneUrl)).toBe(false);
    expect(checkMemberName("api")).toBeNull();
    for (const bad of ["..", ".", "A", "a/b", "", "-x", "x".repeat(41)]) expect(checkMemberName(bad)).not.toBeNull();
    expect(memberNameFrom("git@github.com:acme/Web-App.git")).toBe("web-app");
    expect(memberNameFrom("/Users/me/code/infra/")).toBe("infra");
  });
});

describe("independent projects", () => {
  it("creates an anchor repository Paseo registers, and lists members from its manifest", async () => {
    const { projects, registered, anchor, id } = await project(2);
    expect(registered).toEqual([anchor]);
    const [listed] = await projects.list([{ projectId: "prj_1", projectRootPath: anchor }]);
    expect(listed).toMatchObject({ id, name: "Checkout", projectId: "prj_1", members: [{ name: "repo0", kind: "url" }, { name: "repo1", kind: "path" }] });
    expect(await projects.addMember(id, "/nowhere/at/all")).toMatchObject({ ok: false });
    expect(await projects.addMember(id, listed!.members[1]!.source, "repo1")).toEqual({ ok: false, error: "repo1 is already in this project" });
    expect(await projects.addMember(id, `file://${listed!.members[1]!.source}`)).toMatchObject({ ok: true });
    expect((await projects.list([]))[0]!.members.map((member) => member.name)).toEqual(["repo0", "repo1", listed!.members[1]!.source.split("/").pop()!.toLowerCase()]);
    // A path under the home folder may be written with "~", as the Add project dialog shows it.
    const { homedir } = await import("node:os");
    const underHome = await realpath(await mkdtemp(join(homedir(), "morphise-ip-home-")));
    try {
      await runGit(underHome, ["init", "-q", "-b", "main"]);
      expect(await projects.addMember(id, `~/${underHome.slice(homedir().length + 1)}`, "home-repo")).toEqual({ ok: true, skipped: [] });
      expect((await projects.list([]))[0]!.members.find((member) => member.name === "home-repo")!.source).toBe(underHome);
    } finally {
      const { rm } = await import("node:fs/promises");
      await rm(underHome, { recursive: true, force: true });
    }
  });

  it("removes the project folder when Paseo refuses to register it", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "morphise-ip-root-")));
    const projects = createIndependentProjects({ root: () => root, registerProject: async () => "daemon unavailable" });
    expect(await projects.create("Checkout")).toEqual({ ok: false, error: "daemon unavailable" });
    expect(await projects.list([])).toEqual([]);
  });

  it("declines every repository that is not an anchor, without touching it", async () => {
    const { projects } = await setup();
    const other = await upstream("other");
    expect(await projects.createWorktree(branchOff(other, join(other, "..", "wt"), "wt"))).toBeUndefined();
    expect(await projects.removeWorktree({ repoRoot: other, path: join(other, "x"), branch: null, reason: "archive", force: false, untrusted: false })).toBeUndefined();
    expect(await projects.restoreWorktree({ repoRoot: other, path: join(other, "x"), target: { type: "branch", branch: "b" }, baseRef: null, untrusted: false })).toBeUndefined();
    expect(await projects.createWorktree(branchOff("/does/not/exist", "/tmp/nope", "nope"))).toBeUndefined();
  });

  it("creates one worktree per member on the task branch, linked inside the anchor worktree, and never edits the user's checkout", async () => {
    const { projects, anchor, root, id, sources } = await project(2);
    const path = join(root, "wt-fix");
    expect(await projects.createWorktree(branchOff(anchor, path, "fix-promo"))).toEqual({ type: "created", path });
    expect(await projects.workspaceRepositories(anchor, path)).toEqual({ branch: "fix-promo", directories: [join(await realpath(path), "repo0"), join(await realpath(path), "repo1")] });
    expect((await runGit(path, ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("fix-promo");
    for (const [index, name] of ["repo0", "repo1"].entries()) {
      const member = join(path, name);
      // A real folder inside the workspace (Paseo's file explorer and links refuse a link leading out), and a standalone clone
      // (Paseo refuses to archive a worktree holding a linked worktree).
      expect(lstatSync(member).isDirectory()).toBe(true);
      expect(lstatSync(join(member, ".git")).isDirectory()).toBe(true);
      expect((await runGit(member, ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("fix-promo");
      expect((await runGit(member, ["for-each-ref", "--format=%(refname)", "refs/heads"])).trim()).toBe("refs/heads/fix-promo");
      expect(await readFile(join(member, "README.md"), "utf8")).toBe(`${name}\n`);
      // Pushes go to the member's own origin: the upstream for a cloned member, the user's checkout when it has no origin.
      expect((await runGit(member, ["remote", "get-url", "origin"])).trim()).toBe(index === 0 ? `file://${sources[0]}` : sources[1]);
    }
    expect(existsSync(join(root, id, "tasks", "fix-promo", "repo0"))).toBe(false);
    expect((await runGit(path, ["status", "--porcelain", "--untracked-files=all"])).trim()).toBe("");
    expect((await runGit(sources[1]!, ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("main");
    expect((await runGit(sources[1]!, ["status", "--porcelain"])).trim()).toBe("");
    expect(JSON.parse(await readFile(join(root, id, "tasks", "fix-promo", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0", "repo1"]);
  });

  it("stops before making anything when a member already has the branch, and undoes a partial task", async () => {
    const { projects, anchor, root, id, sources } = await project(2);
    await runGit(sources[1]!, ["branch", "taken"]);
    await expect(projects.createWorktree(branchOff(anchor, join(root, "wt-taken"), "taken"))).rejects.toThrow("repo1 already has a branch named taken");
    expect(existsSync(join(root, "wt-taken"))).toBe(false);
    // A member that fails during creation (its source vanished) leaves nothing behind.
    await runGit(sources[1]!, ["branch", "-D", "taken"]);
    const broken = join(sources[1]!, ".git");
    await runGit(sources[1]!, ["config", "core.bare", "false"]);
    const { rename } = await import("node:fs/promises");
    await rename(broken, `${broken}-moved`);
    await expect(projects.createWorktree(branchOff(anchor, join(root, "wt-broken"), "broken"))).rejects.toThrow();
    await rename(`${broken}-moved`, broken);
    expect(existsSync(join(root, "wt-broken"))).toBe(false);
    expect(existsSync(join(root, id, "tasks", "broken"))).toBe(false);
    expect((await runGit(anchor, ["branch", "--list", "broken"])).trim()).toBe("");
    expect((await runGit(join(root, id, "repos", "repo0"), ["branch", "--list", "broken"])).trim()).toBe("");
  });

  it("refuses checkouts of existing branches and pull requests", async () => {
    const { projects, anchor, root } = await project(1);
    await expect(projects.createWorktree({ repoRoot: anchor, sourceCheckout: anchor, branch: "x", slug: "x", path: join(root, "x"), kind: "checkout-branch", untrusted: false })).rejects.toThrow("Independent projects create new branches only");
  });

  it("keeps a task whose member has uncommitted changes, removes a clean one, keeps branches, and restores it", async () => {
    const { projects, anchor, root, id } = await project(2);
    const path = join(root, "wt-task");
    await projects.createWorktree(branchOff(anchor, path, "task"));
    await writeFile(join(path, "repo1", "draft.txt"), "unsaved\n");
    const remove = (force: boolean) => projects.removeWorktree({ repoRoot: anchor, path, branch: "task", reason: "archive", force, untrusted: false });
    await expect(remove(false)).rejects.toThrow("repo1 has uncommitted changes, so the task was kept");
    expect(existsSync(join(path, "repo1", "draft.txt"))).toBe(true);
    await runGit(join(path, "repo1"), ["add", "draft.txt"]);
    await runGit(join(path, "repo1"), [...COMMIT, "commit", "-q", "-m", "Draft"]);
    expect(await remove(false)).toEqual({ type: "removed" });
    expect(existsSync(path)).toBe(false);
    expect(existsSync(join(root, id, "tasks", "task", "repo1"))).toBe(false);
    expect((await runGit(anchor, ["branch", "--list", "task"])).trim()).toContain("task");
    expect(await projects.restoreWorktree({ repoRoot: anchor, path, target: { type: "branch", branch: "task" }, baseRef: null, untrusted: false })).toEqual({ type: "restored", path });
    expect(await readFile(join(path, "repo1", "draft.txt"), "utf8")).toBe("unsaved\n");
    expect((await runGit(join(path, "repo0"), ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("task");
  });

  it("adds a new member to open workspaces on their branch, and skips one where the folder name is taken", async () => {
    const { projects, anchor, root, id } = await project(1);
    const open = join(root, "wt-open"), crowded = join(root, "wt-crowded");
    await projects.createWorktree(branchOff(anchor, open, "open-task"));
    await projects.createWorktree(branchOff(anchor, crowded, "crowded-task"));
    await writeFile(join(crowded, "extra"), "taken\n");
    const extra = await upstream("extra");
    const added = await projects.addMember(id, extra, "extra");
    expect(added).toEqual({ ok: true, skipped: ["crowded-task"] });
    expect((await runGit(join(open, "extra"), ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("open-task");
    expect(await readFile(join(open, "extra", "README.md"), "utf8")).toBe("extra\n");
    expect(JSON.parse(await readFile(join(root, id, "tasks", "open-task", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0", "extra"]);
    expect(JSON.parse(await readFile(join(root, id, "tasks", "crowded-task", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0"]);
    // The user's checkout is not touched: still on main, with the task's branch added for the clone to start from.
    expect((await runGit(extra, ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("main");
    expect((await runGit(open, ["status", "--porcelain"])).trim()).toBe("");
    // A workspace made afterwards gets it as any member.
    const later = join(root, "wt-later");
    await projects.createWorktree(branchOff(anchor, later, "later"));
    expect(existsSync(join(later, "extra", "README.md"))).toBe(true);
  });

  it("catches open workspaces up with the project's members when the daemon starts", async () => {
    const { projects, anchor, root, id } = await project(1);
    const open = join(root, "wt-behind");
    await projects.createWorktree(branchOff(anchor, open, "behind"));
    // A member added before members reached open tasks: in the project's list, missing from the task.
    const late = await upstream("late");
    const manifestPath = join(anchor, "morphise-project.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    await writeFile(manifestPath, JSON.stringify({ ...manifest, members: [...manifest.members, { name: "late", kind: "path", source: late }] }));
    expect(existsSync(join(open, "late"))).toBe(false);
    await projects.migrateAll();
    expect((await runGit(join(open, "late"), ["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe("behind");
    expect(JSON.parse(await readFile(join(root, id, "tasks", "behind", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0", "late"]);
    // Nothing left to add: a second start changes nothing.
    await projects.migrateAll();
    expect(JSON.parse(await readFile(join(root, id, "tasks", "behind", "task.json"), "utf8")).members.length).toBe(2);
  });

  it("takes a removed member out of open workspaces, saving its branch, and keeps it where there is uncommitted work", async () => {
    const { projects, anchor, root, id, sources } = await project(2);
    const clean = join(root, "wt-clean"), busy = join(root, "wt-busy");
    await projects.createWorktree(branchOff(anchor, clean, "clean-task"));
    await projects.createWorktree(branchOff(anchor, busy, "busy-task"));
    await writeFile(join(clean, "repo1", "done.txt"), "committed\n");
    await runGit(join(clean, "repo1"), ["add", "done.txt"]);
    await runGit(join(clean, "repo1"), [...COMMIT, "commit", "-q", "-m", "Work in the clean task"]);
    await writeFile(join(busy, "repo1", "draft.txt"), "unsaved\n");
    expect(await projects.removeMember(id, "repo1")).toEqual({ ok: true, kept: ["busy-task"] });
    expect(existsSync(join(clean, "repo1"))).toBe(false);
    expect(await readFile(join(busy, "repo1", "draft.txt"), "utf8")).toBe("unsaved\n");
    // The clean task's commit went back to the repository on its branch.
    expect((await runGit(sources[1]!, ["log", "-1", "--format=%s", "clean-task"])).trim()).toBe("Work in the clean task");
    expect(JSON.parse(await readFile(join(root, id, "tasks", "clean-task", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0"]);
    expect(JSON.parse(await readFile(join(root, id, "tasks", "busy-task", "task.json"), "utf8")).members.map((member: { name: string }) => member.name)).toEqual(["repo0", "repo1"]);
    expect((await runGit(clean, ["status", "--porcelain"])).trim()).toBe("");
    // Archiving the busy task later still handles its kept folder.
    await runGit(join(busy, "repo1"), ["add", "draft.txt"]);
    await runGit(join(busy, "repo1"), [...COMMIT, "commit", "-q", "-m", "Draft"]);
    expect(await projects.removeWorktree({ repoRoot: anchor, path: busy, branch: "busy-task", reason: "archive", force: false, untrusted: false })).toEqual({ type: "removed" });
  });

  it("keeps hiding what a member's repository hides through its own .git/info/exclude", async () => {
    const { projects, anchor, root, sources } = await project(2);
    await writeFile(join(sources[1]!, ".git", "info", "exclude"), "local.yml\n");
    const path = join(root, "wt-exclude");
    await projects.createWorktree(branchOff(anchor, path, "exclude"));
    await writeFile(join(path, "repo1", "local.yml"), "x\n");
    expect((await runGit(join(path, "repo1"), ["status", "--porcelain"])).trim()).toBe("");
    // A workspace converted before this was copied gets it when the daemon starts.
    await writeFile(join(path, "repo1", ".git", "info", "exclude"), "");
    expect((await runGit(join(path, "repo1"), ["status", "--porcelain"])).trim()).toBe("?? local.yml");
    await projects.migrateAll();
    expect((await runGit(join(path, "repo1"), ["status", "--porcelain"])).trim()).toBe("");
  });

  it("saves each member's commits back to its repository when the task is archived", async () => {
    const { projects, anchor, root, sources } = await project(2);
    const path = join(root, "wt-save");
    await projects.createWorktree(branchOff(anchor, path, "save"));
    await writeFile(join(path, "repo1", "work.txt"), "work\n");
    await runGit(join(path, "repo1"), ["add", "work.txt"]);
    await runGit(join(path, "repo1"), [...COMMIT, "commit", "-q", "-m", "Work"]);
    expect(await projects.removeWorktree({ repoRoot: anchor, path, branch: "save", reason: "archive", force: false, untrusted: false })).toEqual({ type: "removed" });
    expect((await runGit(sources[1]!, ["log", "-1", "--format=%s", "save"])).trim()).toBe("Work");
  });

  it("turns a task made with linked worktrees into folders inside the workspace, keeping uncommitted and ignored files", async () => {
    const { projects, anchor, root, id, sources } = await project(2);
    // The earlier layout, built by hand: a linked worktree under the task record and a link to it inside the anchor worktree.
    const path = join(root, "wt-old");
    await runGit(anchor, ["worktree", "add", "-q", "-b", "old", "--", path, "main"]);
    const { mkdir, symlink } = await import("node:fs/promises");
    const oldPlace = join(root, id, "tasks", "old", "repo1");
    await mkdir(join(root, id, "tasks", "old"), { recursive: true });
    await runGit(sources[1]!, ["worktree", "add", "-q", "-b", "old", "--", oldPlace, "main"]);
    await symlink(oldPlace, join(path, "repo1"), "dir");
    await writeFile(join(root, id, "tasks", "old", "task.json"), JSON.stringify({ anchorPath: path, branch: "old", slug: "old", members: [{ name: "repo1", repo: sources[1], path: oldPlace, base: "refs/heads/main" }] }));
    await writeFile(join(oldPlace, "README.md"), "edited\n");
    await writeFile(join(oldPlace, ".gitignore"), "secret.env\n");
    await writeFile(join(oldPlace, "secret.env"), "x\n");
    await projects.migrateAll();
    const member = join(path, "repo1");
    expect(lstatSync(member).isDirectory()).toBe(true);
    expect(lstatSync(join(member, ".git")).isDirectory()).toBe(true);
    expect((await runGit(member, ["status", "--porcelain"])).trim().split("\n").sort()).toEqual(["?? .gitignore", "M README.md"]);
    expect(await readFile(join(member, "secret.env"), "utf8")).toBe("x\n");
    expect(readlinkSync(oldPlace)).toBe(member);
    expect((await runGit(sources[1]!, ["worktree", "list", "--porcelain"])).match(/^worktree /gm)).toHaveLength(1);
    expect(JSON.parse(await readFile(join(root, id, "tasks", "old", "task.json"), "utf8")).members[0].path).toBe(member);
    // Archiving it afterwards works like any task.
    await projects.removeWorktree({ repoRoot: anchor, path, branch: "old", reason: "archive", force: true, untrusted: false });
    expect(existsSync(path)).toBe(false);
    expect(existsSync(oldPlace)).toBe(false);
  });

  it("reports a missing task record instead of removing anything", async () => {
    const { projects, anchor, root } = await project(1);
    await expect(projects.removeWorktree({ repoRoot: anchor, path: join(root, "unknown"), branch: null, reason: "archive", force: false, untrusted: false })).rejects.toThrow("Morphise has no record of the task");
  });

  it("removes a member from open and new tasks, and deletes its clone once nothing uses it", async () => {
    const { projects, anchor, root, id } = await project(1);
    const open = join(root, "wt-open");
    await projects.createWorktree(branchOff(anchor, open, "open"));
    expect(await projects.removeMember(id, "repo0")).toEqual({ ok: true, kept: [] });
    expect(existsSync(join(open, "repo0"))).toBe(false);
    expect(existsSync(join(root, id, "repos", "repo0"))).toBe(false);
    const path = join(root, "wt-new");
    await projects.createWorktree(branchOff(anchor, path, "new"));
    expect(existsSync(join(path, "repo0"))).toBe(false);
  });
});

it("registers the anchor with paseo project create and names it, never through a shell", async () => {
  const calls: (readonly string[])[] = [];
  const ok = (stdout: string) => ({ code: 0, stdout, stderr: "", timedOut: false });
  const register = cliProjectRegistrar({ run: async (_cli, args) => { calls.push(args); return ok(args[1] === "create" ? '{"projectId":"prj_abc"}' : "{}"); }, cli: () => "/bin/paseo", home: "/h" });
  expect(await register("/a/anchor", "Checkout; rm -rf x")).toBeNull();
  expect(calls).toEqual([["project", "create", "/a/anchor", "--json", "--home", "/h"], ["project", "rename", "prj_abc", "Checkout; rm -rf x", "--json", "--home", "/h"]]);
  const failing = cliProjectRegistrar({ run: async () => ({ code: 1, stdout: "", stderr: "no daemon", timedOut: false }), cli: () => "/bin/paseo", home: undefined });
  expect(await failing("/a", "X")).toBe("no daemon");
  expect(await cliProjectRegistrar({ run: async () => ok("{}"), cli: () => "/bin/paseo", home: undefined })("/a", "X")).toBe("Paseo did not return the new project's id");
  expect(await cliProjectRegistrar({ run: async () => ok(""), cli: () => null, home: undefined })("/a", "X")).toBe("The paseo command was not found on the daemon's machine");
});

describe("independent project safety", () => {
  it("a forced archive removes members with uncommitted changes, as Paseo does for its own worktrees", async () => {
    const { projects, anchor, root } = await project(1);
    const path = join(root, "wt-forced");
    await projects.createWorktree(branchOff(anchor, path, "forced"));
    await writeFile(join(path, "repo0", "draft.txt"), "unsaved\n");
    expect(await projects.removeWorktree({ repoRoot: anchor, path, branch: "forced", reason: "archive", force: true, untrusted: false })).toEqual({ type: "removed" });
    expect(existsSync(path)).toBe(false);
  });

  it("undoes a task, branches included, when Paseo stops waiting, so a retry with the same name works", async () => {
    const { projects, anchor, root, id } = await project(2);
    const controller = new AbortController();
    controller.abort();
    await expect(projects.createWorktree(branchOff(anchor, join(root, "wt-cancel"), "cancel"), controller.signal)).rejects.toThrow();
    expect(existsSync(join(root, "wt-cancel"))).toBe(false);
    expect(existsSync(join(root, id, "tasks", "cancel"))).toBe(false);
    expect((await runGit(anchor, ["branch", "--list", "cancel"])).trim()).toBe("");
    expect(await projects.createWorktree(branchOff(anchor, join(root, "wt-cancel"), "cancel"))).toEqual({ type: "created", path: join(root, "wt-cancel") });
  });

  it("refuses restore targets it cannot rebuild members for, instead of letting Paseo restore the folder alone", async () => {
    const { projects, anchor, root } = await project(1);
    for (const target of [{ type: "commit" as const, commit: "abc" }, { type: "from-base" as const, branch: "restored/x", baseRef: "main" }]) {
      await expect(projects.restoreWorktree({ repoRoot: anchor, path: join(root, "wt"), target, baseRef: null, untrusted: false })).rejects.toThrow("Independent projects restore a task from its branch only");
    }
  });

  it("treats the anchor and folders inside it as the project itself, and nothing else", async () => {
    const { projects, anchor, root, sources } = await project(1);
    expect(await projects.insideAnchor(anchor)).toBe(true);
    expect(await projects.insideAnchor(join(anchor, ".git"))).toBe(true);
    expect(await projects.insideAnchor(sources[0]!)).toBe(false);
    expect(await projects.insideAnchor(root)).toBe(false);
    expect(await projects.insideAnchor("/does/not/exist")).toBe(false);
  });
});
