import { openExternalUrl, useSettings, useWorkspaceLayout, type PluginClientContext, type PluginWorkspaceLayout, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsRow } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { BROWSER_LAUNCH_PANEL, browserUrl, recentPagesSettings, rememberPage, type RecentPage } from "../shared/workspace-browser";
import { SettingsSection } from "./settings-section";
import { useTokens } from "./ui/kit";
import { desktopApp } from "./web";

// Paseo gives `navigation.openBrowser` to panels and screens only, so every Morphise action that opens a workspace browser tab goes through
// this panel: it opens the page, notes it in Recent pages, and closes itself. Without it (Paseo on the web or a phone) it opens the system
// browser instead and says so.

type Layout = Pick<PluginWorkspaceLayout, "open" | "workspaceId">;
type Request = { url: string; title: string };

// Paseo 0.19.1 opens a workspace panel with no params, so a launch request waits here, one per workspace, until the panel takes it.
const pending = new Map<string, Request>();
export const takeLaunchRequest = (workspaceId: string) => { const request = pending.get(workspaceId); pending.delete(workspaceId); return request ?? null; };

/** Opens `url` in the workspace browser through the launcher panel; with no URL, the panel offers a URL field and Recent pages. */
export function launchBrowser(layout: Layout, url?: string, title?: string) {
  if (url !== undefined) {
    const checked = browserUrl(url);
    if (!checked) throw new Error(`Not a web address: ${url}`);
    pending.set(layout.workspaceId, { url: checked, title: title ?? "" });
  } else pending.delete(layout.workspaceId);
  layout.open({ panelId: BROWSER_LAUNCH_PANEL }, { intent: "reveal" });
}

/** The open browser tabs in a workspace, with Paseo's tab titles. Their addresses are not available to plugins. */
export function openBrowserTabs(layout: Pick<PluginWorkspaceLayout, "get">) {
  return layout.get().tabs.filter((tab) => tab.panelId === "paseo/browser").map((tab) => ({ tabId: tab.id, title: tab.title }));
}

export function BrowserLaunchPanel({ revision, workspaceId, navigation, tab, theme, layout }: PluginWorkspacePanelProps) {
  const t = useTokens(theme, layout.compact);
  const workspaceLayout = useWorkspaceLayout(workspaceId);
  const tabs = useWorkspaceLayout(workspaceId, (state) => state.tabs.filter((item) => item.panelId === "paseo/browser").map((item) => `${item.id}\t${item.title}`).join("\n"));
  const recent = useSettings(recentPagesSettings);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef(-1);
  const openBrowser = navigation?.openBrowser;

  const remember = (url: string, title: string) => {
    if (recent.status !== "ready") return;
    const page: RecentPage = { url, title: title || url, openedAt: Date.now(), workspaceId };
    void recent.save({ pages: rememberPage(recent.values.pages, page) }, recent.revision).catch(() => {});
  };
  const open = async (url: string, title = "") => {
    setMessage(null);
    const checked = browserUrl(url);
    if (!checked) return setMessage(`Not a web address: ${url}`);
    try {
      if (openBrowser) openBrowser({ url: checked, workspaceId });
      else await openExternalUrl(checked);
      remember(checked, title);
      return true;
    } catch (error) {
      setMessage(`Could not open ${checked}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  };

  // Each time the panel is opened (a new revision) it takes the waiting request, opens it, then steps aside.
  useEffect(() => {
    if (handled.current === revision || recent.status === "loading") return;
    handled.current = revision;
    const request = takeLaunchRequest(workspaceId);
    if (request) void open(request.url, request.title).then((ok) => { if (ok && openBrowser) workspaceLayout.close(tab.id); });
  }, [revision, recent.status]);

  const pages = recent.status === "ready" ? recent.values.pages : [];
  const browserTabs = tabs ? tabs.split("\n").map((line) => { const [id, title] = line.split("\t"); return { id: id!, title: title ?? "" }; }) : [];
  return (
    <View style={{ flex: 1, padding: t.inset, gap: t.space.lg, backgroundColor: theme.colors.surface0 }}>
      {!openBrowser ? <Text style={t.text.meta}>The workspace browser is in Paseo's desktop app. Here, pages open in your system browser.</Text> : null}
      <SettingsSection title="Open a page">
        <SettingsInput label="Web address" initialValue="" placeholder="localhost:3000 or https://example.com" onChangeText={setTyped} />
        <SettingsCard><SettingsAction label={typed.trim() ? browserUrl(typed) ?? "Not a web address" : "Type an address above"} actionLabel="Open" disabled={!browserUrl(typed)} onPress={() => void open(typed)} /></SettingsCard>
      </SettingsSection>
      {message ? <Text accessibilityRole="alert" style={t.text.danger}>{message}</Text> : null}
      {browserTabs.length ? (
        <SettingsSection title="Open browser tabs" info="Browser tabs open in this workspace now. Paseo does not share their addresses with plugins.">
          <SettingsCard>{browserTabs.map((item) => <SettingsAction key={item.id} label={item.title || "Browser tab"} actionLabel="Show" onPress={() => workspaceLayout.focus(item.id)} />)}</SettingsCard>
        </SettingsSection>
      ) : null}
      <SettingsSection title="Recent pages" info="Pages Morphise opened in the workspace browser on this device, newest first. Pages you reach by clicking inside a browser tab are kept by Paseo and are not listed here.">
        {pages.length ? (
          <SettingsCard>
            {pages.map((page) => <SettingsAction key={page.url} label={page.title} hint={page.url} actionLabel="Open" onPress={() => void open(page.url, page.title)} />)}
            <SettingsAction label="Clear recent pages" actionLabel="Clear" onPress={() => { if (recent.status === "ready") void recent.save({ pages: [] }, recent.revision); }} />
          </SettingsCard>
        ) : <SettingsCard><SettingsRow label="No pages yet" hint="Pages you open from Morphise appear here" /></SettingsCard>}
      </SettingsSection>
    </View>
  );
}

/** Moves the workspace's most recent browser tab into a new split on the right of the focused pane. */
export function moveBrowserBeside(layout: Pick<PluginWorkspaceLayout, "get" | "move">): { ok: true } | { ok: false; reason: string } {
  const state = layout.get();
  const browser = [...state.tabs].reverse().find((tab) => tab.panelId === "paseo/browser");
  if (!browser) return { ok: false, reason: "No browser tab is open in this workspace." };
  const source = state.panes.find((pane) => pane.id === browser.paneId);
  // A browser alone in a split other than the focused one is beside the work already.
  if (source && source.tabIds.length === 1 && source.id !== state.focusedPaneId) return { ok: false, reason: "The browser is already in its own split." };
  const target = state.focusedPaneId ?? browser.paneId;
  if (!target) return { ok: false, reason: "No split is focused." };
  if (target === browser.paneId && source && source.tabIds.length === 1) return { ok: false, reason: "The browser is the only tab in this split." };
  layout.move(browser.id, { type: "split", paneId: target, side: "right" });
  return { ok: true };
}

export function focusBrowser(layout: Pick<PluginWorkspaceLayout, "get" | "focus">): { ok: true } | { ok: false; reason: string } {
  const browser = [...layout.get().tabs].reverse().find((tab) => tab.panelId === "paseo/browser");
  if (!browser) return { ok: false, reason: "No browser tab is open in this workspace." };
  layout.focus(browser.id);
  return { ok: true };
}

/**
 * Opens a page in a workspace's browser from code that has no panel props (chat rows, the sidebar). Only on Paseo's desktop app, where the
 * workspace browser exists; elsewhere it is undefined and callers keep the system browser.
 */
export function workspaceBrowserOpener(client: Pick<PluginClientContext, "workspaceLayout">) {
  if (!desktopApp()) return undefined;
  return (workspaceId: string, url: string, title: string) => launchBrowser(client.workspaceLayout(workspaceId), url, title);
}

const fail = (title: string, result: { ok: true } | { ok: false; reason: string }) => { if (!result.ok) throw new Error(`${title}: ${result.reason}`); };

/** The launcher panel and the workspace browser's Command Center actions. Dev servers come from the workspace's running services. */
export function registerWorkspaceBrowser(client: PluginClientContext) {
  const removers = [
    client.addWorkspacePanel({ id: BROWSER_LAUNCH_PANEL, title: "Browser", icon: "Globe", Component: BrowserLaunchPanel }),
    client.addCommandCenterItem({ id: "browser-open-url", title: "Open a page in the workspace browser", icon: "Globe", context: "workspace", keywords: ["browser", "url", "web", "page", "localhost"], onSelect: ({ workspaceLayout }) => launchBrowser(workspaceLayout) }),
    client.addCommandCenterItem({ id: "browser-recent", title: "Recent browser pages", icon: "History", context: "workspace", keywords: ["browser", "history", "recent", "pages"], onSelect: ({ workspaceLayout }) => launchBrowser(workspaceLayout) }),
    client.addCommandCenterItem({ id: "browser-dev-server", title: "Open dev server in the workspace browser", icon: "Server", context: "workspace", keywords: ["browser", "dev server", "service", "localhost", "preview"], onSelect: async ({ workspace, workspaceLayout, paseo }) => {
      const current = await paseo.workspaces.ref(workspace.id).refresh();
      const services = devServers(current);
      if (!services.length) throw new Error("Open dev server: no running service with a web address in this workspace. Start one, or use Open a page in the workspace browser.");
      launchBrowser(workspaceLayout, services[0]!.url, services[0]!.name);
    } }),
    client.addCommandCenterItem({ id: "browser-beside", title: "Move browser tab to a split on the right", icon: "Columns2", context: "workspace", keywords: ["browser", "split", "beside", "side by side"], onSelect: ({ workspaceLayout }) => fail("Move browser tab", moveBrowserBeside(workspaceLayout)) }),
    client.addCommandCenterItem({ id: "browser-focus", title: "Focus browser tab", icon: "Globe", context: "workspace", keywords: ["browser", "focus", "switch"], onSelect: ({ workspaceLayout }) => fail("Focus browser tab", focusBrowser(workspaceLayout)) }),
  ];
  return () => removers.forEach((remove) => remove());
}

/** Running services with a web address, in the order Paseo lists them. */
export function devServers(workspace: unknown): { name: string; url: string }[] {
  const scripts = (workspace as { scripts?: unknown } | null)?.scripts;
  if (!Array.isArray(scripts)) return [];
  return scripts.flatMap((script: { type?: unknown; scriptName?: unknown; lifecycle?: unknown; proxyUrl?: unknown; localProxyUrl?: unknown; port?: unknown; hostname?: unknown }) => {
    if (script.type !== "service" || script.lifecycle !== "running") return [];
    const address = typeof script.proxyUrl === "string" && script.proxyUrl ? script.proxyUrl : typeof script.localProxyUrl === "string" && script.localProxyUrl ? script.localProxyUrl : typeof script.port === "number" ? `http://localhost:${script.port}` : null;
    const url = address ? browserUrl(address) : null;
    return url ? [{ name: typeof script.scriptName === "string" ? script.scriptName : "service", url }] : [];
  });
}
