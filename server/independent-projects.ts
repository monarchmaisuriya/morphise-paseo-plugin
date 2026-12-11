import { execFile } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readdir, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, sep } from "node:path";
import type { PluginServerContext, PluginWorktreeCreateInput, PluginWorktreeRemoveRequest, PluginWorktreeRestoreRequest } from "@getpaseo/plugin/server";
import { addIndependentMember, checkMemberName, checkProjectName, createIndependentProject, type IndependentMember, type IndependentProject, isCloneUrl, listIndependentProjects, memberNameFrom, removeIndependentMember } from "../shared/independent-projects";
import { findCli, isExecutable, spawnCli, type CliRunner } from "./agent-actions";

// Independent projects (docs/2026-12-11-1825_independent-projects_plan.md). Each project lives in one folder:
//   <id>/anchor/            a Git repository Paseo knows as the project; morphise-project.json lists the members
//   <id>/repos/<member>/    a bare clone, for members added by URL
//   <id>/tasks/<slug>/      one task: task.json and one worktree per member
// Paseo asks Morphise's worktree manager for every worktree it creates. Morphise declines everything that is not an anchor;
// for an anchor it creates the anchor worktree where Paseo asked, one worktree per member on the same branch, and a link to
// each member inside the anchor worktree. Links, not nested worktrees: Paseo refuses to archive a worktree that contains
// another one, and its check does not follow links.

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
        const members = [...manifest.members, { name, kind, source: kind === "url" ? trimmed : (await realpath(local)) }];
        await saveManifest(id, { ...manifest, members }, `Add ${name}`);
        // The member links inside each task's anchor worktree are never anchor changes.
        await appendFile(join(anchorOf(id), ".git", "info", "exclude"), `/${name}\n`);
        return { ok: true as const };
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
      // Open tasks keep their worktree of it (their record names it) until they are archived; the clone stays while one does.
      const inUse = (await tasks(id)).some((task) => task.members.some((item) => item.name === name));
      if (!inUse) await rm(join(projectDir(id), "repos", name), { recursive: true, force: true });
      return { ok: true as const };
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

  async function linkMembers(task: Task, undo: (step: () => Promise<unknown>) => void) {
    for (const member of task.members) {
      const link = join(task.anchorPath, member.name);
      await symlink(member.path, link, "dir");
      undo(() => rm(link, { force: true }));
    }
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
      planned.push({ name: member.name, repo, path: join(taskDir, member.name), base: await baseOf(repo) });
    }
    return withRollback(async (undo) => {
      await mkdir(taskDir, { recursive: true, mode: 0o700 });
      undo(() => rm(taskDir, { recursive: true, force: true }));
      await addWorktree(request.repoRoot, request.path, branch, request.startPoint ?? request.baseRef, undo, signal);
      for (const member of planned) {
        try {
          await addWorktree(member.repo, member.path, branch, member.base, undo, signal);
        } catch (error) {
          throw new Error(`Could not create the ${member.name} worktree: ${message(error)}`);
        }
      }
      const task: Task = { anchorPath: request.path, branch, slug: request.slug, members: planned };
      await linkMembers(task, undo);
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
    const task = await taskAt(id, request.path);
    if (!task) throw new Error(`Morphise has no record of the task at ${request.path}, so its member worktrees were left in place`);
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
    await withRollback(async (undo) => {
      for (const member of task.members) {
        const link = join(task.anchorPath, member.name);
        await rm(link, { force: true });
        undo(() => symlink(member.path, link, "dir"));
        if (!existsSync(member.path)) {
          await runGit(member.repo, ["worktree", "prune"]);
          continue;
        }
        await runGit(member.repo, request.force ? ["worktree", "remove", "--force", "--", member.path] : ["worktree", "remove", "--", member.path]).catch((error: unknown) => {
          throw new Error(`${member.name} could not be removed, so the task was kept: ${message(error)}`);
        });
        undo(() => runGit(member.repo, ["worktree", "add", "-q", "--", member.path, task.branch]));
      }
    });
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
      for (const member of task.members) {
        if (existsSync(member.path)) continue;
        try {
          await addWorktree(member.repo, member.path, task.branch, null, undo);
        } catch (error) {
          throw new Error(`Could not restore the ${member.name} worktree: ${message(error)}`);
        }
      }
      await linkMembers({ ...task, anchorPath: request.path }, undo);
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

  return { list, create, addMember, removeMember, anchorId, insideAnchor, createWorktree, removeWorktree, restoreWorktree, tasks, ids };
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
  void projects.ids().then((existing) => { if (existing.length) activate(); }, (error: unknown) => console.warn(`[morphise] independent projects: ${message(error)}`));
  server.handle(listIndependentProjects, async (_input, { paseo }) => ({ projects: await listFor(paseo) }));
  server.handle(createIndependentProject, async ({ name }, { paseo }) => {
    // Ready before the project is registered, so its first workspace is already a task folder.
    activate();
    const created = await projects.create(name);
    return created.ok ? { ok: true as const, project: await found(paseo, created.id) } : created;
  });
  server.handle(addIndependentMember, async ({ id, source, name }, { paseo }) => {
    const added = await projects.addMember(id, source, name);
    return added.ok ? { ok: true as const, project: await found(paseo, id) } : added;
  });
  server.handle(removeIndependentMember, async ({ id, name }, { paseo }) => {
    const removed = await projects.removeMember(id, name);
    return removed.ok ? { ok: true as const, project: await found(paseo, id) } : removed;
  });
  return () => { stop?.(); stop = null; };
}
