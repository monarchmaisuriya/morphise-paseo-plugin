import type { AgentRef, PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { Platform } from "react-native";
import { emptyNavHistory, stepPlace, visitPlace, type NavHistory } from "../shared/nav-history";
import { watchDom, type DomElement, type WebDocument } from "./polish/web/dom";
import { applyStyleSheet } from "./web";

declare const document: WebDocument & { createElementNS(ns: string, tag: string): DomElement };

// Back and Forward buttons in the top row of Paseo's desktop sidebar, the row beside macOS's window buttons. Paseo 0.21 puts
// Search and New workspace at that row's right end (left-sidebar.tsx, DesktopSidebarTopChrome); the buttons go just left of
// them, else at the right end. The plugin API has no slot there and no navigation history, so Morphise's sidebar view records
// the chats and workspaces it sees become active and adds two plain buttons to the row. They show only on the desktop layout, while Morphise's view is the
// sidebar view in use.
type Ref = AgentRef | WorkspaceRef;

const FOOTER = '[data-testid="sidebar-footer"]';
const NAV = "data-morphise-nav";
const TOP_ACTION = '[data-testid="sidebar-search"], [data-testid="sidebar-global-new-workspace"]';
const ARROW = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
// Lucide "chevron-left" and "chevron-right" (ISC), as in Paseo's own headers.
const BACK_ICON = ARROW("m15 18-6-6 6-6");
const FORWARD_ICON = ARROW("m9 18 6-6-6-6");

export const NAV_BUTTONS_CSS = `
[${NAV}="group"][${NAV}-place="end"] { position: absolute; right: 8px; top: 0; bottom: 0; }
[${NAV}="group"][${NAV}-place="before-actions"] { position: relative; margin-right: 4px; flex: 0 0 auto; }
[${NAV}="group"] { display: flex; align-items: center; gap: 2px; z-index: 2; -webkit-app-region: no-drag; }
[${NAV}="group"] > button { width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--colors-foreground-muted); cursor: pointer; -webkit-app-region: no-drag; }
[${NAV}="group"] > button:hover:not(:disabled) { background: var(--colors-surface-sidebar-hover, var(--colors-surface2)); color: var(--colors-foreground); }
[${NAV}="group"] > button:disabled { opacity: 0.35; cursor: default; }
`;

let history: NavHistory<Ref> = emptyNavHistory<Ref>();
let open: ((place: { kind: "agent" | "workspace"; ref: Ref }) => void) | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** Goes one step back (-1) or forward (+1) through the places opened; false at either end or before the sidebar view is shown. */
export function stepNavigation(by: -1 | 1): boolean {
  const step = stepPlace(history, by);
  if (!step || !open) return false;
  history = step.history;
  open(step.place);
  changed();
  return true;
}

/**
 * The top row of the desktop sidebar. As the sidebar rail finds it: the sidebar box is the nearest ancestor of the nav rows (or,
 * with no nav rows, the plugin view) that also holds Paseo's footer; the child before the nav is the drag area, whose first child
 * is the chrome row.
 */
function chromeRow(): DomElement | null {
  const anchor = document.querySelector('[data-testid="sidebar-nav-scroll"]') ?? document.querySelector('[data-testid="plugin-sidebar-view"]');
  let box = anchor?.parentElement ?? null;
  while (box && !box.querySelector(FOOTER)) box = box.parentElement;
  if (!box || !anchor) return null;
  let child: DomElement | null = anchor;
  while (child && child.parentElement !== box) child = child.parentElement;
  const row = child?.previousElementSibling?.firstElementChild ?? null;
  // Paseo draws the chrome row only on the desktop window; a phone or overlay sidebar has a thin drag strip (or nothing) there.
  if (!row || row.getAttribute("data-testid") === "sidebar-nav-drag-strip" || row.getBoundingClientRect().height < 24) return null;
  return row;
}

function button(label: string, icon: string, by: -1 | 1): DomElement {
  const element = document.createElement("button");
  element.setAttribute("type", "button");
  element.setAttribute("aria-label", label);
  element.setAttribute("title", label);
  element.innerHTML = icon;
  element.addEventListener("click", () => void stepNavigation(by));
  return element;
}

function installNavButtons(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const clearStyle = applyStyleSheet(NAV_BUTTONS_CSS);
  const group = document.createElement("div");
  group.setAttribute(NAV, "group");
  const back = button("Back", BACK_ICON, -1);
  const forward = button("Forward", FORWARD_ICON, 1);
  group.appendChild(back);
  group.appendChild(forward);
  const refresh = () => {
    const disabled = (element: DomElement, off: boolean) => off ? element.setAttribute("disabled", "") : element.removeAttribute("disabled");
    disabled(back, !stepPlace(history, -1));
    disabled(forward, !stepPlace(history, 1));
  };
  const place = () => {
    const row = chromeRow();
    if (!row) return void (group.isConnected && group.remove());
    // The direct child of the row that holds Paseo's own top-bar actions, when there is one.
    let actions = row.querySelector(TOP_ACTION);
    while (actions && actions.parentElement !== row) actions = actions.parentElement;
    if (actions) {
      if (group.getAttribute(`${NAV}-place`) !== "before-actions") group.setAttribute(`${NAV}-place`, "before-actions");
      if (group.nextElementSibling !== actions) row.insertBefore(group, actions);
      return;
    }
    if (group.getAttribute(`${NAV}-place`) !== "end") group.setAttribute(`${NAV}-place`, "end");
    if (group.parentElement !== row) row.appendChild(group);
  };
  listeners.add(refresh);
  refresh();
  place();
  return watchDom({ settled: place }, () => {
    listeners.delete(refresh);
    group.remove();
    clearStyle();
  });
}

/** Records the open chat or workspace and shows Back and Forward while this sidebar view is mounted on the desktop layout. */
export function useNavigationHistory(props: Pick<PluginSidebarViewProps, "active" | "navigation" | "layout">) {
  const { agent, workspace } = props.active;
  const current = agent ? { key: `agent:${agent.key}`, kind: "agent" as const, ref: agent as Ref } : workspace ? { key: `workspace:${workspace.key}`, kind: "workspace" as const, ref: workspace as Ref } : null;
  useEffect(() => {
    open = (place) => place.kind === "agent" ? props.navigation.openAgent(place.ref as AgentRef) : props.navigation.openWorkspace(place.ref as WorkspaceRef);
    return () => { open = null; };
  }, [props.navigation]);
  useEffect(() => {
    if (!current) return;
    const next = visitPlace(history, current);
    if (next !== history) { history = next; changed(); }
  }, [current?.key]);
  useEffect(() => props.layout.compact ? undefined : installNavButtons(), [props.layout.compact]);
}

/** Test seam: starts a fresh history. */
export function resetNavigationHistory() {
  history = emptyNavHistory<Ref>();
  changed();
}
