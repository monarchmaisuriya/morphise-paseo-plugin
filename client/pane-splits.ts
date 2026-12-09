import type { PluginClientContext, PluginWorkspaceLayout } from "@getpaseo/plugin/client";

// Arranging a workspace's splits from the Command Center, through Paseo's public workspace layout API (credits in NOTICE.md).

type Side = "left" | "right" | "top" | "bottom";
type Result = { ok: true } | { ok: false; reason: string };
type Layout = Pick<PluginWorkspaceLayout, "get" | "open" | "move" | "focus" | "closePane">;

const focusedTab = (layout: Layout) => {
  const state = layout.get();
  const pane = state.panes.find((item) => item.id === state.focusedPaneId && item.kind === "main");
  const tab = pane?.activeTabId ? state.tabs.find((item) => item.id === pane.activeTabId) : undefined;
  return pane && tab ? { pane, tab } : null;
};

/** Opens the focused tab's panel again in a new split on `side`: the same chat, terminal or file, side by side. */
export function splitFocusedPane(layout: Layout, side: Side): Result {
  const focused = focusedTab(layout);
  if (!focused) return { ok: false, reason: "Open a tab in this workspace first." };
  layout.open({ panelId: focused.tab.panelId, params: focused.tab.params }, { placement: { type: "split", paneId: focused.pane.id, side }, intent: "new" });
  return { ok: true };
}

/** Moves the focused tab into a new split on `side`. A pane's only tab stays, since moving it would leave an empty split. */
export function moveTabToSplit(layout: Layout, side: Side): Result {
  const focused = focusedTab(layout);
  if (!focused) return { ok: false, reason: "Open a tab in this workspace first." };
  if (focused.pane.tabIds.length < 2) return { ok: false, reason: "This split has only one tab; use Split right or Split down to open it beside itself." };
  layout.move(focused.tab.id, { type: "split", paneId: focused.pane.id, side });
  return { ok: true };
}

/** Focuses the next split in reading order, wrapping round; the Explorer is not a split. */
export function focusNextSplit(layout: Layout): Result {
  const state = layout.get();
  const mains = state.panes.filter((pane) => pane.kind === "main" && pane.activeTabId);
  if (mains.length < 2) return { ok: false, reason: "This workspace has one split." };
  const at = mains.findIndex((pane) => pane.id === state.focusedPaneId);
  layout.focus(mains[(at + 1) % mains.length]!.activeTabId!);
  return { ok: true };
}

/** Closes the focused split; Paseo asks first about unsaved work, and never closes the last one. */
export function closeFocusedSplit(layout: Layout): Result {
  const state = layout.get();
  const mains = state.panes.filter((pane) => pane.kind === "main");
  if (mains.length < 2) return { ok: false, reason: "This is the only split in the workspace." };
  if (!state.focusedPaneId) return { ok: false, reason: "No split is focused." };
  layout.closePane(state.focusedPaneId);
  return { ok: true };
}

const ACTIONS: readonly { id: string; action: string; title: string; icon: string; keywords: string[]; run(layout: Layout): Result }[] = [
  { id: "split-right", action: "pane.split.right", title: "Split right", icon: "Columns2", keywords: ["split", "pane", "side by side", "panel"], run: (layout) => splitFocusedPane(layout, "right") },
  { id: "split-down", action: "pane.split.down", title: "Split down", icon: "Rows2", keywords: ["split", "pane", "below", "panel"], run: (layout) => splitFocusedPane(layout, "bottom") },
  { id: "move-tab-right", action: "pane.tab.move.right", title: "Move tab to a new split on the right", icon: "Columns2", keywords: ["split", "move", "tab", "panel"], run: (layout) => moveTabToSplit(layout, "right") },
  { id: "move-tab-down", action: "pane.tab.move.down", title: "Move tab to a new split below", icon: "Rows2", keywords: ["split", "move", "tab", "panel"], run: (layout) => moveTabToSplit(layout, "bottom") },
  { id: "focus-next-split", action: "pane.focus.next", title: "Focus next split", icon: "ArrowRightLeft", keywords: ["split", "pane", "switch", "panel"], run: focusNextSplit },
  { id: "close-split", action: "pane.close", title: "Close split", icon: "X", keywords: ["split", "pane", "close", "panel"], run: closeFocusedSplit },
];

/** Rebindable split actions and their Command Center rows. Paseo reports refusals with their reason. */
export function registerPaneSplits(client: PluginClientContext) {
  const removers = ACTIONS.flatMap((action) => [client.addAction({
    id: action.action,
    title: action.title,
    icon: action.icon,
    context: "workspace",
    run: ({ workspaceLayout }) => {
      const result = action.run(workspaceLayout);
      if (!result.ok) throw new Error(`${action.title}: ${result.reason}`);
    },
  }), client.addCommandCenterItem({ id: action.id, action: action.action, keywords: action.keywords })]);
  return () => [...removers].reverse().forEach((remove) => remove());
}
