import type { WorkspaceRef } from "@getpaseo/plugin/client";

// The workspace on screen, as Morphise's sidebar view last reported it (Paseo's own reference, with its host; null with
// none), for surfaces that do not belong to one workspace: links opened from task cards, the status bar's branch and changes.
let shown: WorkspaceRef | null = null;
// The shown workspace's pull request state (null with none), which its agent tabs' status dots read.
let shownPullRequest: "open" | "draft" | "merged" | "closed" | null = null;
const listeners = new Set<() => void>();

export function noteShownWorkspace(workspace: WorkspaceRef | null) {
  if (shown?.key === workspace?.key) return;
  shown = workspace;
  for (const listener of listeners) listener();
}

export const readShownWorkspace = () => shown;

export function watchShownWorkspace(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function noteShownPullRequest(state: "open" | "draft" | "merged" | "closed" | null) {
  if (shownPullRequest === state) return;
  shownPullRequest = state;
  for (const listener of listeners) listener();
}

export const readShownPullRequest = () => shownPullRequest;
