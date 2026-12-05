import { describe, expect, it, vi } from "vitest";

vi.mock("@getpaseo/plugin/client", () => ({ openExternalUrl: async () => {}, useSettings: () => ({}), useWorkspaceLayout: () => ({}) }));
vi.mock("@getpaseo/plugin/client/ui", () => ({ SettingsAction: "a", SettingsCard: "c", SettingsInput: "i", SettingsRow: "r" }));
vi.mock("react-native", () => ({ Text: "t", View: "v", Pressable: "p", Platform: { OS: "web" } }));
vi.mock("./settings-section", () => ({ SettingsSection: "s" }));
vi.mock("./ui/kit", () => ({ useTokens: () => ({}) }));

const { devServers, focusBrowser, launchBrowser, moveBrowserBeside, takeLaunchRequest } = await import("./workspace-browser");

type Pane = { id: string; kind: "main" | "explorer"; tabIds: string[]; activeTabId: string | null };
const tab = (id: string, paneId: string, panelId: string) => ({ id, paneId, panelId, params: {}, locations: ["workspace"], title: id, modified: false });
function layout(panes: Pane[], tabs: ReturnType<typeof tab>[], focusedPaneId: string | null) {
  const calls: unknown[] = [];
  return { calls, handle: { workspaceId: "w", get: () => ({ panes, tabs, focusedPaneId, focusedTabId: null, explorer: { visible: false } }), move: (id: string, placement: unknown) => { calls.push(["move", id, placement]); return { tabId: id, paneId: "n" }; }, focus: (id: string) => { calls.push(["focus", id]); }, open: (target: unknown, options: unknown) => { calls.push(["open", target, options]); return { tabId: "l", paneId: "p1" }; } } };
}

describe("workspace browser actions", () => {
  it("queues a checked address for the launcher panel and opens it", () => {
    const { handle, calls } = layout([], [], null);
    launchBrowser(handle as never, "localhost:3000", "web");
    expect(calls).toEqual([["open", { panelId: "browser-launch" }, { intent: "reveal" }]]);
    expect(takeLaunchRequest("w")).toEqual({ url: "http://localhost:3000/", title: "web" });
    expect(takeLaunchRequest("w")).toBeNull();
  });

  it("refuses an address the browser will not open, and opening without one clears a waiting request", () => {
    const { handle, calls } = layout([], [], null);
    expect(() => launchBrowser(handle as never, "file:///etc/hosts")).toThrow("Not a web address");
    expect(calls).toEqual([]);
    launchBrowser(handle as never, "example.com");
    launchBrowser(handle as never);
    expect(takeLaunchRequest("w")).toBeNull();
  });

  it("moves the browser out of the chat's split into a split on the right", () => {
    const { handle, calls } = layout([{ id: "p1", kind: "main", tabIds: ["chat", "b"], activeTabId: "chat" }], [tab("chat", "p1", "paseo/agent"), tab("b", "p1", "paseo/browser")], "p1");
    expect(moveBrowserBeside(handle as never)).toEqual({ ok: true });
    expect(calls).toEqual([["move", "b", { type: "split", paneId: "p1", side: "right" }]]);
  });

  it("leaves a browser that already has its own split, and says when there is none", () => {
    const own = layout([{ id: "p1", kind: "main", tabIds: ["chat"], activeTabId: "chat" }, { id: "p2", kind: "main", tabIds: ["b"], activeTabId: "b" }], [tab("chat", "p1", "paseo/agent"), tab("b", "p2", "paseo/browser")], "p1");
    expect(moveBrowserBeside(own.handle as never)).toEqual({ ok: false, reason: "The browser is already in its own split." });
    const none = layout([{ id: "p1", kind: "main", tabIds: ["chat"], activeTabId: "chat" }], [tab("chat", "p1", "paseo/agent")], "p1");
    expect(moveBrowserBeside(none.handle as never)).toEqual({ ok: false, reason: "No browser tab is open in this workspace." });
    expect(focusBrowser(none.handle as never)).toEqual({ ok: false, reason: "No browser tab is open in this workspace." });
    expect(focusBrowser(own.handle as never)).toEqual({ ok: true });
    expect(own.calls).toEqual([["focus", "b"]]);
  });

  it("finds running services with a web address, preferring Paseo's proxy address", () => {
    expect(devServers({ scripts: [
      { type: "service", scriptName: "web", lifecycle: "running", proxyUrl: "http://web.w.localhost:6767", port: 3000 },
      { type: "service", scriptName: "api", lifecycle: "running", proxyUrl: null, port: 4000 },
      { type: "service", scriptName: "docs", lifecycle: "stopped", port: 5000 },
      { type: "script", scriptName: "test", lifecycle: "running", port: 6000 },
    ] })).toEqual([{ name: "web", url: "http://web.w.localhost:6767/" }, { name: "api", url: "http://localhost:4000/" }]);
    expect(devServers(null)).toEqual([]);
  });
});
