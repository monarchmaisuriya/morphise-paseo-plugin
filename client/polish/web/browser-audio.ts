// Adapted from kueronya/mute-inactive-browsers (MIT, see NOTICE.md).
// Morphise uses its profile for preferences and starts watching only when enabled.
import type { Prefs } from "../../../shared/polish/prefs";
import type { PluginClientContext } from "@getpaseo/plugin/client";

// Paseo renders workspace panels and Electron guests in separate parts of the document.
const deck = "workspace-deck-entry-";
const panels = '[data-testid^="' + deck + '"]';
const guestAttribute = "data-paseo-browser-id";
const guestSelector = `webview[${guestAttribute}]` as const;
const guestEvents = ["did-attach", "dom-ready", "media-started-playing"];
// A reloaded client can take over a pending restore on the same webview.
const pendingRestore = Symbol.for("mute-inactive-browsers.pendingRestore");

interface Browser extends HTMLElement {
  [pendingRestore]?: { guestId: number; cancel(): void };
  getWebContentsId(): number;
  isAudioMuted(): boolean;
  setAudioMuted(value: boolean): void;
}
type MuteMode = Prefs["browserAudio"];
type ActiveMode = Exclude<MuteMode, "never">;

interface BrowserTab {
  workspaceId: string;
  active: boolean;
}

interface Workspaces {
  owners: WeakMap<Browser, BrowserTab>;
  active?: string;
}

export function browserAudio(client: PluginClientContext) {
  const workspaces: Workspaces = { owners: new WeakMap() };
  let watch: ReturnType<typeof watchWorkspaces>;
  let generation = 0;
  let current: MuteMode = "never";
  function dispose() {
    generation++;
    current = "never";
    watch?.stop();
    watch = undefined;
  }
  function setMode(mode: MuteMode) {
    if (mode === current) return;
    if (mode === "never") return dispose();
    if (typeof (document.createElement("webview") as Browser).setAudioMuted !== "function") return;
    current = mode;
    if (watch) return watch.setMode(mode);
    const start = ++generation;
    void client.paseo.hosts.list().then(({ self }) => {
      if (start !== generation) return;
      watch = watchWorkspaces(client, self.serverId, workspaces, mode, (error) => {
        watch = undefined;
        current = "never";
        console.warn("[morphise] Browser audio could not read the workspace layout", error);
      });
    }, (error) => {
      if (start !== generation) return;
      current = "never";
      console.warn("[morphise] Browser audio could not identify the host", error);
    });
  }
  return { setMode, dispose };
}

// A detached guest is gone. For a live one, allow a short recovery window
// without keeping the controller or its workspace subscriptions alive.
function retryRestore(browser: Browser, guestId: number) {
  function cancel() {
    clearTimeout(deadline);
    for (const event of guestEvents) browser.removeEventListener(event, retry);
    delete browser[pendingRestore];
  }
  function retry() {
    try {
      if (browser.isConnected && browser.getWebContentsId() === guestId)
        browser.setAudioMuted(false);
    } catch {
      return false;
    }
    cancel();
    return true;
  }
  const deadline = setTimeout(() => {
    if (!retry()) cancel();
  }, 5000);
  browser[pendingRestore] = { guestId, cancel };
  for (const event of guestEvents) browser.addEventListener(event, retry);
}

function watchWorkspaces(
  client: PluginClientContext,
  serverId: string,
  workspaces: Workspaces,
  mode: ActiveMode,
  onFailure: (error: unknown) => void,
) {
  const prefix = deck + serverId + ":";
  const { owners } = workspaces;
  const selector = panels + ", " + guestSelector;
  const subscriptions = new Map<string, () => void>();
  const tracked = new Map<Browser, () => void>();
  const muted = new Map<Browser, number>();
  let queued = false;
  let stopped = false;

  function update(browser: Browser, recheck = false) {
    const owner = owners.get(browser);
    if (!owner) return;
    try {
      if (
        owner.workspaceId !== workspaces.active ||
        (mode === "workspaces-and-tabs" && !owner.active)
      ) {
        // Avoid synchronous Electron calls on title changes for already muted tabs.
        if (!recheck && muted.has(browser)) return;
        if (!browser.isAudioMuted()) {
          const guestId = browser.getWebContentsId();
          browser.setAudioMuted(true);
          muted.set(browser, guestId);
        }
      } else {
        restore(browser);
      }
    } catch {
      // Electron can announce did-attach before its guest is usable. Retry on dom-ready or playback.
    }
  }

  function restore(browser: Browser) {
    const guestId = muted.get(browser);
    if (guestId === undefined) return;
    if (browser.getWebContentsId() === guestId) browser.setAudioMuted(false);
    muted.delete(browser);
  }

  function release(browser: Browser, listener: () => void) {
    for (const event of guestEvents)
      browser.removeEventListener(event, listener);
    try {
      restore(browser);
    } catch {
      const guestId = muted.get(browser);
      if (browser.isConnected && guestId !== undefined)
        retryRestore(browser, guestId);
      muted.delete(browser);
    }
    tracked.delete(browser);
  }

  function schedule() {
    if (queued || stopped) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (!stopped) run();
    });
  }

  const visibility = new MutationObserver(schedule);
  function refresh() {
    visibility.disconnect();
    const browsers = new Set(
      Array.from(document.querySelectorAll<Browser>(guestSelector)),
    );
    for (const [browser, listener] of tracked) {
      if (!browsers.has(browser)) release(browser, listener);
    }
    const mounted = new Set<string>();
    const byId = new Map<string, BrowserTab>();
    // Settings hides the whole deck. Preserve the workspace we came from only
    // on that route. A visible workspace on another host must silence this host.
    let active = /^\/settings(?:\/|$)/.test(window.location.pathname)
      ? workspaces.active
      : undefined;
    if (browsers.size) {
      for (const panel of Array.from(document.querySelectorAll(panels))) {
        const key = panel.getAttribute("data-testid");
        const id = key?.startsWith(prefix)
          ? key.slice(prefix.length)
          : undefined;
        visibility.observe(panel, {
          attributeFilter: ["style", "class", "data-testid"],
        });
        if (getComputedStyle(panel).display !== "none") active = id;
        if (!id) continue;
        mounted.add(id);
        const layout = client.workspaceLayout(id);
        if (!subscriptions.has(id))
          subscriptions.set(id, layout.subscribe(schedule));
        const { panes, tabs } = layout.get();
        const activeTabs = new Set(panes.map((pane) => pane.activeTabId));
        for (const tab of tabs) {
          const browserId = tab.params?.browserId;
          if (tab.panelId === "paseo/browser" && typeof browserId === "string")
            byId.set(browserId, {
              workspaceId: id,
              active: activeTabs.has(tab.id),
            });
        }
      }
    }
    workspaces.active = active;
    for (const [id, unsubscribe] of subscriptions) {
      if (!mounted.has(id)) {
        unsubscribe();
        subscriptions.delete(id);
      }
    }
    for (const browser of browsers) {
      const id = browser.getAttribute(guestAttribute);
      const tab = id && byId.get(id);
      if (tab) owners.set(browser, tab);
      if (!owners.has(browser)) continue;
      if (!tracked.has(browser)) {
        const pending = browser[pendingRestore];
        if (pending) {
          pending.cancel();
          muted.set(browser, pending.guestId);
        }
        const listener = () => update(browser, true);
        tracked.set(browser, listener);
        for (const event of guestEvents)
          browser.addEventListener(event, listener);
      }
      update(browser);
    }
  }

  function relevant(nodes: NodeList) {
    return Array.from(nodes).some(
      (node) => node instanceof Element && (node.matches(selector) || node.querySelector(selector)),
    );
  }
  const tree = new MutationObserver((changes) => {
    if (
      changes.some(
        (change) =>
          relevant(change.addedNodes) || relevant(change.removedNodes),
      )
    )
      schedule();
  });
  function stop() {
    stopped = true;
    tree.disconnect();
    visibility.disconnect();
    for (const unsubscribe of subscriptions.values()) unsubscribe();
    for (const [browser, listener] of tracked) release(browser, listener);
  }

  function run(initial = false) {
    try {
      if (initial)
        tree.observe(document.body, { subtree: true, childList: true });
      refresh();
    } catch (error) {
      stop();
      onFailure(error);
    }
  }
  run(true);
  if (stopped) return;
  return {
    stop,
    setMode(next: ActiveMode) {
      mode = next;
      for (const browser of tracked.keys()) update(browser);
    },
  };
}
