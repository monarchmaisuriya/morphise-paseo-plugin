import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" }, Text: () => null, View: () => null }));
vi.mock("@getpaseo/plugin/client", () => ({ useWorkspaceLayout: () => null }));
vi.mock("./ui/kit", () => ({ Button: () => null, Field: () => null, IconButton: () => null, useTokens: () => ({}) }));

const { browseAndOpen, freeUntitled, newFileInEditor, registerFileTab, BROWSE_ACTION, NEW_FILE_ACTION } = await import("./file-tab");

type Answer = { ok: true; path: string; kind: "file" | "folder" | "missing" };
function connect(kinds: Record<string, "file" | "folder">) {
  const created: string[] = [];
  const registered: { actions: { id: string; run(context: unknown): unknown }[]; keys: { action: string; combo: string }[] } = { actions: [], keys: [] };
  const rpc = async (contract: { name: string }, input: { path: string }) => {
    const path = input.path === "." ? "/w" : input.path.startsWith("/") ? input.path : `/w/${input.path}`;
    if (contract.name === "files.path.look-up") return { ok: true, path, kind: kinds[path] ?? "missing" } satisfies Answer;
    created.push(path);
    return { ok: true, path, created: true };
  };
  registerFileTab({
    rpc, addWorkspacePanel: () => () => {}, addCommandCenterItem: () => () => {},
    addAction: (action: { id: string; run(context: unknown): unknown }) => { registered.actions.push(action); return () => {}; },
    addKeybinding: (binding: { action: string; combo: string }) => { registered.keys.push(binding); return () => {}; },
  } as never);
  return { created, registered };
}
const layout = () => { const opened: unknown[] = []; return { opened, open: (target: unknown) => { opened.push(target); return { tabId: "t", paneId: null }; } }; };
afterEach(() => { delete (globalThis as { paseoDesktop?: unknown }).paseoDesktop; });

describe("file shortcuts", () => {
  it("binds Cmd+Shift+O to browse and Option+Cmd+N to a new file, as rebindable workspace actions", () => {
    const { registered } = connect({});
    expect(registered.keys).toEqual([{ action: BROWSE_ACTION, combo: "Mod+Shift+O" }, { action: NEW_FILE_ACTION, combo: "Mod+Alt+N" }]);
    expect(registered.actions.map((action) => action.id)).toEqual([BROWSE_ACTION, NEW_FILE_ACTION]);
  });
  it("names a new file untitled.md, then the next free number", async () => {
    const taken = new Set(["/w/untitled.md", "/w/untitled-2.md"]);
    expect(await freeUntitled(async (path) => (taken.has(path) ? "file" : "missing"), "/w/")).toBe("/w/untitled-3.md");
  });
  it("creates the new file in the workspace's folder and opens it in Paseo's editor", async () => {
    const { created } = connect({ "/w": "folder", "/w/untitled.md": "file" });
    const target = layout();
    await newFileInEditor("w", target);
    expect(created).toEqual(["/w/untitled-2.md"]);
    expect(target.opened).toEqual([{ panelId: "paseo/file", params: { path: "/w/untitled-2.md" } }]);
  });
  it("opens the file picked in the system file browser, starting in the workspace's folder; cancelling opens nothing", async () => {
    connect({ "/w": "folder" });
    const asked: unknown[] = [];
    let pick: string | null = "/Users/me/notes.md";
    (globalThis as { paseoDesktop?: unknown }).paseoDesktop = { dialog: { open: async (options: unknown) => { asked.push(options); return pick; } } };
    const target = layout();
    await browseAndOpen("w", target);
    expect(asked).toEqual([{ directory: false, multiple: false, defaultPath: "/w" }]);
    expect(target.opened).toEqual([{ panelId: "paseo/file", params: { path: "/Users/me/notes.md" } }]);
    pick = null;
    await browseAndOpen("w", target);
    expect(target.opened).toHaveLength(1);
  });
  it("opens the File tab instead where there is no system file browser (the web app)", async () => {
    connect({});
    const target = layout();
    await browseAndOpen("w", target);
    expect(target.opened).toEqual([{ panelId: "file" }]);
  });
});
