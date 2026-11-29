import { Platform } from "react-native";
import { applyStyleSheet } from "../../web";
import { watchDom, type DomElement, type WebDocument } from "./dom";
import { currentPrefs, subscribePrefs } from "../prefs";

declare const document: WebDocument;

// Paseo 0.18.1's desktop sidebar (packages/app/src/components/left-sidebar.tsx): a border box holding the chrome row, the
// nav scroll with its header rows, a separator, the sidebar view slot, the callout, the footer and the resize handle.
const NAV_SCROLL = '[data-testid="sidebar-nav-scroll"]';
const FOOTER = '[data-testid="sidebar-footer"]';
const SEPARATOR = '[data-testid="sidebar-nav-separator"]';
const ROW = '[data-testid][role="button"]';
const RESIZE_HANDLE = '[data-testid="left-sidebar-resize-handle"]';
// A plugin's multi-row block (Botwise's Bots list) is not navigation and cannot shrink to an icon, so the rail stays off
// while one is in the navigation and Paseo's own layout (with Morphise's Split or Tiles) shows it at full width.
const BLOCK = "[data-morphise-nav-block]";

// Whether the rail is on screen right now, so the navigation restyle steps aside only then (and still applies when the
// rail setting is on but the sidebar is too narrow or an overlay).
let railApplied = false;
const railListeners = new Set<() => void>();
const notifyRail = () => { for (const listener of railListeners) listener(); };
export const sidebarRailApplied = () => railApplied;
export function subscribeSidebarRail(listener: () => void) {
  railListeners.add(listener);
  return () => { railListeners.delete(listener); };
}
// Below this the sidebar is a phone or a narrow overlay: Paseo's own layout stays.
const MIN_WIDTH = 240;
const RAIL_WIDTH = 52;

// The nav scroll is pulled out of the flow into a fixed-width column on the left; the view slot, callout and footer shift
// right of it and the view slot takes the height the nav used. The chrome row (and the Windows/Linux drag strip) stays at
// full width above both, because macOS's window buttons are 78px wide (Paseo constants/layout.ts
// DESKTOP_TRAFFIC_LIGHT_WIDTH), wider than the rail. The resize handle is absolutely positioned by Paseo and is left alone.
export const SIDEBAR_RAIL_CSS = `
[data-morphise-rail="box"] { position: relative; box-sizing: border-box; }
[data-morphise-rail="box"] > :is([data-morphise-rail="content"], [data-morphise-rail="after"]) { margin-left: ${RAIL_WIDTH}px !important; min-width: 0; }
[data-morphise-rail="box"] > [data-morphise-rail="nav"] { position: absolute !important; left: 0; top: var(--morphise-rail-top, 0px); bottom: 0; width: ${RAIL_WIDTH}px !important; max-height: none !important; overflow-y: auto; overflow-x: hidden; border-right: 1px solid var(--colors-border); box-sizing: border-box; padding-top: 8px; z-index: 1; }
[data-morphise-rail="box"] > [data-morphise-rail="separator"] { display: none !important; }
[data-morphise-rail="box"] > [data-morphise-rail="content"] { flex: 1 1 auto !important; min-height: 0 !important; }
[data-morphise-rail="nav"] [data-morphise-rail="group"] { display: flex !important; flex-direction: column !important; align-items: center !important; gap: 4px !important; padding: 0 !important; }
[data-morphise-rail="nav"] [data-morphise-rail="frame"] { width: 40px !important; min-width: 0 !important; max-width: 40px !important; padding: 0 !important; margin: 0 !important; position: relative; }
[data-morphise-rail="nav"] [data-morphise-rail="frame"] > * { width: 40px !important; min-width: 0 !important; }
[data-morphise-rail="nav"] [data-morphise-rail="wrap"] { width: 40px !important; min-width: 0 !important; max-width: 40px !important; padding: 0 !important; margin: 0 !important; display: flex !important; justify-content: center !important; align-items: center !important; position: relative; }
[data-morphise-rail="row"] { width: 36px !important; min-width: 36px !important; max-width: 36px !important; height: 36px !important; min-height: 36px !important; padding: 0 !important; justify-content: center !important; align-items: center !important; gap: 0 !important; flex: 0 0 auto !important; border-radius: 8px; margin: 0 auto !important; }
[data-morphise-rail="row"]:focus-visible { outline: 2px solid var(--colors-foreground); outline-offset: -2px; }
[data-morphise-rail="row"][aria-selected="true"] { background-color: var(--colors-surface2); }
[data-morphise-rail="row"] > :not(svg):not(:first-child) { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }
[data-morphise-rail="badge"] { position: absolute !important; top: 0 !important; right: 0 !important; left: auto !important; bottom: auto !important; width: auto !important; padding: 0 3px !important; min-width: 14px; height: 14px; display: flex !important; align-items: center; justify-content: center; border-radius: 7px; background: var(--colors-surface2); font-size: 10px !important; line-height: 14px !important; pointer-events: none; }
[data-morphise-rail="badge"] * { font-size: 10px !important; line-height: 14px !important; padding: 0 !important; transform: none !important; }
`;

export function installSidebarRail() {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const tagged = new Map<DomElement, string>();
  const titled = new Set<DomElement>();
  const styled = new Set<DomElement>();
  let clearStyle: (() => void) | null = null;

  const clear = () => {
    for (const element of tagged.keys()) element.removeAttribute("data-morphise-rail");
    tagged.clear();
    for (const row of titled) row.removeAttribute("title");
    titled.clear();
    for (const element of styled) element.style.removeProperty("--morphise-rail-top");
    styled.clear();
    if (railApplied) { railApplied = false; notifyRail(); }
  };

  // The box that holds both the nav scroll and the footer, as a direct-child parent of each.
  const findBox = (nav: DomElement): DomElement | null => {
    for (let box = nav.parentElement; box && box !== document.documentElement; box = box.parentElement) {
      if (box.querySelector(FOOTER)) return box;
    }
    return null;
  };
  const childOf = (box: DomElement, element: DomElement): DomElement | null => {
    let child: DomElement | null = element;
    while (child && child.parentElement !== box) child = child.parentElement;
    return child;
  };

  const sync = () => {
    const wanted = new Map<DomElement, string>();
    const wantedTitles = new Map<DomElement, string>();
    const wantedStyle = new Map<DomElement, string>();
    const nav = currentPrefs().sidebarRail ? document.querySelector(NAV_SCROLL) : null;
    const box = nav ? findBox(nav) : null;
    const navChild = box && nav ? childOf(box, nav) : null;
    const footerChild = box ? childOf(box, box.querySelector(FOOTER)!) : null;
    // Only the docked desktop sidebar has Paseo's resize handle; overlays and phones do not (left-sidebar.tsx:953-960).
    const docked = box?.querySelector(RESIZE_HANDLE) ?? null;
    const hasBlock = Boolean(nav?.querySelector(BLOCK));
    if (nav && box && navChild && footerChild && docked && !hasBlock && box.getBoundingClientRect().width >= MIN_WIDTH) {
      wanted.set(box, "box");
      wanted.set(navChild, "nav");
      const children = Array.from(box.children);
      const navIndex = children.indexOf(navChild);
      // The rail starts below the chrome row so it never sits under macOS's window buttons.
      const lead = navIndex > 0 ? children[navIndex - 1]! : null;
      const top = lead ? Math.max(0, Math.round(lead.getBoundingClientRect().bottom - box.getBoundingClientRect().top)) : 0;
      wantedStyle.set(box, `${top}px`);
      let contentPlaced = false;
      children.forEach((child, index) => {
        if (child === navChild) return;
        // Before the nav: the chrome row, kept above the list in the content column.
        if (index < navIndex) return void wanted.set(child, "lead");
        if (child.matches(SEPARATOR)) return void wanted.set(child, "separator");
        // The first child after the nav (the view slot) takes the stretching row; the rest (callout, footer) follow it.
        wanted.set(child, contentPlaced ? "after" : "content");
        contentPlaced = true;
      });
      const rows = Array.from(nav.querySelectorAll(ROW));
      const group = rows[0]?.parentElement ? (() => {
        // The group is the nearest ancestor that holds every row.
        let candidate: DomElement | null = rows[0]!.parentElement;
        while (candidate && candidate !== nav && rows.some((row) => !candidate!.querySelector(`[data-testid="${row.getAttribute("data-testid")}"]`))) candidate = candidate.parentElement;
        return candidate;
      })() : null;
      if (group && group !== nav) wanted.set(group, "group");
      for (const row of rows) {
        wanted.set(row, "row");
        // The frame is the row's outermost wrapper inside the group: it carries the badge and fixes the width.
        // Every wrapper in between (plugin rows add a padded one) is centred at the same width, so all icons line up.
        let frame: DomElement | null = row.parentElement;
        while (frame && frame.parentElement && frame.parentElement !== group && frame.parentElement !== nav) {
          wanted.set(frame, "wrap");
          frame = frame.parentElement;
        }
        if (frame && frame !== group) wanted.set(frame, "frame");
        // A tooltip from the row's own label, unless Paseo already gave the row a title of its own.
        const label = row.getAttribute("aria-label");
        if (label && (titled.has(row) || !row.hasAttribute("title"))) wantedTitles.set(row, label);
        const trailing = row.nextElementSibling;
        if (trailing && trailing.textContent?.trim()) wanted.set(trailing, "badge");
      }
    }
    if (wanted.size) clearStyle ??= applyStyleSheet(SIDEBAR_RAIL_CSS);
    else { clearStyle?.(); clearStyle = null; }
    for (const element of tagged.keys()) if (!wanted.has(element)) element.removeAttribute("data-morphise-rail");
    for (const [element, value] of wanted) if (element.getAttribute("data-morphise-rail") !== value) element.setAttribute("data-morphise-rail", value);
    tagged.clear();
    for (const [element, value] of wanted) tagged.set(element, value);
    for (const row of titled) if (!wantedTitles.has(row)) row.removeAttribute("title");
    titled.clear();
    for (const [row, title] of wantedTitles) {
      if (row.getAttribute("title") !== title) row.setAttribute("title", title);
      titled.add(row);
    }
    for (const element of styled) if (!wantedStyle.has(element)) element.style.removeProperty("--morphise-rail-top");
    styled.clear();
    for (const [element, top] of wantedStyle) {
      if (element.style.getPropertyValue("--morphise-rail-top") !== top) element.style.setProperty("--morphise-rail-top", top);
      styled.add(element);
    }
    const applied = wanted.size > 0;
    if (applied !== railApplied) { railApplied = applied; notifyRail(); }
  };

  sync();
  const unsubscribe = subscribePrefs(sync);
  return watchDom({ settled: sync }, () => { unsubscribe(); clearStyle?.(); clearStyle = null; clear(); });
}
