import { describe, expect, it } from "vitest";
import { closeFocusedSplit, focusNextSplit, moveTabToSplit, splitFocusedPane } from "./pane-splits";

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

describe("workspace split actions", () => {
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
