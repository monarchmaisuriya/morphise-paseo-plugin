import { type ArchiveRule, dueForArchive } from "../shared/auto-archive";
import { type ArchiveAnswer, archiveOutcome, blockedMessage } from "./archive-result";
import { reduceWorkspaceInfo, type WorkspaceInfo } from "./workspaces";

export interface ArchiveSweepCalls {
  // The workspaces as this app last received them.
  workspaces(): Iterable<WorkspaceInfo>;
  // A fresh read of one workspace record from the host; null when it is gone.
  fetchWorkspace(id: string): Promise<unknown | null>;
  // Never forced: a workspace Paseo's archive checks block stays open.
  archive(id: string): Promise<ArchiveAnswer>;
  log: Pick<Console, "info" | "error">;
}

// Auto-archive: each due workspace is tried once for as long as the sweep lives, and archiving a
// workspace twice is harmless, so several open apps agree. A failed archive is logged, not retried.
// Archiving can delete a worktree folder, so each due workspace is read again from the host right
// before, and archived only if it is still due there: the list this app holds can lag behind new
// edits. One that is no longer due is swept again later.
export function createArchiveSweep(calls: ArchiveSweepCalls) {
  const tried = new Set<string>();
  return function sweep(rule: ArchiveRule, now: Date): Promise<void> {
    const due = [...calls.workspaces()].filter((workspace) => !tried.has(workspace.id) && dueForArchive(workspace, rule, now));
    if (due.length === 0) return Promise.resolve();
    for (const workspace of due) tried.add(workspace.id);
    const runs = due.map((workspace) =>
      calls
        .fetchWorkspace(workspace.id)
        .then((record) => {
          const current = record === null ? undefined : reduceWorkspaceInfo(new Map(), { snapshot: [record] }).get(workspace.id);
          if (current === undefined || !dueForArchive(current, rule, now)) return void tried.delete(workspace.id);
          return calls.archive(workspace.id).then((result) => {
            const outcome = archiveOutcome(result);
            if (outcome.kind === "failed") calls.log.error(`[morphise] Could not auto-archive ${workspace.name}: ${outcome.error}`);
            else if (outcome.kind === "blocked") calls.log.info(`[morphise] Did not auto-archive ${workspace.name}: ${blockedMessage(workspace.name, outcome.reasons)}`);
            else calls.log.info(`[morphise] Auto-archived ${workspace.name}`);
          });
        })
        .catch((error: unknown) => calls.log.error(`[morphise] Could not auto-archive ${workspace.name}`, error)),
    );
    return Promise.all(runs).then(() => undefined);
  };
}
