import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("./host", () => ({ NewWorkspaceScreen: () => null }));
vi.mock("./web", () => ({ installDialogStyle: () => () => {} }));

const OVERRIDES = "@paseo:keyboard-shortcut-overrides";
const CHOICE = "@morphise-islands:dialog";

// A window with just what the takeover uses: listeners, history and storage.
function fakeWindow() {
  const stored = new Map<string, string>();
  const listeners = new Map<string, number>();
  const count = (type: string, by: number) => listeners.set(type, (listeners.get(type) ?? 0) + by);
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
  vi.stubGlobal("window", { addEventListener: (type: string) => count(type, 1), removeEventListener: (type: string) => count(type, -1), setTimeout: (run: () => void) => run() });
  vi.stubGlobal("location", { pathname: "/h/host", search: "" });
  const back = vi.fn();
  const history = { pushState: (_data: unknown, _unused: string, url?: string | null) => { const [pathname, search] = String(url).split("?"); vi.stubGlobal("location", { pathname, search: search ? `?${search}` : "" }); }, back };
  vi.stubGlobal("history", history);
  return { stored, back, history, listening: () => [...listeners.values()].reduce((sum, n) => sum + n, 0) };
}
function fakeClient() {
  const live = new Set<string>();
  const add = (kind: string) => (item: { id?: string; action?: string }) => { const name = `${kind}:${item.id ?? item.action}`; live.add(name); return () => live.delete(name); };
  return { live, client: { addScreen: add("screen"), addAction: add("action"), addKeybinding: add("key"), addCommandCenterItem: add("command"), openScreen: vi.fn() } as never };
}

let page: ReturnType<typeof fakeWindow>;
beforeEach(() => { vi.resetModules(); page = fakeWindow(); });
afterEach(() => vi.unstubAllGlobals());

it("adds nothing to Paseo until the dialog is turned on, and takes everything back when it is turned off", async () => {
  const { createDialogSwitch } = await import("./dialog");
  const { live, client } = fakeClient();
  const pushState = page.history.pushState;
  const dialog = createDialogSwitch(client);
  dialog.set(false);
  expect(live.size).toBe(0);
  expect(page.stored.has(OVERRIDES)).toBe(false);

  dialog.set(true);
  dialog.set(true);
  expect([...live].sort()).toEqual(["action:workspace.new", "action:workspace.pick-project", "command:new-workspace-dialog", "command:new-workspace-here", "key:workspace.new", "key:workspace.pick-project", "screen:new"]);
  expect(JSON.parse(page.stored.get(OVERRIDES)!)).toEqual({ "workspace-new-cmd-n-mac": null, "workspace-new-ctrl-n-non-mac": null });
  expect(page.listening()).toBeGreaterThan(0);

  dialog.set(false);
  expect(live.size).toBe(0);
  expect(page.stored.has(OVERRIDES)).toBe(false);
  expect(page.listening()).toBe(0);
  expect(page.history.pushState).toBe(pushState);
});

it("keeps a shortcut the user set for Paseo's New workspace", async () => {
  page.stored.set(OVERRIDES, JSON.stringify({ "workspace-new-cmd-n-mac": "Mod+J" }));
  const { createDialogSwitch } = await import("./dialog");
  const dialog = createDialogSwitch(fakeClient().client);
  dialog.set(true);
  dialog.set(false);
  expect(JSON.parse(page.stored.get(OVERRIDES)!)).toEqual({ "workspace-new-cmd-n-mac": "Mod+J" });
});

it("gives Paseo its shortcut back when Morphise stops, and comes back on by itself at the next start", async () => {
  const { createDialogSwitch } = await import("./dialog");
  const first = fakeClient();
  const dialog = createDialogSwitch(first.client);
  dialog.set(true);
  dialog.stop();
  expect(first.live.size).toBe(0);
  expect(page.stored.has(OVERRIDES)).toBe(false);
  expect(page.stored.get(CHOICE)).toBe("on");
  const next = fakeClient();
  createDialogSwitch(next.client);
  expect(next.live.has("action:workspace.new")).toBe(true);
});

it("opens the dialog in place of Paseo's page, except for a saved draft", async () => {
  const { createDialogSwitch } = await import("./dialog");
  const { registerHost } = await import("./store");
  const dialog = createDialogSwitch(fakeClient().client);
  dialog.set(true);
  registerHost(() => {});
  page.history.pushState(null, "", "/new?draftId=d1");
  expect(page.back).not.toHaveBeenCalled();
  page.history.pushState(null, "", "/h/host");
  page.history.pushState(null, "", "/new?projectId=p1");
  expect(page.back).toHaveBeenCalledTimes(1);
});
