// The workspace on screen on the plugin's own host, as Morphise's sidebar view last reported it (null with none), for
// surfaces that do not belong to one workspace: links opened from task cards, the status bar's branch and changes.
let shown: string | null = null;
const listeners = new Set<() => void>();

export function noteShownWorkspace(workspaceId: string | null) {
  if (shown === workspaceId) return;
  shown = workspaceId;
  for (const listener of listeners) listener();
}

export const readShownWorkspace = () => shown;

export function watchShownWorkspace(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
