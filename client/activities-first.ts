import type { PluginWorkspaceLayout, PluginWorkspaceLayoutState } from "@getpaseo/plugin/client";

// Puts Activities in each workspace's right sidebar, before Files and Changes and selected, once per workspace on this
// device. After that the tabs are the person's: a closed or moved Activities stays as they left it.

declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;

type Layout = Pick<PluginWorkspaceLayout, "get" | "open" | "close" | "focus" | "subscribe"> & {
  explorer: Pick<PluginWorkspaceLayout["explorer"], "show">;
};
/** The workspaces already arranged; `read` gives null where they cannot be remembered. */
export interface ArrangedWorkspaces {
  read(): readonly string[] | null;
  write(ids: readonly string[]): void;
}

const ACTIVITIES = "activities-sidebar";
const PASEO_TREES: readonly string[] = ["paseo/files", "paseo/changes"];
const KEY = "morphise.activitiesFirst";
const REMEMBERED = 2000;
const CLOSE_TIMEOUT_MS = 2000;

/** The iOS and Android apps have no synchronous storage, and without it a closed Activities would come back on every start. */
export const arrangedOnThisDevice: ArrangedWorkspaces = {
  read() {
    if (typeof localStorage === "undefined") return null;
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return null;
    }
  },
  write(ids) {
    if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(ids.slice(-REMEMBERED)));
  },
};

// Unlike tab arrangement history, a first-open decision must not expire while the layout is saved.
export const desktopActivitiesVisits: ArrangedWorkspaces = {
  read() {
    if (typeof localStorage === "undefined") return null;
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(`${KEY}.desktopVisits`) ?? "[]");
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : null;
    } catch {
      return null;
    }
  },
  write(ids) {
    localStorage?.setItem(`${KEY}.desktopVisits`, JSON.stringify(ids));
  },
};

/** Files and Changes where they sit before Activities in the same pane, in order. */
export function treesBefore(state: PluginWorkspaceLayoutState, activitiesTabId: string) {
  const activities = state.tabs.find((tab) => tab.id === activitiesTabId);
  if (!activities || activities.paneId === null) return [];
  const pane = state.tabs.filter((tab) => tab.paneId === activities.paneId);
  return pane.slice(0, pane.indexOf(activities)).filter((tab) => PASEO_TREES.includes(tab.panelId));
}

// Resolves once `ready` holds; false when it does not in time.
function layoutReaches(layout: Pick<Layout, "get" | "subscribe">, ready: (state: PluginWorkspaceLayoutState) => boolean, timeoutMs: number): Promise<boolean> {
  if (ready(layout.get())) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (reached: boolean) => { clearTimeout(timer); stop(); resolve(reached); };
    const stop = layout.subscribe(() => { if (ready(layout.get())) finish(true); });
    const timer = setTimeout(() => finish(ready(layout.get())), timeoutMs);
  });
}

const arranging = new Set<string>();

export async function showActivitiesFirst(workspaceId: string, layout: Layout, arranged: ArrangedWorkspaces = arrangedOnThisDevice, shouldReveal?: () => boolean): Promise<void> {
  const known = arranged.read();
  if (known === null || known.includes(workspaceId) || arranging.has(workspaceId)) return;
  // A new visit can wait alongside a cancelled one. Recheck before either claims the layout.
  if (!await layoutReaches(layout, (state) => state.tabs.length > 0, CLOSE_TIMEOUT_MS)) return;
  if (shouldReveal && !shouldReveal()) return;
  const ready = arranged.read();
  if (ready === null || ready.includes(workspaceId) || arranging.has(workspaceId)) return;
  arranging.add(workspaceId);
  try {
    // Remembered before the tabs change: if a step fails, the next visit must not start over on a half-arranged sidebar.
    arranged.write([...ready, workspaceId]);
    const inBackground = { placement: { type: "explorer" }, intent: "background" } as const;
    const { tabId, paneId } = layout.open({ panelId: ACTIVITIES }, inBackground);
    // A hidden Explorer is omitted from panes. Skip tabs already placed in a main pane.
    const state = layout.get();
    const inMain = state.panes.some((pane) => pane.kind === "main" && pane.id === paneId);
    if (shouldReveal?.() && !state.explorer.visible && paneId !== null && !inMain) layout.explorer.show();
    // Paseo's plugin API cannot reorder tabs and adds a new one last, so Files and Changes are closed and opened again after
    // Activities. Paseo keeps their open folders per workspace, not in the tab.
    const trees = treesBefore(layout.get(), tabId);
    for (const tree of trees) layout.close(tree.id);
    await layoutReaches(layout, (state) => trees.every((tree) => !state.tabs.some((tab) => tab.id === tree.id)), CLOSE_TIMEOUT_MS);
    // Opening one that did not close changes nothing.
    for (const tree of trees) layout.open({ panelId: tree.panelId }, inBackground);
    // Do not focus a hidden dock or a workspace the user has left while tabs were being arranged.
    const sidebar = layout.get().panes.find((pane) => pane.kind === "explorer");
    if ((!shouldReveal || shouldReveal()) && sidebar?.tabIds.includes(tabId) && sidebar.activeTabId !== tabId) layout.focus(tabId);
  } finally {
    arranging.delete(workspaceId);
  }
}

// The panel that listed the project's artifacts before Activities did. A tab of it left open says it is not available.
const ARTIFACTS_PANEL = "morphise/artifacts";

export async function closeArtifactsTabs(layout: Pick<Layout, "get" | "close" | "subscribe">): Promise<void> {
  if (!await layoutReaches(layout, (state) => state.tabs.length > 0, CLOSE_TIMEOUT_MS)) return;
  for (const tab of layout.get().tabs) if (tab.panelId === ARTIFACTS_PANEL) layout.close(tab.id);
}
