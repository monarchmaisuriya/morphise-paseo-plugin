import type { PluginServerContext } from "@getpaseo/plugin/server";
import { checkProjectId, removeProject, type RemoveProjectResult } from "../shared/project-actions";
import { type CliRunner, findCli, isExecutable, spawnCli } from "./agent-actions";

// The daemon side of Remove project: Paseo's CLI, given its arguments as a list (never through a shell). The CLI talks
// to its default daemon, so it first checks that daemon lists the project, so one shown from another host is never
// removed here. Ported from Project Groups by topar12 (MIT, see NOTICE.md), server/remove-project.ts at 8515d90.

// Paseo archives the project's workspaces one after another inside the delete; under the 30 s every plugin RPC gets.
const DELETE_MS = 25_000;
const LIST_MS = 12_000;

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

export function createProjectActions({ run, cli, home }: { run: CliRunner; cli: () => string | null; home: string | undefined }) {
  async function listed(path: string, projectId: string): Promise<boolean | string> {
    const outcome = await run(path, withHome(["project", "ls", "--json"], home), LIST_MS);
    if (outcome.code !== 0) return outcome.stderr.trim() || outcome.stdout.trim() || `paseo project ls exited with code ${outcome.code}`;
    const projects = JSON.parse(outcome.stdout) as unknown;
    return Array.isArray(projects) && projects.some((project) => (project as { projectId?: unknown }).projectId === projectId);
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

  return { remove };
}

export function registerProjectActions(server: PluginServerContext): void {
  const actions = createProjectActions({ run: spawnCli, cli: () => findCli(process.env, isExecutable), home: process.env.PASEO_HOME || undefined });
  server.handle(removeProject, (input) => actions.remove(input));
}
