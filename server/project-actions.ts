import { realpathSync, statSync } from "node:fs";
import { basename } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { checkProjectName } from "../shared/independent-projects";
import type { WorkspacePreference } from "../shared/new-workspace-defaults";
import { checkProjectId, missingProjectFolders, relocateProject, type RelocateProjectResult, removeProject, renameProject, type RemoveProjectResult } from "../shared/project-actions";
import { createAddProject, expandPath } from "./add-project";
import { type CliRunner, findCli, isExecutable, spawnCli } from "./agent-actions";
import { independentAnchorId, independentProjectsRoot } from "./independent-projects";
import { newWorkspaceDefaultsDir, readPreference, writePreference } from "./new-workspace-defaults";

// The daemon side of Remove project: Paseo's CLI, given its arguments as a list (never through a shell). The CLI talks
// to its default daemon, so it first checks that daemon lists the project, so one shown from another host is never
// removed here. Ported from Project Groups by topar12 (MIT, see NOTICE.md), server/remove-project.ts at 8515d90.

// Paseo archives the project's workspaces one after another inside the delete; under the 30 s every plugin RPC gets.
const DELETE_MS = 25_000;
const LIST_MS = 12_000;
const RENAME_MS = 15_000;
// Change folder runs up to three CLI calls (list, create, then a rename or a second list) inside the same 30 s.
const RELOCATE_LIST_MS = 6_000;
const RELOCATE_CREATE_MS = 15_000;
const RELOCATE_AFTER_MS = 5_000;
const NOT_HERE = "This project is not on the daemon Morphise runs on, so it was not changed";

const withHome = (args: string[], home: string | undefined) => (home ? [...args, "--home", home] : args);

type BlockedWarning = { message?: unknown; plugin?: { name?: unknown } };

// The CLI's --json error for a delete Paseo's archive checks stopped (PROJECT_REMOVE_BLOCKED), or null for any other output.
function removeBlocked(stderr: string): RemoveProjectResult | null {
  let parsed: unknown;
  try { parsed = JSON.parse(stderr); } catch { return null; }
  const error = (parsed as { error?: { code?: unknown; details?: { blocked?: unknown; removedWorkspaceIds?: unknown } } }).error;
  if (error?.code !== "PROJECT_REMOVE_BLOCKED") return null;
  const blocked = Array.isArray(error.details?.blocked) ? (error.details.blocked as { warnings?: BlockedWarning[] }[]) : [];
  const reasons = blocked.flatMap((workspace) => (workspace.warnings ?? []).flatMap((warning) => {
    if (typeof warning.message !== "string") return [];
    return [typeof warning.plugin?.name === "string" ? `${warning.plugin.name}: ${warning.message}` : warning.message];
  }));
  const removed = Array.isArray(error.details?.removedWorkspaceIds) ? error.details.removedWorkspaceIds.filter((id): id is string => typeof id === "string") : [];
  return { ok: false, blocked: true, reasons, removedWorkspaceIds: removed, error: "Paseo kept the project: archiving its workspaces would lose work" };
}

// The CLI's own words for a failed command: its --json error message, else what it printed.
function cliError(outcome: { code: number | null; stdout: string; stderr: string }, command: string): string {
  for (const text of [outcome.stderr, outcome.stdout]) {
    try {
      const message = (JSON.parse(text) as { error?: { message?: unknown } }).error?.message;
      if (typeof message === "string") return message;
    } catch { /* not JSON */ }
  }
  return outcome.stderr.trim() || outcome.stdout.trim() || `${command} exited with code ${outcome.code}`;
}

type Listed = { projectId: string; name: string; path: string };
type Preferences = { read(projectId: string): WorkspacePreference | null; write(projectId: string, value: WorkspacePreference): void };

const isDirectory = (path: string) => { try { return statSync(path).isDirectory(); } catch { return false; } };
const real = (path: string) => { try { return realpathSync(path); } catch { return path; } };

/** The ids of projects whose folder is not a directory any more (moved, renamed or deleted on disk). */
export function missingFolders(projects: readonly { projectId: string; projectRootPath: string }[]): string[] {
  return projects.filter((project) => !isDirectory(project.projectRootPath)).map((project) => project.projectId);
}

export function createProjectActions({ run, cli, home, isIndependent = async (path) => (await independentAnchorId(independentProjectsRoot(), path)) !== null, preferences = { read: (id) => readPreference(newWorkspaceDefaultsDir(), id), write: (id, value) => writePreference(newWorkspaceDefaultsDir(), id, value) } }: { run: CliRunner; cli: () => string | null; home: string | undefined; isIndependent?: (path: string) => Promise<boolean>; preferences?: Preferences }) {
  // The projects the CLI's daemon lists: the one its writes go to, so a project shown from another host is never changed here.
  async function listing(path: string, timeoutMs: number): Promise<Listed[] | string> {
    const outcome = await run(path, withHome(["project", "ls", "--json"], home), timeoutMs);
    if (outcome.code !== 0) return outcome.stderr.trim() || outcome.stdout.trim() || `paseo project ls exited with code ${outcome.code}`;
    const projects = JSON.parse(outcome.stdout) as unknown;
    return Array.isArray(projects) ? projects.filter((project): project is Listed => typeof (project as Listed).projectId === "string").map((project) => ({ projectId: project.projectId, name: String(project.name ?? ""), path: String(project.path ?? "") })) : [];
  }

  async function listed(path: string, projectId: string): Promise<boolean | string> {
    const projects = await listing(path, LIST_MS);
    return typeof projects === "string" ? projects : projects.some((project) => project.projectId === projectId);
  }

  async function remove({ projectId, force = false }: { projectId: string; force?: boolean }): Promise<RemoveProjectResult> {
    const problem = checkProjectId(projectId);
    if (problem) return { ok: false, error: problem };
    const path = cli();
    if (!path) return { ok: false, error: "The paseo command was not found on the daemon's machine" };
    try {
      const before = await listed(path, projectId);
      if (typeof before === "string") return { ok: false, error: before };
      if (!before) return { ok: false, error: "This project is not on the daemon Morphise runs on, so it was not removed" };
      console.log(`[morphise] project remove ${projectId}`);
      const outcome = await run(path, withHome(["project", "delete", projectId, "--json", ...(force ? ["--force"] : [])], home), DELETE_MS);
      if (outcome.timedOut) {
        // The delete may still finish on the daemon: report what is true now, not a bare timeout.
        const after = await listed(path, projectId);
        return after === false ? { ok: true, removedWorkspaceIds: [] } : { ok: false, error: "Paseo is still removing this project; it will leave the sidebar when it is done" };
      }
      if (outcome.code !== 0) return removeBlocked(outcome.stderr) ?? { ok: false, error: outcome.stderr.trim() || outcome.stdout.trim() || `paseo project delete exited with code ${outcome.code}` };
      const removed = (JSON.parse(outcome.stdout) as { removedWorkspaceIds?: unknown }).removedWorkspaceIds;
      return { ok: true, removedWorkspaceIds: Array.isArray(removed) ? removed.filter((id): id is string => typeof id === "string") : [] };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  /** A project's name, or with `name` null the folder's name again (`--reset`). */
  async function rename({ projectId, name }: { projectId: string; name: string | null }): Promise<{ ok: true } | { ok: false; error: string }> {
    const problem = checkProjectId(projectId) ?? (name === null ? null : checkProjectName(name) ?? (name.trim().startsWith("-") ? "A project name can't start with -" : null));
    if (problem) return { ok: false, error: problem };
    const path = cli();
    if (!path) return { ok: false, error: "The paseo command was not found on the daemon's machine" };
    try {
      const projects = await listing(path, LIST_MS);
      if (typeof projects === "string") return { ok: false, error: projects };
      const project = projects.find((item) => item.projectId === projectId);
      if (!project) return { ok: false, error: NOT_HERE };
      // Every independent project's folder is "anchor", and Morphise keeps its name in its own manifest.
      if (await isIndependent(project.path)) return { ok: false, error: "An independent project is renamed in Morphise's Independent projects settings" };
      console.log(`[morphise] project rename ${projectId}`);
      const outcome = await run(path, withHome(["project", "rename", projectId, ...(name === null ? ["--reset"] : [name.trim()]), "--json"], home), RENAME_MS);
      if (outcome.timedOut) return { ok: false, error: "Paseo took too long" };
      return outcome.code === 0 ? { ok: true } : { ok: false, error: cliError(outcome, "paseo project rename") };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  /**
   * Change folder: registers `target` as a project and copies the custom name and New workspace defaults to it, unless the
   * folder was already a project (its own are kept). Paseo has no way to move a project, so the old one stays until removed;
   * its chats and workspaces stay with it.
   */
  async function relocate({ projectId, path: target }: { projectId: string; path: string }): Promise<RelocateProjectResult> {
    const problem = checkProjectId(projectId);
    if (problem) return { ok: false, error: problem };
    const path = cli();
    if (!path) return { ok: false, error: "The paseo command was not found on the daemon's machine" };
    try {
      const before = await listing(path, RELOCATE_LIST_MS);
      if (typeof before === "string") return { ok: false, error: before };
      const project = before.find((item) => item.projectId === projectId);
      if (!project) return { ok: false, error: NOT_HERE };
      if (await isIndependent(project.path)) return { ok: false, error: "An independent project's folder is Morphise's own and can't be changed" };
      const folder = expandPath(target);
      if (folder === project.path || real(folder) === real(project.path)) return { ok: false, error: "That is already this project's folder" };
      if (!isDirectory(folder)) return { ok: false, error: "Directory not found." };
      console.log(`[morphise] project relocate ${projectId}`);
      const created = await createAddProject({ run, cli: () => path, home, timeoutMs: RELOCATE_CREATE_MS }).open({ path: folder });
      if (!created.ok) {
        // A slow create may still have finished on the daemon: report what is true now.
        const after = await listing(path, RELOCATE_AFTER_MS);
        const made = typeof after === "string" ? undefined : after.find((item) => item.path === folder || real(item.path) === real(folder));
        if (!made) return created;
        const existed = before.some((item) => item.projectId === made.projectId);
        return { ok: true, projectId: made.projectId, path: made.path, existed, warnings: existed ? [] : ["Paseo was slow, so the name and New workspace defaults were not copied"] };
      }
      const existed = before.some((item) => item.projectId === created.projectId);
      const warnings: string[] = [];
      if (!existed) {
        if (project.name && project.name !== basename(project.path)) {
          const outcome = await run(path, withHome(["project", "rename", created.projectId, project.name, "--json"], home), RELOCATE_AFTER_MS);
          if (outcome.timedOut || outcome.code !== 0) warnings.push(`The name was not copied: ${outcome.timedOut ? "Paseo took too long" : cliError(outcome, "paseo project rename")}`);
        }
        try {
          const saved = preferences.read(projectId);
          if (saved) preferences.write(created.projectId, saved);
        } catch (error) {
          warnings.push(`New workspace defaults were not copied: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      return { ok: true, projectId: created.projectId, path: created.path, existed, warnings };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  return { remove, rename, relocate };
}

export function registerProjectActions(server: PluginServerContext): void {
  const actions = createProjectActions({ run: spawnCli, cli: () => findCli(process.env, isExecutable), home: process.env.PASEO_HOME || undefined });
  server.handle(removeProject, (input) => actions.remove(input));
  server.handle(renameProject, (input) => actions.rename(input));
  server.handle(relocateProject, (input) => actions.relocate(input));
  server.handle(missingProjectFolders, async (_input, { paseo }) => ({ missing: missingFolders((await paseo.projects.list()).projects) }));
}
