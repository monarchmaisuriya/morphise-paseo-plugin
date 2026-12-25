// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/takeover.ts
import { Platform } from "react-native";
import { hasHost, openNewWorkspace } from "./store";

/**
 * Takes over Paseo's own "New workspace" entry points on web and desktop:
 *  - clicks on the sidebar + and a project's "New workspace" row open the dialog instead;
 *  - any other navigation to Paseo's /new page (Cmd+N, menus) is undone and opens the dialog;
 *  - Paseo's built-in Cmd+N / Ctrl+N binding is cleared in its stored shortcut overrides, so from
 *    the next start Cmd+N reaches this plugin's own binding directly, without the page flashing.
 * Nothing here runs on native, and everything is undone by the returned cleanup except the
 * shortcut override, which `restoreBuiltinShortcut` removes when the user turns the takeover off.
 */

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface DomElement {
  closest(selector: string): DomElement | null;
  getAttribute(name: string): string | null;
}
interface DomEvent {
  target: unknown;
  preventDefault(): void;
  stopImmediatePropagation(): void;
}
type Listener = (event: DomEvent) => void;
declare const window: {
  addEventListener(type: string, listener: Listener, capture: boolean): void;
  removeEventListener(type: string, listener: Listener, capture: boolean): void;
  setTimeout(fn: () => void, ms: number): number;
};
declare const history: {
  pushState(data: unknown, unused: string, url?: string | null): void;
  back(): void;
};
declare const location: { pathname: string; search: string };
declare const localStorage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};
declare class URLSearchParams {
  constructor(init: string);
  get(name: string): string | null;
}

const isWeb = () => Platform.OS === "web" && typeof window !== "undefined";

const GLOBAL_BUTTON = '[data-testid="sidebar-global-new-workspace"]';
const PROJECT_ROW_PREFIX = "sidebar-project-new-workspace-row-";
const PROJECT_ROW = `[data-testid^="${PROJECT_ROW_PREFIX}"]`;

function asElement(target: unknown): DomElement | null {
  return target && typeof (target as DomElement).closest === "function" ? (target as DomElement) : null;
}

/** Click handler on window capture: runs before React's root listener sees the click. */
function interceptClick(event: DomEvent) {
  if (!hasHost()) return;
  const target = asElement(event.target);
  const hit = target?.closest(`${GLOBAL_BUTTON}, ${PROJECT_ROW}`);
  if (!hit) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const testId = hit.getAttribute("data-testid") ?? "";
  if (!testId.startsWith(PROJECT_ROW_PREFIX)) {
    openNewWorkspace();
    return;
  }
  // The row is keyed by Paseo's view key: `["<server>","<projectId>"]` for a single-host project,
  // or a cross-host key like `remote:github.com/owner/repo` that plugins cannot resolve. The
  // project group around the row is labelled with the project's display name; use that then.
  const viewKey = testId.slice(PROJECT_ROW_PREFIX.length);
  let projectId: string | null = null;
  try {
    const parsed = JSON.parse(viewKey);
    if (Array.isArray(parsed) && typeof parsed[1] === "string") projectId = parsed[1];
  } catch {
    // Not a placement key.
  }
  const projectName = hit.closest('[role="group"]')?.getAttribute("aria-label") ?? null;
  openNewWorkspace(projectId, projectName);
}

// Press handlers may also fire from pointer events; swallow those on the same targets.
function interceptPointer(event: DomEvent) {
  if (!hasHost()) return;
  if (asElement(event.target)?.closest(`${GLOBAL_BUTTON}, ${PROJECT_ROW}`)) event.stopImmediatePropagation();
}

const POINTER_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup"];

let installs = 0;
let unpatchHistory: (() => void) | null = null;

/** Returns the dialog's route back to where it came from when the app navigated to /new. */
function patchHistory() {
  const original = history.pushState;
  let active = true;
  const patched: typeof history.pushState = (data, unused, url) => {
    const from = location.pathname;
    original.call(history, data, unused, url);
    if (!active || location.pathname !== "/new" || from === "/new" || !hasHost()) return;
    const params = new URLSearchParams(location.search);
    // A draft id resumes a specific draft on Paseo's page; leave that flow alone.
    if (params.get("draftId")) return;
    const projectId = params.get("projectId");
    window.setTimeout(() => {
      history.back();
      openNewWorkspace(projectId);
    }, 0);
  };
  history.pushState = patched;
  // Something else may have wrapped pushState since; then this one stays in the chain and only passes calls on.
  unpatchHistory = () => {
    active = false;
    if (history.pushState === patched) history.pushState = original;
  };
}

export function installTakeover(): () => void {
  if (!isWeb()) return () => {};
  installs += 1;
  if (installs === 1) {
    window.addEventListener("click", interceptClick, true);
    for (const type of POINTER_EVENTS) window.addEventListener(type, interceptPointer, true);
    patchHistory();
    clearBuiltinShortcut();
  }
  return () => {
    installs -= 1;
    if (installs > 0) return;
    window.removeEventListener("click", interceptClick, true);
    for (const type of POINTER_EVENTS) window.removeEventListener(type, interceptPointer, true);
    unpatchHistory?.();
    unpatchHistory = null;
  };
}

/* ---------------- Paseo's stored shortcut overrides ---------------- */

const OVERRIDES_KEY = "@paseo:keyboard-shortcut-overrides";
const BUILTIN_BINDINGS = ["workspace-new-cmd-n-mac", "workspace-new-ctrl-n-non-mac"];
/** Which bindings this plugin cleared, so turning the takeover off only undoes its own edits. */
const MARKER_KEY = "@morphise-islands:cleared-bindings";

function readOverrides(): Record<string, string | null> {
  try {
    const parsed = JSON.parse(localStorage.getItem(OVERRIDES_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Clears Paseo's built-in New workspace binding unless the user already set it themselves. */
function clearBuiltinShortcut() {
  try {
    const overrides = readOverrides();
    const cleared = BUILTIN_BINDINGS.filter((id) => !(id in overrides));
    if (cleared.length === 0) return;
    for (const id of cleared) overrides[id] = null;
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    const previous: string[] = JSON.parse(localStorage.getItem(MARKER_KEY) ?? "[]");
    localStorage.setItem(MARKER_KEY, JSON.stringify([...new Set([...previous, ...cleared])]));
  } catch {
    // Storage unavailable: the history fallback still opens the dialog.
  }
}

/** Gives Cmd+N back to Paseo (from the next start) when the user turns the takeover off. */
export function restoreBuiltinShortcut() {
  if (!isWeb()) return;
  try {
    const cleared: string[] = JSON.parse(localStorage.getItem(MARKER_KEY) ?? "[]");
    if (cleared.length === 0) return;
    const overrides = readOverrides();
    for (const id of cleared) if (overrides[id] === null) delete overrides[id];
    if (Object.keys(overrides).length === 0) localStorage.removeItem(OVERRIDES_KEY);
    else localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    localStorage.removeItem(MARKER_KEY);
  } catch {
    // Nothing to restore.
  }
}
