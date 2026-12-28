import type { PluginWorkspaceLayoutState } from "@getpaseo/plugin/client";
import { describe, expect, it } from "vitest";
import { type ArrangedWorkspaces, closeArtifactsTabs, showActivitiesFirst } from "./activities-first";

type Tab = { id: string; paneId: string | null; panelId: string };
type Options = { visible?: boolean; active?: string; loaded?: boolean };
const EXPLORER = "explorer";
const ACTIVITIES = "morphise/activities-sidebar";

// Paseo 0.22.4's rules: a new tab goes last, an open one stays where it is, a background open selects nothing, a close
// lands a moment later and selects a neighbour, and the Explorer is listed as a pane only while it shows.
function workspace(initial: readonly (string | Tab)[], { visible = true, active, loaded = true }: Options = {}) {
  let tabs = initial.map((tab) => (typeof tab === "string" ? { id: tab, paneId: EXPLORER, panelId: tab } : tab));
  let selected = active ?? tabs.find((tab) => tab.paneId === EXPLORER)?.id ?? null;
  let ready = loaded;
  const listeners = new Set<(event: { type: "changed" }) => void>();
  const changed = () => { for (const listener of [...listeners]) listener({ type: "changed" }); };
  const explorer = () => tabs.filter((tab) => tab.paneId === EXPLORER).map((tab) => tab.id);
  const layout = {
    explorer: { show() { visible = true; changed(); }, hide() { visible = false; changed(); } },
    get: () => ({
      tabs: ready ? tabs : [],
      panes: ready ? [
        { id: "main", kind: "main", tabIds: tabs.filter((tab) => tab.paneId === "main").map((tab) => tab.id), activeTabId: null },
        ...(visible ? [{ id: EXPLORER, kind: "explorer", tabIds: explorer(), activeTabId: selected }] : []),
      ] : [],
      focusedPaneId: "main", focusedTabId: null, explorer: { visible },
    }) as unknown as PluginWorkspaceLayoutState,
    open({ panelId }: { panelId: string }, options?: { intent?: string }) {
      if (options?.intent !== "background") throw new Error("would show the sidebar");
      const id = panelId.includes("/") ? panelId : `morphise/${panelId}`;
      if (!tabs.some((tab) => tab.id === id)) tabs = [...tabs, { id, paneId: EXPLORER, panelId: id }];
      changed();
      return { tabId: id, paneId: tabs.find((tab) => tab.id === id)!.paneId };
    },
    close(tabId: string) {
      void Promise.resolve().then(() => {
        const at = explorer().indexOf(tabId);
        tabs = tabs.filter((tab) => tab.id !== tabId);
        if (selected === tabId) selected = explorer()[Math.min(at, explorer().length - 1)] ?? null;
        changed();
      });
    },
    focus(tabId: string) {
      if (!visible) throw new Error("would show the sidebar");
      selected = tabId;
    },
    subscribe(listener: (event: { type: "changed" }) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  return { layout, order: explorer, selected: () => selected, listeners, load() { ready = true; changed(); } };
}

function memory(ids: readonly string[] | null = []): ArrangedWorkspaces & { ids(): readonly string[] | null } {
  let kept = ids;
  return { read: () => kept, write: (next) => { kept = next; }, ids: () => kept };
}

describe("showActivitiesFirst", () => {
  it("reveals Activities once without reopening a sidebar the user closes", async () => {
    const w = workspace(["paseo/files", "paseo/changes"], { visible: false });
    const arranged = memory();
    await showActivitiesFirst("new", w.layout, arranged, () => true);
    expect(w.layout.get().explorer.visible).toBe(true);
    expect(w.selected()).toBe(ACTIVITIES);
    expect(w.layout.get().focusedPaneId).toBe("main");
    w.layout.explorer.hide();
    await showActivitiesFirst("new", w.layout, arranged, () => true);
    expect(w.layout.get().explorer.visible).toBe(false);
  });

  it("does not reveal when the requesting view leaves before the layout loads", async () => {
    const w = workspace(["paseo/files", "paseo/changes"], { visible: false, loaded: false });
    const arranged = memory();
    let active = true;
    const opening = showActivitiesFirst("leaving", w.layout, arranged, () => active);
    active = false;
    const revisiting = showActivitiesFirst("leaving", w.layout, arranged, () => true);
    expect(arranged.ids()).toEqual([]);
    expect(w.layout.get().explorer.visible).toBe(false);
    w.load();
    await Promise.all([opening, revisiting]);
    expect(arranged.ids()).toEqual(["leaving"]);
    expect(w.layout.get().explorer.visible).toBe(true);
  });

  it("puts Activities before Files and Changes and selects it, with the sidebar open or hidden", async () => {
    for (const visible of [true, false]) {
      const w = workspace(["paseo/files", "paseo/changes"], { visible });
      const arranged = memory();
      await showActivitiesFirst("w", w.layout, arranged);
      expect(w.order()).toEqual([ACTIVITIES, "paseo/files", "paseo/changes"]);
      expect(w.selected()).toBe(ACTIVITIES);
      expect(arranged.ids()).toEqual(["w"]);
      expect(w.listeners.size).toBe(0);
    }
  });

  it("moves an Activities tab that is already last to the front, keeping the order of the other two", async () => {
    const w = workspace(["paseo/changes", "paseo/files", ACTIVITIES], { active: "paseo/files" });
    await showActivitiesFirst("w", w.layout, memory());
    expect(w.order()).toEqual([ACTIVITIES, "paseo/changes", "paseo/files"]);
    expect(w.selected()).toBe(ACTIVITIES);
  });

  it("does not bring back a tree the person closed, and leaves other tabs open", async () => {
    const w = workspace(["paseo/files", "other/notes"], { active: "other/notes" });
    await showActivitiesFirst("w", w.layout, memory());
    expect(w.order()).toEqual(["other/notes", ACTIVITIES, "paseo/files"]);
    expect(w.selected()).toBe(ACTIVITIES);
  });

  it("leaves the sidebar alone when Activities is open in a main pane", async () => {
    const w = workspace([{ id: ACTIVITIES, paneId: "main", panelId: ACTIVITIES }, "paseo/files", "paseo/changes"], { visible: false });
    await showActivitiesFirst("w", w.layout, memory(), () => true);
    expect(w.order()).toEqual(["paseo/files", "paseo/changes"]);
    expect(w.selected()).toBe("paseo/files");
    expect(w.layout.get().explorer.visible).toBe(false);
  });

  it("does not undo what the person did afterwards", async () => {
    const w = workspace(["paseo/files", "paseo/changes"]);
    await showActivitiesFirst("w", w.layout, memory(["w"]));
    expect(w.order()).toEqual(["paseo/files", "paseo/changes"]);
  });

  it("does nothing where it cannot remember the workspace", async () => {
    const w = workspace(["paseo/files", "paseo/changes"]);
    await showActivitiesFirst("w", w.layout, memory(null));
    expect(w.order()).toEqual(["paseo/files", "paseo/changes"]);
  });

  it("waits for the stored layout, and arranges once when asked twice", async () => {
    const w = workspace(["paseo/files", "paseo/changes"], { loaded: false });
    const arranged = memory(["other"]);
    const both = Promise.all([showActivitiesFirst("w", w.layout, arranged), showActivitiesFirst("w", w.layout, arranged)]);
    expect(arranged.ids()).toEqual(["other"]);
    w.load();
    await both;
    expect(w.order()).toEqual([ACTIVITIES, "paseo/files", "paseo/changes"]);
    expect(arranged.ids()).toEqual(["other", "w"]);
  });
});

describe("closeArtifactsTabs", () => {
  it("closes every tab of the panel Activities replaced, once the stored tabs have loaded, and no other", async () => {
    const w = workspace([ACTIVITIES, "morphise/artifacts", { id: "second", paneId: "main", panelId: "morphise/artifacts" }, "paseo/files"], { loaded: false });
    const closing = closeArtifactsTabs(w.layout);
    w.load();
    await closing;
    await Promise.resolve();
    expect(w.layout.get().tabs.map((tab) => tab.id)).toEqual([ACTIVITIES, "paseo/files"]);
  });
});
