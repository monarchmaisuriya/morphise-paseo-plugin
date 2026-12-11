// Ported from Workspace defaults (seeARMS/paseo-workspace-defaults, MIT, see NOTICE.md): server/defaults.ts and index.server.ts
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { getNewWorkspaceDefaults, listNewWorkspaceDefaults, resetNewWorkspaceDefaults, saveNewWorkspaceDefaults, workspacePreference, type WorkspacePreference } from "../shared/new-workspace-defaults";
import { git } from "./branches";
import { independentAnchorId, independentProjectsRoot } from "./independent-projects";

/** Where each project's choice is kept on this daemon: one file per project, named by the hash of its id. */
const pluginData = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise");
export const newWorkspaceDefaultsDir = () => join(pluginData(), "new-workspace-defaults");

/** 0.123 and 0.124 kept these choices under an older folder name; it moves once, so no saved choice is lost. */
export function moveEarlierChoices(data = pluginData()) {
  const earlier = join(data, "checkout-preferences"), current = join(data, "new-workspace-defaults");
  if (existsSync(earlier) && !existsSync(current)) renameSync(earlier, current);
}

const preferenceFile = (directory: string, projectId: string) => join(directory, `${createHash("sha256").update(projectId).digest("hex")}.json`);

export function listPreferences(directory: string, projectIds: readonly string[]) {
  return projectIds.flatMap((projectId) => {
    const saved = readPreference(directory, projectId);
    return saved ? [{ projectId, ...saved }] : [];
  });
}

export function removePreference(directory: string, projectId: string) {
  rmSync(preferenceFile(directory, projectId), { force: true });
}

export function readPreference(directory: string, projectId: string): WorkspacePreference | null {
  const file = preferenceFile(directory, projectId);
  if (!existsSync(file)) return null;
  return workspacePreference.parse(JSON.parse(readFileSync(file, "utf8")));
}

// One file per project and one atomic rename per edit, so an edit never overwrites another project's choice, even from two clients.
export function writePreference(directory: string, projectId: string, value: WorkspacePreference) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = preferenceFile(directory, projectId);
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(workspacePreference.parse(value))}\n`, { flag: "wx", mode: 0o600 });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/**
 * The checkout mode and base a new workspace starts with. A Git project defaults to a worktree off its primary branch: main or
 * master (remote-tracking first, local otherwise), the remote's declared default when it is one of them, or the declared default
 * under another name. A saved base wins while it still exists. A plain folder opens in the project directory.
 */
export async function resolveDefaults(project: { projectKind: string; projectRootPath: string }, saved: WorkspacePreference | null, worktreeOnly = false) {
  if (project.projectKind !== "git") return { isolation: "local" as const, baseRef: null, primaryRef: null };
  // An independent project's workspaces are always worktrees, whatever was saved for it.
  if (worktreeOnly && saved?.isolation === "local") saved = { ...saved, isolation: "worktree" };
  const cwd = project.projectRootPath;
  const remoteNames = (await git(cwd, ["remote"])).split("\n").map((name) => name.trim()).filter(Boolean);
  const remotes = remoteNames.includes("origin") ? ["origin", ...remoteNames.filter((name) => name !== "origin")] : remoteNames;
  const primaryCandidates = remotes.flatMap((name) => [`refs/remotes/${name}/main`, `refs/remotes/${name}/master`]);
  primaryCandidates.push("refs/heads/main", "refs/heads/master");
  const selected = saved?.baseRef;
  const savedRefs = !selected ? [] : selected.startsWith("refs/") ? [selected] : [`refs/heads/${selected}`, ...remotes.map((name) => `refs/remotes/${name}/${selected}`)];
  const heads = remotes.map((name) => `refs/remotes/${name}/HEAD`);
  // Only the refs that matter: reading the checked-out branch would make a feature checkout silently change new worktrees' base.
  const output = await git(cwd, ["for-each-ref", "--format=%(refname)%09%(symref)", "--", ...heads, ...primaryCandidates, ...savedRefs]);
  const refs = new Map(output.split("\n").filter(Boolean).map((line) => {
    const [ref, target] = line.split("\t");
    return [ref!, target ?? ""] as const;
  }));
  // A symbolic HEAD is listed with its target even when the target was not asked for (origin/trunk).
  const remoteHeads = heads.map((head) => refs.get(head)).filter((target): target is string => !!target);
  const primaryRef = remoteHeads.find((ref) => primaryCandidates.includes(ref)) ?? primaryCandidates.find((ref) => refs.has(ref)) ?? remoteHeads[0] ?? null;
  const isolation = saved?.isolation ?? "worktree";
  return { isolation, baseRef: isolation === "local" ? null : savedRefs.find((ref) => refs.has(ref)) ?? primaryRef, primaryRef };
}

export function registerNewWorkspaceDefaults(server: PluginServerContext) {
  moveEarlierChoices();
  server.handle(listNewWorkspaceDefaults, ({ projectIds }) => ({ saved: listPreferences(newWorkspaceDefaultsDir(), projectIds) }));
  server.handle(resetNewWorkspaceDefaults, ({ projectId }) => {
    removePreference(newWorkspaceDefaultsDir(), projectId);
    return { ok: true as const };
  });
  server.handle(getNewWorkspaceDefaults, async ({ projectId }, { paseo }) => {
    const { projects } = await paseo.projects.list();
    const project = projects.find((item) => item.projectId === projectId);
    if (!project) throw new Error("This project is unavailable on this host.");
    return resolveDefaults(project, readPreference(newWorkspaceDefaultsDir(), projectId), (await independentAnchorId(independentProjectsRoot(), project.projectRootPath)) !== null);
  });
  server.handle(saveNewWorkspaceDefaults, ({ projectId, isolation, baseRef }) => {
    writePreference(newWorkspaceDefaultsDir(), projectId, { isolation, baseRef: isolation === "local" ? null : baseRef });
    return { ok: true as const };
  });
}
