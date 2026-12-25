/// <reference types="node" />
// What a finished chat left in its git repositories, and the one git command that tidies each: the worktrees it made, the
// branches it made with them once merged, and a main checkout behind its default branch. Git is only read here; nothing
// is fetched, so "behind" and "merged" are as of the last fetch.
import { execFile } from "node:child_process";
import { lstat, realpath } from "node:fs/promises";
import { basename, resolve } from "node:path";
import type { CloseOutItem } from "../shared/chat-brief";
import type { CreatedWorktree } from "../shared/created-worktrees";
import { expandHome, isInside, mapLimit, MAX_CONCURRENCY, realpathOr } from "./machine-cleaner/fs";

/** Runs git and gives its output; rejects with what git said. */
export type GitOutput = (cwd: string, args: string[], timeoutMs: number) => Promise<string>;
const READ_MS = 10_000;
const FILES_NAMED = 3;
const KEPT_BRANCHES = ["main", "master", "dev", "development", "stage", "staging"];

export const gitOutput: GitOutput = (cwd, args, timeout) => new Promise((done, reject) => execFile("git", args, { cwd, timeout, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" } },
  (error, stdout, stderr) => (error ? reject(new Error(stderr.trim() || error.message)) : done(stdout))));

/** A chat that is not the one being closed out, and the folder it works in. */
export interface OtherChat { cwd: string; running: boolean; child: boolean }
export interface CloseOutAction { item: CloseOutItem; cwd: string; args: string[] }
interface Listed { path: string; head: string; branch: string | null; bare: boolean; locked: boolean; missing: boolean }
interface Repository { main: Listed; worktrees: Listed[]; base: string | null }

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

function parseWorktrees(output: string): Listed[] {
  return output.trim().split(/\n\n+/).map((block) => {
    const lines = block.split("\n");
    const value = (key: string) => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1) ?? null;
    const has = (key: string) => lines.some((line) => line === key || line.startsWith(`${key} `));
    return { path: value("worktree") ?? "", head: value("HEAD") ?? "", branch: value("branch")?.replace(/^refs\/heads\//, "") ?? null, bare: has("bare"), locked: has("locked"), missing: has("prunable") };
  });
}

export async function closeOutActions(created: readonly CreatedWorktree[], chat: { cwd: string; shipped: boolean }, others: readonly OtherChat[], run: GitOutput, log: (message: string) => void): Promise<CloseOutAction[]> {
  const home = await realpathOr(chat.cwd);
  const elsewhere = await Promise.all(others.map(async (other) => ({ ...other, cwd: await realpathOr(other.cwd) })));
  const read = (cwd: string, ...args: string[]) => run(cwd, ["--no-optional-locks", ...args], READ_MS);
  const succeeds = (cwd: string, ...args: string[]) => read(cwd, ...args).then(() => true, () => false);

  const repositories = new Map<string, Promise<Repository | null>>();
  /** The repository a folder is in; null for a folder that is gone or in none. */
  async function repositoryOf(folder: string): Promise<Repository | null> {
    const common = await read(folder, "rev-parse", "--path-format=absolute", "--git-common-dir").then((value) => value.trim(), () => null);
    if (!common) return null;
    const known = repositories.get(common) ?? (async () => {
      const worktrees = await Promise.all(parseWorktrees(await read(folder, "worktree", "list", "--porcelain")).map(async (entry) => ({ ...entry, path: await realpathOr(entry.path) })));
      const named = await read(folder, "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD").then((value) => value.trim(), () => null);
      let base = named;
      for (const name of ["origin/main", "origin/master"]) if (!base && await succeeds(folder, "show-ref", "--verify", "--quiet", `refs/remotes/${name}`)) base = name;
      return { main: worktrees[0]!, worktrees, base };
    })();
    repositories.set(common, known);
    return known;
  }

  async function worktreeAction({ main, worktrees, base }: Repository, entry: Listed): Promise<CloseOutAction | null> {
    if (isInside(home, entry.path)) return null;
    const name = basename(entry.path);
    const changed = (await read(entry.path, "status", "--porcelain", "-z", "--untracked-files=normal", "--ignore-submodules=none", "--no-renames")).split("\0").filter(Boolean).map((line) => line.slice(3));
    const inside = elsewhere.filter((other) => isInside(other.cwd, entry.path) && (other.running || !other.child)).length;
    const shownFiles = changed.slice(0, FILES_NAMED).join(", ") + (changed.length > FILES_NAMED ? ` and ${changed.length - FILES_NAMED} more` : "");
    const blocked = changed.length ? `It has uncommitted files, and removing the folder deletes them: ${shownFiles}.`
      : entry.locked ? "Git has it locked."
      : inside ? `${plural(inside, "other chat")} ${inside === 1 ? "is" : "are"} open in it.`
      : worktrees.some((other) => other !== entry && isInside(other.path, entry.path)) ? "Another worktree is inside it."
      : !entry.branch && !(await read(entry.path, "for-each-ref", "--count=1", `--contains=${entry.head}`, "refs/heads", "refs/remotes", "refs/tags")).trim() ? "Its commits are on no branch, so they could be lost. Create a branch first."
      : null;
    const notes: string[] = [];
    if (!blocked && entry.branch) {
      const left = base ? Number((await read(entry.path, "rev-list", "--count", `refs/remotes/${base}..HEAD`)).trim()) : null;
      notes.push(`Branch ${entry.branch} stays${left ? ` with ${plural(left, "commit")} not in ${base}` : left === 0 ? `; ${base} has all its commits` : ""}.`);
    }
    if (!blocked) notes.push("Files git ignores, such as .env, go with the folder.");
    return { item: { id: `worktree:${entry.path}`, kind: "worktree", name, blocked, notes, running: false }, cwd: main.path, args: ["worktree", "remove", "--", entry.path] };
  }

  async function branchAction({ main, worktrees, base }: Repository, branch: string): Promise<CloseOutAction | null> {
    if (!base || base === `origin/${branch}` || KEPT_BRANCHES.includes(branch) || worktrees.some((entry) => entry.branch === branch)) return null;
    const tip = await read(main.path, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`).then((value) => value.trim(), () => null);
    if (!tip || !(await succeeds(main.path, "merge-base", "--is-ancestor", tip, `refs/remotes/${base}`))) return null;
    const copy = await succeeds(main.path, "show-ref", "--verify", "--quiet", `refs/remotes/origin/${branch}`);
    return { item: { id: `branch:${main.path}:${branch}:${tip}`, kind: "branch", name: branch, blocked: null, notes: [`${base} has all its commits.${copy ? " Its copy on origin stays." : ""}`], running: false }, cwd: main.path, args: ["branch", "-D", "--", branch] };
  }

  async function forwardAction({ main, worktrees, base }: Repository): Promise<CloseOutAction | null> {
    if (!base || main.bare || main.missing || main.branch !== base.slice("origin/".length)) return null;
    const [ahead, behind] = (await read(main.path, "rev-list", "--left-right", "--count", `HEAD...refs/remotes/${base}`)).trim().split(/\s+/).map(Number);
    if (ahead || !behind) return null;
    const target = (await read(main.path, "rev-parse", "--verify", `refs/remotes/${base}^{commit}`)).trim();
    // A linked worktree can sit inside the main checkout; a chat there does not work in the main one.
    const linked = worktrees.slice(1);
    const working = elsewhere.filter((other) => other.running && isInside(other.cwd, main.path) && !linked.some((entry) => isInside(other.cwd, entry.path))).length;
    return { item: { id: `forward:${main.path}:${target}`, kind: "forward", name: basename(main.path), blocked: working ? `${plural(working, "other chat")} ${working === 1 ? "is" : "are"} working in it.` : null, notes: [`Its ${main.branch} is ${plural(behind, "commit")} behind ${base}, as of the last fetch.`], running: false },
      cwd: main.path, args: ["merge", "--ff-only", "--no-autostash", target] };
  }

  /** One that git cannot answer for is not offered. */
  const orNone = <T>(work: Promise<T | null>) => work.catch((error: unknown) => { log(`close out: ${error instanceof Error ? error.message : String(error)}`); return null; });
  const seen = new Set<Repository>();
  const found = await mapLimit(created, MAX_CONCURRENCY, (made) => orNone((async () => {
    const from = resolve(chat.cwd, made.from ? (made.from.startsWith("~") ? expandHome(made.from) : made.from) : "");
    const path = made.path.startsWith("~") ? expandHome(made.path) : resolve(from, made.path);
    const real = await lstat(path).then((stat) => (stat.isDirectory() ? realpath(path) : null), () => null);
    const own = real && await repositoryOf(real);
    const entry = own && own.worktrees.find((listed) => listed !== own.main && listed.path === real);
    if (own && entry) { seen.add(own); return entry.missing ? null : worktreeAction(own, entry); }
    // The worktree is gone: git answers for its branch from the folder it was made from.
    const repository = await repositoryOf(from);
    if (!repository) return null;
    seen.add(repository);
    return made.branch ? branchAction(repository, made.branch) : null;
  })()));
  if (chat.shipped) { const repository = await orNone(repositoryOf(home)); if (repository) seen.add(repository); }
  const forwards = await Promise.all([...seen].map((repository) => orNone(forwardAction(repository))));
  const all = new Map([...found, ...forwards].flatMap((action) => (action ? [[action.item.id, action] as const] : [])));
  const order = ["worktree", "branch", "forward"];
  return [...all.values()].sort((one, other) => order.indexOf(one.item.kind) - order.indexOf(other.item.kind));
}
