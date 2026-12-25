// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/switcher.tsx
declare const history: { pushState(state: unknown, title: string, url: string): void };
declare const document: { querySelectorAll(selector: string): ArrayLike<{ click(): void }> } | undefined;
declare function dispatchEvent(event: unknown): boolean;
declare const PopStateEvent: new (type: string, init?: { state?: unknown }) => unknown;

function encodeSegment(id: string): string {
  if (/^[A-Za-z0-9_-]+$/.test(id)) return id;
  const bytes = encodeURIComponent(id).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return "b64_" + btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Opens a workspace: through its sidebar row when it is on screen, else through the route. */
export function openWorkspace(serverId: string, workspaceId: string) {
  const row = document?.querySelectorAll(`[data-testid="sidebar-workspace-row-${serverId}:${workspaceId}"]`)[0];
  if (row) {
    row.click();
    return;
  }
  history.pushState(null, "", `/h/${encodeURIComponent(serverId)}/workspace/${encodeSegment(workspaceId)}`);
  dispatchEvent(new PopStateEvent("popstate", { state: null }));
}
