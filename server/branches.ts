// Adapted from finly/paseo-branch-plus, MIT, commit 21e71efb6b138d0514bb9c11cd74f5acdc495b65. See NOTICE.md.
import { execFile } from "node:child_process";
import { statSync } from "node:fs";
import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { cleanupBranches, deletable, deleteBranches, ORIGIN_MAIN, type LocalBranch } from "../shared/branches";
import { registerNewWorkspaceDefaults } from "./new-workspace-defaults";

// Node reports a spawn in a missing working folder as `spawn git ENOENT`, which reads as git being missing; a project whose
// folder was moved or deleted gets that, so the folder is named instead.
export function git(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => execFile("git", args, { cwd, timeout: 10000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" } }, (error, stdout, stderr) => error ? reject(new Error((error as NodeJS.ErrnoException).code === "ENOENT" && !isDirectory(cwd) ? `Folder not found: ${cwd}` : stderr.trim() || error.message)) : resolve(stdout)));
}
const isDirectory = (path: string) => { try { return statSync(path).isDirectory(); } catch { return false; } };
export async function listBranches(cwd: string) {
  const refs = await git(cwd, ["for-each-ref", "--format=%(refname)", "refs/remotes"]);
  const mainAvailable = refs.split("\n").includes(ORIGIN_MAIN);
  const merged = mainAvailable ? new Set((await git(cwd, ["for-each-ref", `--merged=${ORIGIN_MAIN}`, "--format=%(refname)", "refs/heads"])).trim().split("\n")) : null;
  const output = await git(cwd, ["for-each-ref", "--sort=refname", "--format=%(refname)%00%(objectname)%00%(upstream)%00%(upstream:track)%00%(worktreepath)%00%(symref)%00%(committerdate:unix)%00%(subject)", "refs/heads"]);
  const branches: LocalBranch[] = [];
  for (const line of output.split("\n")) {
    if (!line) continue;
    const [ref, oid, upstream, track, worktree, symref, date, ...subject] = line.split("\0");
    const name = ref!.replace(/^refs\/heads\//, "");
    const kind = !upstream ? "local" : track === "[gone]" ? "gone" : "tracked";
    const protectedBranch = ["main", "master", "dev", "development", "stage", "staging"].includes(name);
    const ahead = mainAvailable && kind === "local" ? Number((await git(cwd, ["rev-list", "--count", `${ORIGIN_MAIN}..${ref}`])).trim()) : null;
    branches.push({ name, oid: oid!, upstream: upstream || "", kind, worktree: worktree || null, symbolic: !!symref, protected: protectedBranch, merged: merged ? merged.has(ref!) : null, ahead, subject: subject.join("\0"), date: Number(date) || 0 });
  }
  return { branches, mainAvailable };
}
export async function removeBranches(cwd: string, selected: readonly { name: string; oid: string }[]) {
  const results: { name: string; status: "deleted" | "skipped" | "failed"; error?: string }[] = [];
  for (const selection of selected) {
    try {
      const latest = (await listBranches(cwd)).branches.find((b) => b.name === selection.name);
      if (!latest || !deletable(latest) || latest.oid !== selection.oid) { results.push({ name: selection.name, status: "skipped", error: "Branch changed, disappeared or is protected. Refresh and review again." }); continue; }
      await git(cwd, ["branch", "-D", "--", latest.name]);
      results.push({ name: selection.name, status: "deleted" });
    } catch (error) { results.push({ name: selection.name, status: "failed", error: error instanceof Error ? error.message : String(error) }); }
  }
  return { results };
}
async function projectPath(paseo: PluginHandlerContext["paseo"], id: string) {
  const { projects } = await paseo.projects.list();
  const project = projects.find((p) => p.projectId === id);
  if (!project || project.projectKind !== "git") throw new Error("Git project is unavailable on this host");
  return project.projectRootPath;
}
export function registerBranches(server: PluginServerContext) {
  registerNewWorkspaceDefaults(server);
  server.handle(cleanupBranches, async ({ projectId }, { paseo }) => listBranches(await projectPath(paseo, projectId)));
  server.handle(deleteBranches, async ({ projectId, branches }, { paseo }) => removeBranches(await projectPath(paseo, projectId), branches));
}
