import { execFile } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, copyFile, lstat, mkdir, readdir, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, sep } from "node:path";
import type { PluginServerContext, PluginWorktreeCreateInput, PluginWorktreeRemoveRequest, PluginWorktreeRestoreRequest } from "@getpaseo/plugin/server";
import { addIndependentMember, checkMemberName, checkProjectName, createIndependentProject, type IndependentMember, type IndependentProject, isCloneUrl, listIndependentProjects, memberNameFrom, removeIndependentMember } from "../shared/independent-projects";
import { findCli, isExecutable, spawnCli, type CliRunner } from "./agent-actions";

// Independent projects (docs/2026-12-11-1825_independent-projects_plan.md). Each project lives in one folder:
//   <id>/anchor/            a Git repository Paseo knows as the project; morphise-project.json lists the members
//   <id>/repos/<member>/    a bare clone, for members added by URL
//   <id>/tasks/<slug>/      one task's record, task.json
// Paseo asks Morphise's worktree manager for every worktree it creates. Morphise declines everything that is not an anchor;
// for an anchor it creates the anchor worktree where Paseo asked and, inside it, one clone per member on the same branch.
// Real folders, not links: Paseo's file explorer, file links and search refuse a link that leads outside the workspace.
// Clones, not linked worktrees: Paseo refuses to archive a worktree that contains a linked worktree. Each clone shares its
// source's objects (hard links), pushes to the source's own remote, and hands its branch back to the source when archived.

const MANIFEST = "morphise-project.json";
const TASK = "task.json";
const FETCH_MS = 45_000;
const CLONE_MS = 25_000;
const GIT_MS = 30_000;
const COMMITTER = ["-c", "user.name=Morphise", "-c", "user.email=morphise@localhost"];
const PROJECT_ID = /^[a-f0-9]{12}$/;

export const independentProjectsRoot = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "independent-projects");

type Manifest = { name: string; members: IndependentMember[] };
type TaskMember = { name: string; repo: string; path: string; base: string };
type Task = { anchorPath: string; branch: string; slug: string; members: TaskMember[] };

export function runGit(cwd: string, args: readonly string[], timeout = GIT_MS, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => execFile("git", [...args], { cwd, timeout, signal, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", LC_ALL: "C" } }, (error, stdout, stderr) => (error ? reject(new Error(stderr.trim() || error.message)) : resolve(stdout))));
}

async function writeAtomic(file: string, text: string) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, text, { flag: "wx", mode: 0o600 });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The project id when `path` is (a link to) an anchor under `base`; null for every other path, and for a path that does not exist. */
export async function independentAnchorId(base: string, path: string): Promise<string | null> {
  if (!existsSync(base)) return null;
  let real: string, realRoot: string;
  try {
    [real, realRoot] = await Promise.all([realpath(path), realpath(base)]);
  } catch {
    return null;
  }
  if (!real.startsWith(realRoot + sep)) return null;
  const [id, last, ...rest] = real.slice(realRoot.length + 1).split(sep);
  return id && PROJECT_ID.test(id) && last === "anchor" && rest.length === 0 ? id : null;
}

export function createIndependentProjects({ root, registerProject }: { root: () => string; registerProject(anchor: string, name: string): Promise<string | null> }) {
  // One edit at a time per project, so two clients adding members never lose one.
  const queues = new Map<string, Promise<unknown>>();
  function serial<T>(id: string, action: () => Promise<T>): Promise<T> {
    const next = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(action);
    queues.set(id, next);
    void next.finally(() => { if (queues.get(id) === next) queues.delete(id); }).catch(() => {});
    return next;
  }

  const projectDir = (id: string) => join(root(), id);
  const anchorOf = (id: string) => join(projectDir(id), "anchor");

  async function readManifest(id: string): Promise<Manifest> {
    return JSON.parse(await readFile(join(anchorOf(id), MANIFEST), "utf8")) as Manifest;
  }

  async function saveManifest(id: string, manifest: Manifest, subject: string) {
    const anchor = anchorOf(id);
    await writeAtomic(join(anchor, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    await runGit(anchor, ["add", "--", MANIFEST]);
    await runGit(anchor, [...COMMITTER, "commit", "-q", "-m", subject]);
  }

  async function ids(): Promise<string[]> {
    if (!existsSync(root())) return [];
    return (await readdir(root(), { withFileTypes: true })).filter((entry) => entry.isDirectory() && PROJECT_ID.test(entry.name)).map((entry) => entry.name);
  }

  const anchorId = (path: string) => independentAnchorId(root(), path);

  async function list(paseoProjects: readonly { projectId: string; projectRootPath: string }[]): Promise<IndependentProject[]> {
    const roots = await Promise.all(paseoProjects.map(async (project) => ({ projectId: project.projectId, path: await realpath(project.projectRootPath).catch(() => project.projectRootPath) })));
    const projects = await Promise.all((await ids()).map(async (id) => {
      const manifest = await readManifest(id).catch(() => null);
      if (!manifest) return null;
      const anchor = await realpath(anchorOf(id)).catch(() => anchorOf(id));
      return { id, name: manifest.name, anchor, projectId: roots.find((item) => item.path === anchor)?.projectId ?? null, members: manifest.members };
    }));
    return projects.filter((project): project is IndependentProject => project !== null).sort((left, right) => left.name.localeCompare(right.name));
  }

  async function create(name: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    const problem = checkProjectName(name);
    if (problem) return { ok: false, error: problem };
    const id = randomBytes(6).toString("hex");
    const anchor = anchorOf(id);
    try {
      await mkdir(anchor, { recursive: true, mode: 0o700 });
      await runGit(anchor, ["init", "-q", "-b", "main"]);
      await saveManifest(id, { name: name.trim(), members: [] }, `Create ${name.trim()}`);
      const failure = await registerProject(anchor, name.trim());
      if (failure) throw new Error(failure);
      console.log(`[morphise] independent project ${id} created`);
      return { ok: true, id };
    } catch (error) {
      await rm(projectDir(id), { recursive: true, force: true });
      return { ok: false, error: message(error) };
    }
  }

  async function addMember(id: string, source: string, requestedName?: string) {
    if (!PROJECT_ID.test(id) || !existsSync(anchorOf(id))) return { ok: false as const, error: "This independent project no longer exists" };
    return serial(id, async () => {
      const manifest = await readManifest(id);
      const trimmed = source.trim();
      const kind: IndependentMember["kind"] = isCloneUrl(trimmed) ? "url" : "path";
      // "~" and "~/x" mean the home folder, as the Add project dialog shows paths.
      const local = trimmed === "~" ? homedir() : trimmed.startsWith("~/") ? join(homedir(), trimmed.slice(2)) : trimmed;
      const name = requestedName?.trim() || memberNameFrom(trimmed);
      const problem = checkMemberName(name) ?? (name === MANIFEST ? "That name is used by the project file" : null) ?? (manifest.members.some((item) => item.name === name) ? `${name} is already in this project` : null);
      if (problem) return { ok: false as const, error: problem };
      const clone = join(projectDir(id), "repos", name);
      try {
        if (kind === "url") {
          await mkdir(join(projectDir(id), "repos"), { recursive: true, mode: 0o700 });
          // Cloned beside its final place and renamed in, so a clone stopped by the time limit leaves nothing half-built.
          // Commits and trees only; a worktree downloads the files it checks out.
          const partial = `${clone}.${randomUUID()}.partial`;
          try {
            await runGit(projectDir(id), ["clone", "-q", "--bare", "--filter=blob:none", "--", trimmed, partial], CLONE_MS).catch((error: unknown) => {
              throw new Error(/timed out|SIGTERM|killed/i.test(message(error)) ? "Cloning took too long. Clone it on this host and add it by path instead." : message(error));
            });
            await runGit(partial, ["config", "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*"]);
            await runGit(partial, ["fetch", "-q", "origin"], CLONE_MS);
            const head = (await runGit(partial, ["symbolic-ref", "--short", "HEAD"])).trim();
            await runGit(partial, ["symbolic-ref", "refs/remotes/origin/HEAD", `refs/remotes/origin/${head}`]);
            await rm(clone, { recursive: true, force: true });
            await rename(partial, clone);
          } finally {
            await rm(partial, { recursive: true, force: true });
          }
        } else {
          if (!isAbsolute(local)) return { ok: false as const, error: "Enter a Git URL, or the full path of a repository on this machine" };
          const top = (await runGit(local, ["rev-parse", "--show-toplevel"]).catch(() => "")).trim();
          if (!top) return { ok: false as const, error: `${trimmed} is not a Git repository` };
        }
        const member: IndependentMember = { name, kind, source: kind === "url" ? trimmed : (await realpath(local)) };
        await saveManifest(id, { ...manifest, members: [...manifest.members, member] }, `Add ${name}`);
        // The member folders inside each task's anchor worktree are never anchor changes.
        await appendFile(join(anchorOf(id), ".git", "info", "exclude"), `/${name}\n`);
        const skipped = await serial(`task:${id}`, () => addToTasks(id, member));
        return { ok: true as const, skipped };
      } catch (error) {
        if (kind === "url") await rm(clone, { recursive: true, force: true });
        return { ok: false as const, error: message(error) };
      }
    });
  }

  async function removeMember(id: string, name: string) {
    if (!PROJECT_ID.test(id) || !existsSync(anchorOf(id))) return { ok: false as const, error: "This independent project no longer exists" };
    return serial(id, async () => {
      const manifest = await readManifest(id);
      if (!manifest.members.some((item) => item.name === name)) return { ok: false as const, error: `${name} is not in this project` };
      await saveManifest(id, { ...manifest, members: manifest.members.filter((item) => item.name !== name) }, `Remove ${name}`);
      const kept = await serial(`task:${id}`, () => removeFromTasks(id, name));
      // A task that kept its folder (uncommitted work) still needs the project's clone until it is archived.
      const inUse = (await tasks(id)).some((task) => task.members.some((item) => item.name === name));
      if (!inUse) await rm(join(projectDir(id), "repos", name), { recursive: true, force: true });
      return { ok: true as const, kept };
    });
  }

  // Where a member's worktrees come from: its bare clone, or the user's repository (whose checkout is never changed).
  const repoOf = (id: string, member: IndependentMember) => (member.kind === "url" ? join(projectDir(id), "repos", member.name) : member.source);

  async function baseOf(repo: string): Promise<string> {
    const output = await runGit(repo, ["for-each-ref", "--format=%(refname)%09%(symref)", "--", "refs/remotes/origin/HEAD", "refs/remotes/origin/main", "refs/remotes/origin/master", "refs/heads/main", "refs/heads/master"]);
    const refs = new Map(output.split("\n").filter(Boolean).map((line) => line.split("\t") as [string, string]));
    const pointed = refs.get("refs/remotes/origin/HEAD");
    const base = (pointed && refs.has(pointed) ? pointed : null) ?? ["refs/remotes/origin/main", "refs/remotes/origin/master", "refs/heads/main", "refs/heads/master"].find((ref) => refs.has(ref)) ?? null;
    if (base) return base;
    return (await runGit(repo, ["rev-parse", "--verify", "HEAD^{commit}"])).trim();
  }

  async function hasOrigin(repo: string) {
    return (await runGit(repo, ["remote"])).split("\n").map((line) => line.trim()).includes("origin");
  }

  async function tasks(id: string): Promise<Task[]> {
    const folder = join(projectDir(id), "tasks");
    if (!existsSync(folder)) return [];
    const entries = await readdir(folder, { withFileTypes: true });
    const read = await Promise.all(entries.filter((entry) => entry.isDirectory()).map((entry) => readFile(join(folder, entry.name, TASK), "utf8").then((text) => JSON.parse(text) as Task).catch(() => null)));
    return read.filter((task): task is Task => task !== null);
  }

  async function taskAt(id: string, anchorPath: string) {
    const wanted = await realpath(anchorPath).catch(() => anchorPath);
    return (await tasks(id)).find((task) => task.anchorPath === anchorPath || task.anchorPath === wanted) ?? null;
  }

  // Undo stack for one creation: each step that succeeded adds its undo; a failure runs them newest first.
  async function withRollback<T>(work: (undo: (step: () => Promise<unknown>) => void) => Promise<T>): Promise<T> {
    const undos: (() => Promise<unknown>)[] = [];
    try {
      return await work((step) => undos.push(step));
    } catch (error) {
      for (const step of undos.reverse()) await step().catch((reason: unknown) => console.warn(`[morphise] independent project rollback: ${message(reason)}`));
      throw error;
    }
  }

  async function addWorktree(repo: string, path: string, branch: string, start: string | null, undo: (step: () => Promise<unknown>) => void, signal?: AbortSignal) {
    await runGit(repo, start === null ? ["worktree", "add", "-q", "--", path, branch] : ["worktree", "add", "-q", "-b", branch, "--", path, start], GIT_MS, signal);
    undo(async () => {
      await runGit(repo, ["worktree", "remove", "--force", "--", path]).catch(() => rm(path, { recursive: true, force: true }));
      if (start !== null) await runGit(repo, ["branch", "-D", "--", branch]);
    });
  }

  /**
   * A standalone clone of `repo` at `path`, on `branch` (which `repo` already has), with no other local branch. Its origin is the
   * repo's own origin, so pushes go straight there; its remote-tracking branches are the repo's; a partial clone stays partial.
   */
  async function cloneMember(repo: string, path: string, branch: string, undo: (step: () => Promise<unknown>) => void, signal?: AbortSignal) {
    await mkdir(path, { recursive: false });
    undo(() => rm(path, { recursive: true, force: true }));
    await runGit(path, ["clone", "-q", "--bare", "--local", "--no-tags", "--", repo, ".git"], GIT_MS, signal);
    await configureClone(repo, path);
    await runGit(path, ["fetch", "-q", "--no-tags", repo, "+refs/remotes/origin/*:refs/remotes/origin/*"], GIT_MS, signal).catch(() => "");
    await runGit(path, ["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
    await dropOtherBranches(path, branch);
    await runGit(path, ["reset", "-q", "--hard"], FETCH_MS, signal);
  }

  async function configureClone(repo: string, path: string) {
    await runGit(path, ["config", "core.bare", "false"]);
    const local = (key: string) => runGit(repo, ["config", "--local", "--get", key]).then((value) => value.trim() || null, () => null);
    const origin = await local("remote.origin.url");
    await runGit(path, ["remote", "set-url", "origin", origin ?? repo]);
    await runGit(path, ["config", "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*"]);
    for (const ref of (await runGit(path, ["for-each-ref", "--format=%(refname)", "refs/remotes"])).split("\n").filter(Boolean)) await runGit(path, ["update-ref", "-d", ref]);
    if ((await local("remote.origin.promisor")) === "true") {
      await runGit(path, ["config", "core.repositoryformatversion", "1"]);
      await runGit(path, ["config", "remote.origin.promisor", "true"]);
      await runGit(path, ["config", "remote.origin.partialclonefilter", (await local("remote.origin.partialclonefilter")) ?? "blob:none"]);
    }
    await copyExcludes(repo, path);
    // The repo's own identity and hooks apply in its clone too.
    for (const key of ["user.name", "user.email"]) { const value = await local(key); if (value) await runGit(path, ["config", key, value]); }
    const hooks = (await local("core.hooksPath")) ?? (await runGit(repo, ["rev-parse", "--path-format=absolute", "--git-path", "hooks"]).then((value) => value.trim(), () => null));
    if (hooks) await runGit(path, ["config", "core.hooksPath", hooks]);
  }

  /** The files the repo hides through its own .git/info/exclude stay hidden in its clone (a linked worktree shared that file). */
  async function copyExcludes(repo: string, path: string) {
    const source = (await runGit(repo, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).catch(() => "")).trim();
    const text = source ? await readFile(join(source, "info", "exclude"), "utf8").catch(() => null) : null;
    if (text === null) return;
    await mkdir(join(path, ".git", "info"), { recursive: true });
    await writeFile(join(path, ".git", "info", "exclude"), text);
  }

  async function dropOtherBranches(path: string, branch: string) {
    for (const ref of (await runGit(path, ["for-each-ref", "--format=%(refname)", "refs/heads"])).split("\n").filter(Boolean)) if (ref !== `refs/heads/${branch}`) await runGit(path, ["update-ref", "-d", ref]);
  }

  /** The clone's task branch, copied back into the repo it came from, so archiving a task never loses a commit. */
  async function handBack(member: TaskMember, branch: string) {
    await runGit(member.repo, ["fetch", "-q", "--no-tags", member.path, `+refs/heads/${branch}:refs/heads/${branch}`], GIT_MS);
  }

  /**
   * A task made before members were clones has, for each member, a linked worktree under its record folder and a link to it inside the
   * anchor worktree. Each one becomes a clone in place (uncommitted and ignored files kept) and moves into the anchor worktree; a link at
   * its old place keeps paths that tools wrote down (a virtualenv's scripts, for example) working.
   */
  async function migrateTask(id: string, task: Task): Promise<Task> {
    let changed = false;
    const members: TaskMember[] = [];
    for (const member of task.members) {
      const inside = join(task.anchorPath, member.name);
      const linked = member.path !== inside && (await lstat(inside).catch(() => null))?.isSymbolicLink() && (await lstat(join(member.path, ".git")).catch(() => null))?.isFile();
      if (!linked) {
        if (member.path === inside && (await lstat(join(inside, ".git")).catch(() => null))?.isDirectory()) await copyExcludes(member.repo, inside).catch(() => {});
        members.push(member);
        continue;
      }
      const admin = (await runGit(member.path, ["rev-parse", "--absolute-git-dir"])).trim();
      const head = (await runGit(member.path, ["symbolic-ref", "--short", "HEAD"]).catch(() => task.branch)).trim();
      const fresh = join(member.path, `.git.${randomUUID()}.partial`);
      try {
        await runGit(member.path, ["clone", "-q", "--bare", "--local", "--no-tags", "--", member.repo, fresh], GIT_MS);
        await copyFile(join(admin, "index"), join(fresh, "index")).catch(() => {});
        await rm(join(member.path, ".git"));
        await rename(fresh, join(member.path, ".git"));
      } finally {
        await rm(fresh, { recursive: true, force: true });
      }
      await configureClone(member.repo, member.path);
      await runGit(member.path, ["fetch", "-q", "--no-tags", member.repo, "+refs/remotes/origin/*:refs/remotes/origin/*"]).catch(() => "");
      await runGit(member.path, ["symbolic-ref", "HEAD", `refs/heads/${head}`]);
      await dropOtherBranches(member.path, head);
      await rm(admin, { recursive: true, force: true });
      await runGit(member.repo, ["worktree", "prune"]).catch(() => "");
      await rm(inside);
      await rename(member.path, inside);
      await symlink(inside, member.path, "dir");
      members.push({ ...member, path: inside });
      changed = true;
      console.log(`[morphise] independent project ${id} task ${task.slug}: ${member.name} is now a folder inside the workspace`);
    }
    if (!changed) return task;
    const next = { ...task, members };
    await writeAtomic(join(projectDir(id), "tasks", task.slug, TASK), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }

  async function migrateAll() {
    for (const id of await ids()) {
      for (const task of await tasks(id)) {
        if (!existsSync(task.anchorPath)) continue;
        await serial(`task:${id}`, () => migrateTask(id, task)).catch((error: unknown) => console.warn(`[morphise] independent project ${id} task ${task.slug} was left as it was: ${message(error)}`));
      }
      // Open tasks catch up with the project: a member added while they couldn't get it (or before members reached open tasks) is added now.
      const manifest = await readManifest(id).catch(() => null);
      for (const member of manifest?.members ?? []) await serial(`task:${id}`, () => addToTasks(id, member)).catch((error: unknown) => console.warn(`[morphise] independent project ${id}: ${member.name} was not added to open tasks: ${message(error)}`));
    }
  }

  async function saveTask(id: string, task: Task) {
    await writeAtomic(join(projectDir(id), "tasks", task.slug, TASK), `${JSON.stringify(task, null, 2)}\n`);
  }

  /**
   * A member added to the project goes into every open task too: a clone on the task's branch, branched from the member's default
   * branch, at the same place a new task would put it. A task whose folder is gone (archived elsewhere), or where the member's
   * folder name is taken or the branch already exists in its repository, is left as it was; those tasks' names come back.
   */
  async function addToTasks(id: string, member: IndependentMember): Promise<string[]> {
    const repo = repoOf(id, member);
    const skipped: string[] = [];
    const missing = (await tasks(id)).filter((task) => existsSync(task.anchorPath) && !task.members.some((item) => item.name === member.name));
    if (!missing.length) return skipped;
    if (await hasOrigin(repo).catch(() => false)) await runGit(repo, ["fetch", "-q", "origin"], FETCH_MS).catch(() => "");
    for (const task of missing) {
      const path = join(task.anchorPath, member.name);
      try {
        if (existsSync(path)) throw new Error(`${path} already exists`);
        if (await runGit(repo, ["show-ref", "--verify", "--quiet", `refs/heads/${task.branch}`]).then(() => true, () => false)) throw new Error(`${member.name} already has a branch named ${task.branch}`);
        const base = await baseOf(repo);
        await withRollback(async (undo) => {
          await runGit(repo, ["branch", "--no-track", "--", task.branch, base]);
          undo(() => runGit(repo, ["branch", "-D", "--", task.branch]));
          await cloneMember(repo, path, task.branch, undo);
          await saveTask(id, { ...task, members: [...task.members, { name: member.name, repo, path, base }] });
        });
        console.log(`[morphise] independent project ${id} task ${task.slug}: added ${member.name}`);
      } catch (error) {
        skipped.push(task.slug);
        console.warn(`[morphise] independent project ${id} task ${task.slug}: ${member.name} was not added: ${message(error)}`);
      }
    }
    return skipped;
  }

  /**
   * A member removed from the project leaves every open task where its folder has nothing uncommitted: its branch goes back to the
   * repository it came from (so no commit is lost), then the folder is deleted. A task with uncommitted work in it keeps the folder
   * until it is archived; those tasks' names come back.
   */
  async function removeFromTasks(id: string, name: string): Promise<string[]> {
    const kept: string[] = [];
    for (const task of await tasks(id)) {
      const member = task.members.find((item) => item.name === name);
      if (!member) continue;
      try {
        if (existsSync(member.path)) {
          const status = await runGit(member.path, ["status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"]);
          if (status.trim()) throw new Error("it has uncommitted changes");
          await handBack(member, task.branch);
          await rm(member.path, { recursive: true, force: true });
        }
        await saveTask(id, { ...task, members: task.members.filter((item) => item.name !== name) });
        console.log(`[morphise] independent project ${id} task ${task.slug}: removed ${name}`);
      } catch (error) {
        kept.push(task.slug);
        console.warn(`[morphise] independent project ${id} task ${task.slug}: kept ${name}: ${message(error)}`);
      }
    }
    return kept;
  }

  async function createWorktree(request: PluginWorktreeCreateInput, signal?: AbortSignal) {
    const id = await anchorId(request.repoRoot);
    if (!id) return undefined;
    if (request.kind !== "branch-off") throw new Error("Independent projects create new branches only");
    // One task operation at a time per project: two at once would contend for the same Git locks in each member.
    return serial(`task:${id}`, () => createTask(id, request, signal));
  }

  async function createTask(id: string, request: PluginWorktreeCreateInput & { kind: "branch-off" }, signal?: AbortSignal) {
    const manifest = await readManifest(id);
    const taskDir = join(projectDir(id), "tasks", request.slug);
    if (existsSync(taskDir)) throw new Error(`A task named ${request.slug} already exists in ${manifest.name}`);
    const branch = request.branch;
    const members = manifest.members.map((member) => ({ member, repo: repoOf(id, member) }));
    // Every member is brought up to date first; one that cannot be stops the task before anything is made.
    await Promise.all(members.map(async ({ member, repo }) => {
      try {
        if (await hasOrigin(repo)) await runGit(repo, ["fetch", "-q", "origin"], FETCH_MS, signal);
      } catch (error) {
        throw new Error(`Could not update ${member.name}: ${message(error)}`);
      }
    }));
    const planned: TaskMember[] = [];
    for (const { member, repo } of members) {
      const exists = await runGit(repo, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).then(() => true, () => false);
      if (exists) throw new Error(`${member.name} already has a branch named ${branch}`);
      planned.push({ name: member.name, repo, path: join(request.path, member.name), base: await baseOf(repo) });
    }
    return withRollback(async (undo) => {
      await mkdir(taskDir, { recursive: true, mode: 0o700 });
      undo(() => rm(taskDir, { recursive: true, force: true }));
      await addWorktree(request.repoRoot, request.path, branch, request.startPoint ?? request.baseRef, undo, signal);
      for (const member of planned) {
        try {
          await runGit(member.repo, ["branch", "--no-track", "--", branch, member.base]);
          undo(() => runGit(member.repo, ["branch", "-D", "--", branch]));
          await cloneMember(member.repo, member.path, branch, undo, signal);
        } catch (error) {
          throw new Error(`Could not create the ${member.name} folder: ${message(error)}`);
        }
      }
      const task: Task = { anchorPath: request.path, branch, slug: request.slug, members: planned };
      // Paseo gave up waiting: undo everything, so no worktree is left that nothing owns.
      signal?.throwIfAborted();
      await writeAtomic(join(taskDir, TASK), `${JSON.stringify(task, null, 2)}\n`);
      console.log(`[morphise] independent project ${id} task ${request.slug} created with ${planned.length} members`);
      return { type: "created" as const, path: request.path };
    });
  }

  async function removeWorktree(request: PluginWorktreeRemoveRequest) {
    const id = request.repoRoot ? await anchorId(request.repoRoot) : null;
    if (!id) return undefined;
    return serial(`task:${id}`, () => removeTask(id, request));
  }

  async function removeTask(id: string, request: PluginWorktreeRemoveRequest) {
    const recorded = await taskAt(id, request.path);
    if (!recorded) throw new Error(`Morphise has no record of the task at ${request.path}, so its member worktrees were left in place`);
    const task = await migrateTask(id, recorded);
    // Paseo already refused an anchor with uncommitted changes; the members get the same rule.
    if (!request.force) {
      for (const member of task.members) {
        if (!existsSync(member.path)) continue;
        const status = await runGit(member.path, ["status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"]);
        if (status.trim()) throw new Error(`${member.name} has uncommitted changes, so the task was kept`);
      }
    }
    // Without force, git itself refuses a member that changed after the check; the members already removed are then put
    // back on their branch, so the task is whole again and nothing was lost.
    for (const member of task.members) {
      if (!existsSync(member.path)) continue;
      await handBack(member, task.branch).catch((error: unknown) => {
        throw new Error(`${member.name}'s branch could not be saved back to its repository, so the task was kept: ${message(error)}`);
      });
    }
    for (const member of task.members) {
      await rm(member.path, { recursive: true, force: true });
      // The link a task made before members were clones left at the member's old place.
      const old = join(projectDir(id), "tasks", task.slug, member.name);
      if ((await lstat(old).catch(() => null))?.isSymbolicLink()) await rm(old, { force: true });
    }
    await runGit(request.repoRoot!, ["worktree", "remove", "--force", "--", request.path]);
    console.log(`[morphise] independent project ${id} task ${task.slug} archived`);
    return { type: "removed" as const };
  }

  async function restoreWorktree(request: PluginWorktreeRestoreRequest) {
    const id = await anchorId(request.repoRoot);
    if (!id) return undefined;
    // Never undefined for an anchor: Paseo would then restore the anchor alone, silently, without its members.
    if (request.target.type !== "branch") throw new Error("Independent projects restore a task from its branch only");
    return serial(`task:${id}`, () => restoreTask(id, request as PluginWorktreeRestoreRequest & { target: { type: "branch"; branch: string } }));
  }

  async function restoreTask(id: string, request: PluginWorktreeRestoreRequest & { target: { type: "branch"; branch: string } }) {
    const task = await taskAt(id, request.path);
    if (!task) throw new Error(`Morphise has no record of the task at ${request.path}`);
    const branch = request.target.branch;
    return withRollback(async (undo) => {
      await addWorktree(request.repoRoot, request.path, branch, null, undo);
      const members = task.members.map((member) => ({ ...member, path: join(request.path, member.name) }));
      for (const member of members) {
        if (existsSync(member.path)) continue;
        try {
          await cloneMember(member.repo, member.path, task.branch, undo);
        } catch (error) {
          throw new Error(`Could not restore the ${member.name} folder: ${message(error)}`);
        }
      }
      await writeAtomic(join(projectDir(id), "tasks", task.slug, TASK), `${JSON.stringify({ ...task, anchorPath: request.path, members }, null, 2)}\n`);
      console.log(`[morphise] independent project ${id} task ${task.slug} restored`);
      return { type: "restored" as const, path: request.path };
    });
  }

  /** True when `path` is an anchor or a folder inside one: running an agent there would edit the project itself. */
  async function insideAnchor(path: string) {
    const base = root();
    if (!existsSync(base)) return false;
    const [real, realRoot] = await Promise.all([realpath(path).catch(() => null), realpath(base)]);
    if (!real || !real.startsWith(realRoot + sep)) return false;
    const [id, folder] = real.slice(realRoot.length + 1).split(sep);
    return !!id && PROJECT_ID.test(id) && folder === "anchor";
  }

  async function workspaceRepositories(projectRoot: string, directory: string) {
    const id = await anchorId(projectRoot);
    const task = id ? await taskAt(id, directory) : null;
    if (!task) return null;
    const workspacePath = await realpath(directory);
    const directories = await Promise.all(task.members.map(async ({ name }) => {
      if (checkMemberName(name)) return null;
      const member = join(workspacePath, name);
      return await realpath(member).catch(() => null) === member && existsSync(join(member, ".git")) ? member : null;
    }));
    return { branch: task.branch, directories: directories.filter((member): member is string => member !== null) };
  }

  return { list, create, addMember, removeMember, anchorId, insideAnchor, createWorktree, removeWorktree, restoreWorktree, tasks, ids, migrateAll, workspaceRepositories };
}

export type IndependentProjects = ReturnType<typeof createIndependentProjects>;

const withHome = (args: string[], home: string | undefined) => (home ? [...args, "--home", home] : args);

export function cliProjectRegistrar({ run, cli, home }: { run: CliRunner; cli: () => string | null; home: string | undefined }) {
  return async (anchor: string, name: string): Promise<string | null> => {
    const path = cli();
    if (!path) return "The paseo command was not found on the daemon's machine";
    const outcome = await run(path, withHome(["project", "create", anchor, "--json"], home), 20_000);
    if (outcome.timedOut) return "Paseo took too long to add the project";
    if (outcome.code !== 0) return outcome.stderr.trim() || outcome.stdout.trim() || `paseo project create exited with code ${outcome.code}`;
    // Paseo names a project after its folder, which is "anchor" for every independent project.
    const projectId = (JSON.parse(outcome.stdout) as { projectId?: unknown }).projectId;
    if (typeof projectId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(projectId)) return "Paseo did not return the new project's id";
    const renamed = await run(path, withHome(["project", "rename", projectId, name, "--json"], home), 20_000);
    return renamed.code === 0 ? null : renamed.stderr.trim() || renamed.stdout.trim() || `paseo project rename exited with code ${renamed.code}`;
  };
}

export function registerIndependentProjects(server: PluginServerContext, projects = createIndependentProjects({ root: independentProjectsRoot, registerProject: cliProjectRegistrar({ run: spawnCli, cli: () => findCli(process.env, isExecutable), home: process.env.PASEO_HOME || undefined }) })) {
  const listFor = async (paseo: { projects: { list(): Promise<{ projects: readonly { projectId: string; projectRootPath: string }[] }> } }) => projects.list((await paseo.projects.list()).projects);
  const found = async (paseo: Parameters<typeof listFor>[0], id: string) => (await listFor(paseo)).find((project) => project.id === id)!;
  // The worktree manager and the Local check are asked about every worktree and workspace on the daemon, so they are only
  // registered once an independent project exists. Anyone who never creates one sees Paseo's creation path unchanged.
  let stop: (() => void) | null = null;
  const activate = () => {
    if (stop) return;
    const stopHook = server.addHook("workspace.create.before", async ({ request }) => {
      if (request.source.kind === "directory" && (await projects.insideAnchor(request.source.path))) throw new Error("Independent projects always use worktrees");
    });
    const stopManager = server.registerWorktreeManager({
      create: (request, context) => projects.createWorktree(request, context.signal),
      remove: (request) => projects.removeWorktree(request),
      restore: (request) => projects.restoreWorktree(request),
    });
    stop = () => { stopHook(); stopManager(); };
  };
  void projects.ids().then(async (existing) => { if (existing.length) { activate(); await projects.migrateAll(); } }, (error: unknown) => console.warn(`[morphise] independent projects: ${message(error)}`));
  server.handle(listIndependentProjects, async (_input, { paseo }) => ({ projects: await listFor(paseo) }));
  server.handle(createIndependentProject, async ({ name }, { paseo }) => {
    // Ready before the project is registered, so its first workspace is already a task folder.
    activate();
    const created = await projects.create(name);
    return created.ok ? { ok: true as const, project: await found(paseo, created.id) } : created;
  });
  server.handle(addIndependentMember, async ({ id, source, name }, { paseo }) => {
    const added = await projects.addMember(id, source, name);
    return added.ok ? { ok: true as const, project: await found(paseo, id), skipped: added.skipped } : added;
  });
  server.handle(removeIndependentMember, async ({ id, name }, { paseo }) => {
    const removed = await projects.removeMember(id, name);
    return removed.ok ? { ok: true as const, project: await found(paseo, id), kept: removed.kept } : removed;
  });
  return () => { stop?.(); stop = null; };
}
