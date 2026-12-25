import { Platform } from "react-native";
import { applyStyleSheet } from "../../web";
import { headerRow, watchDom, type DomElement, type WebDocument } from "./dom";
import { currentPrefs, subscribePrefs } from "../prefs";
import { FLOATING_HEADER_ROOT } from "../../islands/web";

declare const document: WebDocument;
declare const window: { addEventListener(type: "resize", listener: () => void): void; removeEventListener(type: "resize", listener: () => void): void };

// Paseo 0.18.1's ScreenHeader (packages/app/src/components/headers/screen-header.tsx): composer-dock-header holds an inner
// view, then the row with the bottom rule; the row's last child is the right-hand group (workspace-screen.tsx headerRight:
// plugin header buttons, scripts, Open in editor, git actions, the Explorer toggle). Workspaces, Settings and plugin
// screens all draw it.
const FRAME = '[data-testid="composer-dock-header"]';
const ROW = "data-morphise-header";
const RIGHT = "data-morphise-header-right";
const DIVIDER = "data-morphise-header-divider";
const HIDDEN = "data-morphise-header-hidden";
const seen = new Set<string>();

/** Paseo's own header buttons, by the testID inside each (Paseo 0.18.1). Plugin buttons are matched by their title. */
export const HEADER_BUILTINS = [
  { id: "scripts", label: "Scripts", selector: '[data-testid="workspace-scripts-button"]' },
  { id: "editor", label: "Open in editor", selector: '[data-testid="workspace-open-in-editor-primary"]' },
  { id: "git", label: "Git actions (commit, push, Archive workspace)", selector: '[data-testid="changes-primary-cta"], [data-testid="changes-overflow-menu"], [data-testid="changes-actions-menu-trigger"]' },
  { id: "explorer", label: "Explorer toggle", selector: '[data-testid="workspace-explorer-toggle"]' },
] as const;
export const PLUGIN_BUTTON = "plugin:";

// The Explorer panel's tab row (Paseo 0.21.1 workspace-desktop-tabs-row.tsx with host "explorer").
const EXPLORER_TABS = '[data-testid="workspace-explorer-sidebar"] [data-testid="workspace-tabs-row"]';
export const EXPLORER_TABS_DROP = 4;
export const SCREEN_HEADER_CSS = `
[data-morphise-tabs-balanced] > * { translate: 0 var(--morphise-tabs-offset, 0px); }
[data-morphise-header-even] > * { translate: 0 var(--morphise-header-shift, 0px); }
[${ROW}][${DIVIDER}="off"] { border-bottom-color: transparent !important; }
[${RIGHT}="hidden"], [${HIDDEN}] { display: none !important; }
[${RIGHT}] { padding-top: var(--morphise-header-top, 0px); }
/* The Explorer panel on the right (workspace-explorer-sidebar) holds its own tab row (Files, Changes) under the window's top
   edge: no rule under it, the tree below follows straight on; and its tabs sit 4px lower, clear of that edge. The row keeps
   its height and centres its tabs, so twice the drop goes on top. */
${EXPLORER_TABS} { border-bottom-color: transparent !important; padding-top: ${EXPLORER_TABS_DROP * 2}px; box-sizing: border-box; }
/* Paseo also draws the tab rail's own divider (explorer-sidebar.tsx tabRailDivider): an empty 1px view, the last child of the
   rail that holds the tab row, with no testID and only class styles. Of the panel's elements holding the tab row, only that
   rail ends in an empty child. */
[data-testid="workspace-explorer-sidebar"] :has(> * [data-testid="workspace-tabs-row"]) > :empty:last-child { display: none !important; }
`;

// The button's own slot in the right group: the child of the group (or of the plugin toolbar inside it) that holds it.
function slotOf(group: DomElement, element: DomElement): DomElement | null {
  let slot: DomElement | null = element;
  while (slot && slot.parentElement && slot.parentElement !== group && slot.parentElement.getAttribute("role") !== "toolbar") slot = slot.parentElement;
  return slot && slot !== group ? slot : null;
}

export function installScreenHeader() {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let tagged = new Map<DomElement, Map<string, string>>();
  let styled = new Map<DomElement, string>();
  let clearStyle: (() => void) | null = null;
  const balanced = new Set<DomElement>();

  const unbalance = () => {
    for (const row of balanced) { row.removeAttribute('data-morphise-tabs-balanced'); row.style.removeProperty('--morphise-tabs-offset'); row.removeAttribute('data-morphise-header-even'); row.style.removeProperty('--morphise-header-shift'); }
    balanced.clear();
  };

  const sync = () => {
    // A workspace header stacks the title row (title and its buttons) over the tab row. Space them evenly: the gap from the
    // header's top to the buttons, from the buttons to the tabs, and from the tabs to the tab row's foot are all equal. Both
    // rows move by a translate, measured from where Paseo put them (the previous translate taken off), so the result does not
    // depend on padding such as "Space above the buttons".
    // While Islands floats the header (client/islands/web.ts), it places these rows itself.
    const floating = document.querySelector(`html[${FLOATING_HEADER_ROOT}]`) !== null;
    if (floating) unbalance();
    for (const row of floating ? [] : Array.from(document.querySelectorAll('[data-testid="workspace-tabs-row"]'))) {
      const tab = row.querySelector('[data-testid^="workspace-tab-agent_"], [data-testid^="workspace-tab-terminal_"], [data-testid^="workspace-tab-file_"], [data-testid^="workspace-tab-browser_"]');
      if (!tab) continue;
      let scope = row.parentElement;
      while (scope && !scope.querySelector(FRAME)) scope = scope.parentElement;
      const frame = scope?.querySelector(FRAME);
      const header = frame ? headerRow(frame) : null;
      const right = header && header.children.length >= 2 ? header.lastElementChild : null;
      if (!frame || !header || !right) continue;
      const shifted = (element: DomElement, name: string) => Number.parseFloat(element.style.getPropertyValue(name)) || 0;
      const lift = shifted(header, "--morphise-header-shift"), drop = shifted(row, "--morphise-tabs-offset");
      const slots = Array.from(right.children).map((slot) => slot.getBoundingClientRect()).filter((box) => box.height > 0);
      if (!slots.length) continue;
      const top = frame.getBoundingClientRect().top, bottom = row.getBoundingClientRect().bottom;
      const buttonsTop = Math.min(...slots.map((box) => box.top)) - lift, buttonsHeight = Math.max(...slots.map((box) => box.bottom)) - buttonsTop - lift;
      const chip = tab.getBoundingClientRect(), chipTop = chip.top - drop;
      const gap = (bottom - top - buttonsHeight - chip.height) / 3;
      if (gap < 0) continue;
      const half = (value: number) => `${Math.round(value * 2) / 2}px`;
      const headerShift = half(top + gap - buttonsTop), tabsOffset = half(top + gap + buttonsHeight + gap - chipTop);
      if (header.style.getPropertyValue("--morphise-header-shift") !== headerShift) header.style.setProperty("--morphise-header-shift", headerShift);
      if (!header.hasAttribute("data-morphise-header-even")) header.setAttribute("data-morphise-header-even", "");
      if (row.style.getPropertyValue("--morphise-tabs-offset") !== tabsOffset) row.style.setProperty("--morphise-tabs-offset", tabsOffset);
      if (!row.hasAttribute("data-morphise-tabs-balanced")) row.setAttribute("data-morphise-tabs-balanced", "");
      balanced.add(row); balanced.add(header);
    }
    const prefs = currentPrefs();
    const next = new Map<DomElement, Map<string, string>>();
    const nextStyled = new Map<DomElement, string>();
    const put = (element: DomElement, name: string, value: string) => next.set(element, (next.get(element) ?? new Map()).set(name, value));
    const hidden = new Set(prefs.headerHidden);
    for (const button of Array.from(document.querySelectorAll(`${FRAME} [role="toolbar"] [role="button"][aria-label]`))) seen.add(button.getAttribute("aria-label")!);
    const active = !prefs.headerDivider || !prefs.headerButtons || hidden.size > 0 || prefs.headerButtonsTop > 0;
    if (active) {
      for (const frame of Array.from(document.querySelectorAll(FRAME))) {
        const row = headerRow(frame);
        if (!row) continue;
        put(row, ROW, "");
        if (!prefs.headerDivider) put(row, DIVIDER, "off");
        // The right group is the row's last child, only when a left group sits before it.
        const right = row.children.length >= 2 ? row.lastElementChild : null;
        if (!right) continue;
        put(right, RIGHT, prefs.headerButtons ? "" : "hidden");
        if (prefs.headerButtonsTop > 0 && !floating) nextStyled.set(right, `${prefs.headerButtonsTop}px`);
        // ScreenHeader wraps workspace-screen's headerRight in its own right group. Find the group of action slots,
        // not the single wrapper around all of them, so hiding Git cannot hide every neighbouring button too.
        const actions = right.children.length === 1 && right.firstElementChild && !right.firstElementChild.matches('[role="button"], [role="toolbar"]') ? right.firstElementChild : right;
        for (const builtin of HEADER_BUILTINS) {
          if (!hidden.has(builtin.id)) continue;
          for (const element of Array.from(right.querySelectorAll(builtin.selector))) {
            const slot = slotOf(actions, element);
            if (slot) put(slot, HIDDEN, builtin.id);
          }
        }
        // Plugin buttons sit in Paseo's toolbar, each a button named by its title.
        for (const button of Array.from(right.querySelectorAll('[role="toolbar"] [role="button"][aria-label]'))) {
          const title = button.getAttribute("aria-label") ?? "";
          if (!hidden.has(PLUGIN_BUTTON + title)) continue;
          const slot = slotOf(right, button);
          if (slot) put(slot, HIDDEN, PLUGIN_BUTTON + title);
        }
      }
    }
    for (const [element, names] of tagged) for (const name of names.keys()) if (!next.get(element)?.has(name)) element.removeAttribute(name);
    for (const [element, names] of next) for (const [name, value] of names) if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    for (const element of styled.keys()) if (!nextStyled.has(element)) element.style.removeProperty("--morphise-header-top");
    for (const [element, value] of nextStyled) if (element.style.getPropertyValue("--morphise-header-top") !== value) element.style.setProperty("--morphise-header-top", value);
    tagged = next;
    styled = nextStyled;
    if (!clearStyle) clearStyle = applyStyleSheet(SCREEN_HEADER_CSS);
  };

  sync();
  window.addEventListener("resize", sync);
  const unsubscribe = subscribePrefs(sync);
  return watchDom({ settled: sync }, () => {
    unsubscribe();
    window.removeEventListener("resize", sync);
    unbalance();
    for (const [element, names] of tagged) for (const name of names.keys()) element.removeAttribute(name);
    for (const element of styled.keys()) element.style.removeProperty("--morphise-header-top");
    tagged = new Map();
    styled = new Map();
    clearStyle?.(); clearStyle = null;
  });
}

/** Plugin header buttons seen in this window since it opened, by title, so Settings can offer each one. */
export const seenPluginHeaderButtons = () => [...seen];
