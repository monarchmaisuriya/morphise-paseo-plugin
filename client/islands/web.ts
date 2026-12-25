// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/web.ts
import { Platform } from "react-native";
import { GLASS_ROOT } from "../glass/web";

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface StyleElement {
  id: string;
  textContent: string | null;
  remove(): void;
}
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface DomElement {
  parentElement: DomElement | null;
  children: ArrayLike<DomElement>;
  contains(other: DomElement): boolean;
  getBoundingClientRect(): Rect;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  querySelectorAll(selector: string): ArrayLike<DomElement>;
}
declare const location: { pathname: string; hash: string } | undefined;
declare const navigator: { userAgent: string } | undefined;
declare const window:
  | {
      setTimeout(fn: () => void, ms: number): number;
      paseoDesktop?: {
        window?: {
          getCurrentWindow?: () => { updateChrome?: (update: { trafficLightOffsetY?: number }) => Promise<unknown> };
        };
      };
    }
  | undefined;
declare function atob(data: string): string;
declare function getComputedStyle(el: DomElement): { display: string; flexDirection: string; position: string; borderBottomWidth: string };
declare function requestAnimationFrame(fn: () => void): number;
declare class MutationObserver {
  constructor(fn: () => void);
  observe(target: unknown, options: { childList?: boolean; subtree?: boolean; attributes?: boolean; attributeFilter?: string[] }): void;
  disconnect(): void;
}
declare const document:
  | {
      getElementById(id: string): StyleElement | null;
      createElement(tag: "style"): StyleElement;
      head: { appendChild(node: StyleElement): unknown };
      body: DomElement;
      querySelector(selector: string): DomElement | null;
      querySelectorAll(selector: string): ArrayLike<DomElement>;
    }
  | undefined;

const STYLE_ID = "morphise-islands";

export interface IslandPalette {
  /** The "sea" behind the islands. */
  sea: string;
  surface: string;
  border: string;
}

/**
 * Selectors use the wide desktop shell's stable test ids only:
 *   [wide-shell] > … > surface(row) > [leading-region-slot] (sidebar) · division gap · content
 * The content wrapper is `display: contents` (verified on 0.21.4), so the panel is its first child.
 * Nothing matches on phones or unknown structures, so those keep Paseo's own layout.
 */
/* ---------------- macOS desktop title bar ---------------- */

/**
 * Paseo's desktop app on macOS draws the traffic lights at x 16, y 14 + offset, with offset -4.
 * A full island gap would put them on the sidebar island's top edge. On that window the sidebar
 * island keeps a 6px margin at the top and left, and the lights move down so they sit 10px inside it,
 * level with the sidebar's own header icons, which the island margin pushes down too.
 */
const MAC_EDGE = 6;
const PASEO_TRAFFIC_LIGHT_OFFSET = -4;
// One more point down, and the window-level sidebar toggle half a point up, puts the lights, that
// toggle and the title island on one line (measured on a Retina Mac).
const macEdge = (gap: number) => Math.min(MAC_EDGE, gap);
const trafficLightOffset = (gap: number) => PASEO_TRAFFIC_LIGHT_OFFSET + macEdge(gap) + 1;

function desktopWindow() {
  if (typeof window === "undefined") return null;
  return window.paseoDesktop?.window?.getCurrentWindow?.() ?? null;
}

const isMacDesktop = () =>
  desktopWindow() !== null && typeof navigator !== "undefined" && /Macintosh|Mac OS X/.test(navigator.userAgent);

function setTrafficLightOffset(offset: number) {
  const win = desktopWindow();
  if (!win?.updateChrome || !isMacDesktop()) return;
  const apply = () => void win.updateChrome?.({ trafficLightOffsetY: offset }).catch(() => {});
  apply();
  // Paseo re-sends its own offset when the theme or appearance changes; land after it.
  window?.setTimeout(apply, 400);
}

function css(gap: number, palette: IslandPalette): string {
  const edge = isMacDesktop() ? macEdge(gap) : gap;
  const radius = gap + 6;
  const row = '[data-testid="wide-shell"] div:has(> [data-testid="leading-region-slot"])';
  const island = `
    border-radius: ${radius}px !important;
    overflow: hidden !important;
    /* One soft outline, drawn by the shadow, and a diffuse lift; no border on top of it. */
    border: 0 !important;
    box-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 6px 20px rgba(0,0,0,.07) !important;
    box-sizing: border-box !important;`;
  return `
${row} { background-color: ${palette.sea} !important; }
/* The slot is an island only while docked beside the workspace (see computeTags). */
${row} > [data-mi-sidebar] {
  margin: ${edge}px 0 ${gap}px ${edge}px !important;
  ${island}
}
${row} > [data-testid="leading-region-slot"] + div:not(:last-child) {
  background-color: transparent !important;
  border-right-color: transparent !important;
}
${row} > :last-child:not([data-testid="leading-region-slot"]) > :first-child {
  /* Same top edge as the sidebar, so every island is equally tall. */
  margin: ${edge}px ${gap}px ${gap}px !important;
  background-color: ${palette.surface} !important;
  ${island}
}
/* Sidebar closed: the workspace takes the window corner, with the same edge as the sidebar had. */
${row}:not(:has(> [data-mi-sidebar])) > :last-child:not([data-testid="leading-region-slot"]) > :first-child {
  margin-left: ${edge}px !important;
}
/* With the files panel open, the workspace and the panel become two islands (see tagSplits). */
${row} [data-mi-clear][data-mi-clear][data-mi-clear][data-mi-clear] {
  background-color: transparent !important;
  border-color: transparent !important;
  border-width: 0 !important;
  box-shadow: none !important;
  overflow: visible !important;
}
${row} [data-mi-divider] { opacity: 0 !important; }
[data-mi-edgeless][data-mi-edgeless] { border-color: transparent !important; }
${row} [data-mi-main] {
  background-color: ${palette.surface} !important;
  ${island}
}
${row} [data-mi-explorer] {
  margin-left: ${gap}px !important;
  ${island}
}
/* The files panel is nearly the sea's tone, so the 1px outline read as a stray line along it;
   the soft lift alone sets it apart. */
${row} [data-mi-explorer][data-mi-explorer] { box-shadow: 0 6px 20px rgba(0,0,0,.07) !important; }
/* No rule under the files panel's tabs: the tab row's own border and the 1px divider Paseo draws
   as the last child of the rail around it. */
${row} [data-mi-explorer] [data-testid="workspace-tabs-row"][data-testid="workspace-tabs-row"] { border-bottom-color: transparent !important; }
${row} [data-mi-explorer] :has(> * > [data-testid="workspace-tabs-row"]) > :last-child:not(:has([data-testid="workspace-tabs-row"])):empty { background-color: transparent !important; }
/* Settings renders in the shell's content area: drop that island, its own panes become islands. */
${row} > :last-child:not([data-testid="leading-region-slot"]) > :first-child:has([data-testid="settings-sidebar"]),
${row}:not(:has(> [data-mi-sidebar])) > :last-child:not([data-testid="leading-region-slot"]) > :first-child:has([data-testid="settings-sidebar"]) {
  margin: 0 !important;
  border-width: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  background-color: ${palette.sea} !important;
}
/* Settings: sidebar and detail pane as islands on the sea. */
[data-mi-sea] { background-color: ${palette.sea} !important; }
[data-mi-settings-side] {
  margin: ${edge}px 0 ${gap}px ${edge}px !important;
  ${island}
}
[data-mi-settings-detail] {
  margin: ${edge}px ${gap}px ${gap}px ${gap}px !important;
  background-color: ${palette.surface} !important;
  ${island}
}
${row} [data-testid="workspace-explorer-sidebar-resize-handle"] { background-color: transparent !important; }
/* Terminals run edge to edge in Paseo; inside a rounded island the first column and the corners
   got clipped. Room on every side, in the terminal's own background. */
${row} [data-terminal-scrollbar-root][data-terminal-scrollbar-root] {
  box-sizing: border-box !important;
  padding: 10px 8px 6px 14px !important;
}
/* Morphise's Glass: its backdrop is the sea, and the island is the glass pane itself instead of a frame around it. */
html[${GLASS_ROOT}] ${row} { background-color: transparent !important; }
html[${GLASS_ROOT}] ${row} > [data-mi-sidebar] { padding: 0 !important; }
html[${GLASS_ROOT}] ${row} > [data-mi-sidebar] > * { border-radius: ${radius}px !important; }
html[${GLASS_ROOT}] ${row} > :last-child:not([data-testid="leading-region-slot"]) { background-color: transparent !important; box-shadow: none !important; }
${row} [data-mi-titlebar] { right: ${Math.round(radius / 2) + 4}px !important; }
${
    // macOS desktop: the window-level sidebar toggle next to the traffic lights moves down with them.
    isMacDesktop() ? `\n[data-testid="menu-button"] { transform: translateY(${edge - 0.5}px) !important; }` : ""
  }`;
}

/* ---------------- Files panel ---------------- */

const TAGS = ["data-mi-edgeless", "data-mi-sea", "data-mi-settings-side", "data-mi-settings-detail", "data-mi-sidebar", "data-mi-clear", "data-mi-divider", "data-mi-main", "data-mi-explorer", "data-mi-titlebar", "data-mi-page"];
let observer: MutationObserver | null = null;
let scheduled = false;

// Within a border's width: the content island keeps a 1px border around the split until cleared.
const sameRect = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2 && Math.abs(a.width - b.width) <= 4 && Math.abs(a.height - b.height) <= 4;

/**
 * The files panel has no stable id above its own node, so find its structure at runtime:
 * walk up from [workspace-explorer-sidebar] to the first flex row (the split between the
 * workspace and the panel), tag the panel column, the workspace side and the divider, and clear
 * every wrapper that covers the split exactly (up to and including the content island), so the
 * gap between the two islands shows the sea.
 */
/**
 * Settings is its own full-window screen, outside the workspace shell: a row with the settings
 * sidebar and the detail pane. Both become islands on the sea, like the workspace.
 */
function tagSettings(tags: Map<DomElement, string>) {
  // Detail pages (a provider, a project) keep the previous settings screen mounted but hidden;
  // take the visible sidebar.
  const sides = document?.querySelectorAll('[data-testid="settings-sidebar"]') ?? [];
  let side: DomElement | null = null;
  for (let i = 0; i < sides.length; i += 1) if (sides[i].getBoundingClientRect().width >= 1) side = sides[i];
  if (!side) return;
  let column = side;
  let row: DomElement | null = null;
  for (let node = side.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.display === "contents") continue;
    if (style.flexDirection === "row" && node.getBoundingClientRect().width > side.getBoundingClientRect().width + 100) {
      row = node;
      break;
    }
    column = node;
  }
  if (!row) return;
  let detail: DomElement | null = null;
  let widest = 0;
  for (let c = 0; c < row.children.length; c += 1) {
    const child = row.children[c];
    if (child.contains(side)) continue;
    const width = child.getBoundingClientRect().width;
    if (width > widest) {
      detail = child;
      widest = width;
    }
  }
  if (!detail) return;
  tags.set(column === side ? side : column, "data-mi-settings-side");
  tags.set(detail, "data-mi-settings-detail");
  tagEdgeless(column === side ? side : column, tags);
  tagEdgeless(detail, tags);
  // The row and the wrappers that fill the window behind it show the sea.
  const rowRect = row.getBoundingClientRect();
  for (let node: DomElement | null = row; node; node = node.parentElement) {
    if (getComputedStyle(node).display === "contents") continue;
    if (!sameRect(node.getBoundingClientRect(), rowRect)) break;
    tags.set(node, "data-mi-sea");
  }
}

/**
 * Paseo draws its own pane separators (e.g. the sidebar's right border) on wrappers that fill an
 * island. Next to the island outline they read as a second border, so they are hidden.
 */
function tagEdgeless(root: DomElement, tags: Map<DomElement, string>) {
  const rect = root.getBoundingClientRect();
  let level: DomElement[] = [root];
  for (let depth = 0; depth < 12 && level.length; depth += 1) {
    const next: DomElement[] = [];
    for (const node of level) {
      for (let c = 0; c < node.children.length; c += 1) {
        const child = node.children[c];
        if (getComputedStyle(child).display === "contents") {
          next.push(child);
          continue;
        }
        if (!sameRect(child.getBoundingClientRect(), rect)) continue;
        if (!tags.has(child)) tags.set(child, "data-mi-edgeless");
        next.push(child);
      }
    }
    level = next;
  }
}

function computeTags(): Map<DomElement, string> {
  const tags = new Map<DomElement, string>();
  if (!document) return tags;
  tagSettings(tags);
  const shell = document.querySelector('[data-testid="wide-shell"]');
  if (!shell) return tags;
  // The sidebar slot is docked beside the workspace while open. Closed, it becomes an absolute
  // overlay layer over the whole window, which must not get an island frame.
  const slot = shell.querySelectorAll('[data-testid="leading-region-slot"]')[0] ?? null;
  if (slot && getComputedStyle(slot).position !== "absolute" && slot.getBoundingClientRect().width > 0) {
    tags.set(slot, "data-mi-sidebar");
    tagEdgeless(slot, tags);
  }
  // Desktop app: the files panel toggle lives in an absolute title-bar slot 4px from the right
  // edge, which lands on the island's rounded corner. Tag that slot so it can move inward.
  const toggles = shell.querySelectorAll('[data-testid="workspace-explorer-toggle"]');
  for (let i = 0; i < toggles.length; i += 1) {
    let node = toggles[i].parentElement;
    for (let depth = 0; node && depth < 3; depth += 1, node = node.parentElement) {
      if (getComputedStyle(node).position === "absolute") {
        tags.set(node, "data-mi-titlebar");
        break;
      }
    }
  }
  // The panel right of the sidebar, unless it holds panels of its own: the status bar sits at its foot (client/web.ts).
  const page = shell.querySelectorAll('div:has(> [data-testid="leading-region-slot"]) > :last-child:not([data-testid="leading-region-slot"]) > :first-child')[0];
  if (page && !tags.has(page)) tags.set(page, "data-mi-page");
  const explorers = shell.querySelectorAll('[data-testid="workspace-explorer-sidebar"]');
  for (let i = 0; i < explorers.length; i += 1) {
    const explorer = explorers[i];
    const explorerRect = explorer.getBoundingClientRect();
    if (explorerRect.width < 1) continue;
    let column = explorer;
    let split: DomElement | null = null;
    for (let node = explorer.parentElement; node && node !== shell; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "contents") continue;
      if (style.flexDirection === "row" && node.getBoundingClientRect().width > explorerRect.width + 40) {
        split = node;
        break;
      }
      column = node;
    }
    if (!split) continue;
    // The workspace side is the widest in-flow child. The desktop app also puts absolutely
    // positioned layers here (the title-bar toggle slot, drag overlays); skip those.
    let main: DomElement | null = null;
    let mainWidth = 0;
    for (let c = 0; c < split.children.length; c += 1) {
      const child = split.children[c];
      if (child.contains(explorer)) continue;
      const position = getComputedStyle(child).position;
      if (position === "absolute" || position === "fixed") continue;
      const width = child.getBoundingClientRect().width;
      if (width > 0 && width <= 2) tags.set(child, "data-mi-divider");
      else if (width > mainWidth) {
        main = child;
        mainWidth = width;
      }
    }
    if (!main) continue;
    tags.set(main, "data-mi-main");
    tags.set(column, "data-mi-explorer");
    tagEdgeless(main, tags);
    tagEdgeless(column, tags);
    const splitRect = split.getBoundingClientRect();
    for (let node: DomElement | null = split; node && node !== shell; node = node.parentElement) {
      if (getComputedStyle(node).display === "contents") continue;
      if (!sameRect(node.getBoundingClientRect(), splitRect)) break;
      tags.set(node, "data-mi-clear");
      // Full-size absolute layers next to the panels (the desktop app's title-bar drag surface)
      // would fill the gap between the islands; clear those too.
      for (let c = 0; c < node.children.length; c += 1) {
        const child = node.children[c];
        if (tags.has(child) || child.contains(explorer)) continue;
        const position = getComputedStyle(child).position;
        if ((position === "absolute" || position === "fixed") && sameRect(child.getBoundingClientRect(), splitRect)) {
          tags.set(child, "data-mi-clear");
        }
      }
    }
  }
  return tags;
}

function applyTags() {
  scheduled = false;
  if (!document) return;
  const next = computeTags();
  for (const tag of TAGS) {
    const tagged = document.querySelectorAll(`[${tag}]`);
    for (let i = 0; i < tagged.length; i += 1) if (next.get(tagged[i]) !== tag) tagged[i].removeAttribute(tag);
  }
  for (const [node, tag] of next) if (node.getAttribute(tag) === null) node.setAttribute(tag, "");
}

function scheduleTags() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(applyTags);
}

function startTagging() {
  if (observer || !document) return;
  observer = new MutationObserver(scheduleTags);
  // Opening and closing panels can change only styles, so watch those too.
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
  scheduleTags();
}

function stopTagging() {
  observer?.disconnect();
  observer = null;
  if (!document) return;
  for (const tag of TAGS) {
    const tagged = document.querySelectorAll(`[${tag}]`);
    for (let i = 0; i < tagged.length; i += 1) tagged[i].removeAttribute(tag);
  }
}

/** Applies or removes the island layer. No-op outside the web/Electron client. */
export function setIslands(enabled: boolean, gap: number, palette: IslandPalette) {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  // The Floating Islands plugin itself is installed and drawing: one of the two is enough.
  if (document.getElementById("paseo-floating-islands")) enabled = false;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ enabled, gap, palette }));
  } catch {}
  let style = document.getElementById(STYLE_ID);
  if (!enabled) {
    if (style) setTrafficLightOffset(PASEO_TRAFFIC_LIGHT_OFFSET);
    style?.remove();
    stopTagging();
    return;
  }
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = css(gap, palette);
  scheduleTags();
  setTrafficLightOffset(trafficLightOffset(gap));
  startTagging();
}

const CACHE_KEY = "@morphise-islands:last-islands";
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };

/**
 * Re-applies the last island config at plugin load. The live sync sits in the sidebar, which is not
 * mounted when the app starts on a full-window page such as Settings.
 */
export function restoreIslandsFromCache(): boolean {
  if (Platform.OS !== "web" || typeof document === "undefined") return false;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const cached = JSON.parse(raw) as { enabled?: boolean; gap?: number; palette?: IslandPalette };
    if (!cached.enabled || !cached.palette || typeof cached.gap !== "number") return false;
    setIslands(true, cached.gap, cached.palette);
    return true;
  } catch {
    return false;
  }
}

/* ---------------- Paseo's Command Center (Cmd+K) ---------------- */

const DIALOG_STYLE_ID = "morphise-islands-dialogs";

/**
 * Centers Paseo's Command Center in the window, like the New workspace dialog, and gives it the
 * same corners and shadow. Keyed to its stable `command-center-panel` test id; independent of
 * the island layout setting.
 */
export function installDialogStyle(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let style = document.getElementById(DIALOG_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = DIALOG_STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `
div:has(> [data-testid="command-center-panel"]) {
  justify-content: center !important;
  padding-top: 0 !important;
}
[data-testid="command-center-panel"] {
  border-radius: 16px !important;
  box-shadow: 0 16px 40px rgba(0,0,0,.28) !important;
}`;
  return () => document?.getElementById(DIALOG_STYLE_ID)?.remove();
}

export function removeIslands() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) setTrafficLightOffset(PASEO_TRAFFIC_LIGHT_OFFSET);
  document.getElementById(STYLE_ID)?.remove();
  stopTagging();
}

/**
 * The workspace on screen, read from the web route `/h/<server>/workspace/<id>` (ids that are not
 * URL-safe are `b64_` + base64url). Returns null on native, where the caller falls back to recency.
 */
export function activeWorkspaceIdFromRoute(): string | null {
  if (Platform.OS !== "web" || typeof location === "undefined") return null;
  const match = /^\/h\/[^/]+\/workspace\/([^/?#]+)/.exec(location.pathname);
  if (!match) return null;
  try {
    const segment = decodeURIComponent(match[1]);
    if (!segment.startsWith("b64_")) return segment;
    const b64 = segment.slice(4).replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    return decodeURIComponent(Array.from(binary, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
  } catch {
    return null;
  }
}
