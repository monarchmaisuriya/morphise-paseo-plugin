import { describe, expect, it } from "vitest";
import type { PluginActionContribution, PluginClientContext, PluginCommandCenterActionItem } from "@getpaseo/plugin/client";
import { closeFocusedSplit, focusNextSplit, moveTabToSplit, registerPaneSplits, splitFocusedPane } from "./pane-splits";

type Pane = { id: string; kind: "main" | "explorer"; tabIds: string[]; activeTabId: string | null };
type Tab = { id: string; paneId: string | null; panelId: string; params: Record<string, string | number>; locations: string[]; title: string; modified: boolean };

// A workspace layout with the operations the actions use, recording what they ask for.
function layout(panes: Pane[], tabs: Tab[], focusedPaneId: string | null) {
  const calls: unknown[] = [];
  let state = { panes, tabs, focusedPaneId, focusedTabId: panes.find((p) => p.id === focusedPaneId)?.activeTabId ?? null, explorer: { visible: false } };
  return {
    calls,
    handle: {
      workspaceId: "w",
      get: () => state,
      open: (target: unknown, options: unknown) => { calls.push(["open", target, options]); return { tabId: "new", paneId: "p-new" }; },
      move: (tabId: string, placement: unknown) => { calls.push(["move", tabId, placement]); return { tabId, paneId: "p-new" }; },
      focus: (tabId: string) => { calls.push(["focus", tabId]); },
      closePane: (paneId: string) => { calls.push(["closePane", paneId]); },
      set: (next: Partial<typeof state>) => { state = { ...state, ...next }; },
    },
  };
}

const chat: Tab = { id: "t1", paneId: "p1", panelId: "paseo/agent", params: { agentId: "a1" }, locations: ["workspace"], title: "Chat", modified: false };
const term: Tab = { id: "t2", paneId: "p1", panelId: "paseo/terminal", params: { terminalId: "x" }, locations: ["workspace"], title: "Terminal", modified: false };

function registrations() {
  const actions = new Map<string, PluginActionContribution>();
  const items = new Map<string, PluginCommandCenterActionItem>();
  const client = {
    addAction(action: PluginActionContribution) { actions.set(action.id, action); return () => { actions.delete(action.id); }; },
    addCommandCenterItem(item: PluginCommandCenterActionItem) { items.set(item.id, item); return () => { items.delete(item.id); }; },
  } as unknown as PluginClientContext;
  return { client, actions, items };
}

describe("workspace split actions", () => {
  it("registers six rebindable workspace actions with one linked Command Center row each and removes both", () => {
    const { client, actions, items } = registrations();
    const stop = registerPaneSplits(client);
    expect([...actions.keys()]).toEqual(["pane.split.right", "pane.split.down", "pane.tab.move.right", "pane.tab.move.down", "pane.focus.next", "pane.close"]);
    expect([...items.values()]).toEqual([
      { id: "split-right", action: "pane.split.right", keywords: ["split", "pane", "side by side", "panel"] },
      { id: "split-down", action: "pane.split.down", keywords: ["split", "pane", "below", "panel"] },
      { id: "move-tab-right", action: "pane.tab.move.right", keywords: ["split", "move", "tab", "panel"] },
      { id: "move-tab-down", action: "pane.tab.move.down", keywords: ["split", "move", "tab", "panel"] },
      { id: "focus-next-split", action: "pane.focus.next", keywords: ["split", "pane", "switch", "panel"] },
      { id: "close-split", action: "pane.close", keywords: ["split", "pane", "close", "panel"] },
    ]);
    expect([...actions.values()].map((action) => action.context)).toEqual(["workspace", "workspace", "workspace", "workspace", "workspace", "workspace"]);
    stop();
    expect(actions.size).toBe(0);
    expect(items.size).toBe(0);
  });

  it.each([
    ["pane.split.right", ["open", { panelId: "paseo/agent", params: { agentId: "a1" } }, { placement: { type: "split", paneId: "p1", side: "right" }, intent: "new" }]],
    ["pane.split.down", ["open", { panelId: "paseo/agent", params: { agentId: "a1" } }, { placement: { type: "split", paneId: "p1", side: "bottom" }, intent: "new" }]],
    ["pane.tab.move.right", ["move", "t1", { type: "split", paneId: "p1", side: "right" }]],
    ["pane.tab.move.down", ["move", "t1", { type: "split", paneId: "p1", side: "bottom" }]],
    ["pane.focus.next", ["focus", "t3"]],
    ["pane.close", ["closePane", "p1"]],
  ])("runs registered action %s through the workspace layout", (id, expected) => {
    const { client, actions } = registrations();
    const { handle, calls } = layout([{ id: "p1", kind: "main", tabIds: ["t1", "t2"], activeTabId: "t1" }, { id: "p2", kind: "main", tabIds: ["t3"], activeTabId: "t3" }], [chat, term, { ...term, id: "t3", paneId: "p2" }], "p1");
    registerPaneSplits(client);
    actions.get(id as string)!.run!({ workspaceLayout: handle } as never);
    expect(calls).toEqual([expected]);
  });

  it.each([
    ["pane.split.right", "Split right: Open a tab in this workspace first."],
    ["pane.tab.move.right", "Move tab to a new split on the right: Open a tab in this workspace first."],
    ["pane.focus.next", "Focus next split: This workspace has one split."],
    ["pane.close", "Close split: This is the only split in the workspace."],
  ])("reports the refusal from registered action %s without changing the layout", (id, message) => {
    const { client, actions } = registrations();
    const { handle, calls } = layout([], [], null);
    registerPaneSplits(client);
    expect(() => actions.get(id)!.run!({ workspaceLayout: handle } as never)).toThrow(message);
    expect(calls).toEqual([]);
  });

  it("opens the focused tab's panel again in a new split beside it", () => {
    const { handle, calls } = layout([{ id: "p1", kind: "main", tabIds: ["t1", "t2"], activeTabId: "t1" }], [chat, term], "p1");
    expect(splitFocusedPane(handle as never, "right")).toEqual({ ok: true });
    expect(calls).toEqual([["open", { panelId: "paseo/agent", params: { agentId: "a1" } }, { placement: { type: "split", paneId: "p1", side: "right" }, intent: "new" }]]);
  });

  it("moves the focused tab into a new split below it, leaving its old pane", () => {
    const { handle, calls } = layout([{ id: "p1", kind: "main", tabIds: ["t1", "t2"], activeTabId: "t2" }], [chat, term], "p1");
    expect(moveTabToSplit(handle as never, "bottom")).toEqual({ ok: true });
    expect(calls).toEqual([["move", "t2", { type: "split", paneId: "p1", side: "bottom" }]]);
  });

  it("will not move a pane's only tab, which would leave an empty split", () => {
    const { handle, calls } = layout([{ id: "p1", kind: "main", tabIds: ["t1"], activeTabId: "t1" }], [chat], "p1");
    expect(moveTabToSplit(handle as never, "right")).toEqual({ ok: false, reason: "This split has only one tab; use Split right or Split down to open it beside itself." });
    expect(calls).toEqual([]);
  });

  it("focuses the next main split in reading order, wrapping round, and skips the Explorer", () => {
    const panes: Pane[] = [{ id: "p1", kind: "main", tabIds: ["t1"], activeTabId: "t1" }, { id: "ex", kind: "explorer", tabIds: [], activeTabId: null }, { id: "p2", kind: "main", tabIds: ["t2"], activeTabId: "t2" }];
    const { handle, calls } = layout(panes, [chat, { ...term, paneId: "p2" }], "p1");
    expect(focusNextSplit(handle as never)).toEqual({ ok: true });
    handle.set({ focusedPaneId: "p2" });
    expect(focusNextSplit(handle as never)).toEqual({ ok: true });
    expect(calls).toEqual([["focus", "t2"], ["focus", "t1"]]);
  });

  it("closes the focused split but never the last one", () => {
    const two = layout([{ id: "p1", kind: "main", tabIds: ["t1"], activeTabId: "t1" }, { id: "p2", kind: "main", tabIds: ["t2"], activeTabId: "t2" }], [chat, { ...term, paneId: "p2" }], "p2");
    expect(closeFocusedSplit(two.handle as never)).toEqual({ ok: true });
    expect(two.calls).toEqual([["closePane", "p2"]]);
    const one = layout([{ id: "p1", kind: "main", tabIds: ["t1"], activeTabId: "t1" }], [chat], "p1");
    expect(closeFocusedSplit(one.handle as never)).toEqual({ ok: false, reason: "This is the only split in the workspace." });
    expect(one.calls).toEqual([]);
  });

  it("says why when nothing is focused", () => {
    const { handle } = layout([{ id: "p1", kind: "main", tabIds: [], activeTabId: null }], [], "p1");
    expect(splitFocusedPane(handle as never, "right")).toEqual({ ok: false, reason: "Open a tab in this workspace first." });
  });
});
