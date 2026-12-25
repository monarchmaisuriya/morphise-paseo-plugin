import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

// The only module that touches the DOM. This plugin typechecks without the DOM library, so it
// declares just what it uses. On iOS and Android there is no DOM and nothing is applied.
interface StyleElement {
  id: string;
  textContent: string | null;
  remove(): void;
}

// Modal.Content cannot size the host card. Restrict this desktop adapter to the dialog containing our body.
export function remoteDetailWidth(): () => void {
  return applyStyleSheet('@media (min-width: 600px) { [role="dialog"]:has([data-testid="remote-item-detail"]) { box-sizing: border-box; width: min(960px, calc(100vw - 48px)) !important; max-width: min(960px, calc(100vw - 48px)) !important; } }');
}
type PressListener = (event: { target: unknown }) => void;
type PointerListener = (event: { relatedTarget?: unknown }) => void;

export function onReadingScrollIntent(node: unknown, cancel: () => void): () => void {
  if (Platform.OS !== "web" || !node) return () => {};
  const element = node as { addEventListener(type: string, listener: () => void, capture: boolean): void; removeEventListener(type: string, listener: () => void, capture: boolean): void };
  element.addEventListener("wheel", cancel, true);
  element.addEventListener("keydown", cancel, true);
  return () => { element.removeEventListener("wheel", cancel, true); element.removeEventListener("keydown", cancel, true); };
}

export function readingScrollOffset(node: unknown): number | null {
  if (Platform.OS !== "web" || !node) return null;
  const y = (node as { scrollTop: number }).scrollTop;
  return Number.isFinite(y) && y >= 0 ? y : null;
}

// React Native Web does not activate Pressable radios with Space. Keep DOM listeners at this boundary.
export function onRadioActivate(node: unknown, activate: () => void): () => void {
  if (Platform.OS !== "web" || !node) return () => {};
  const element = node as { addEventListener(type: string, listener: (event: { key: string; repeat: boolean; preventDefault(): void; stopPropagation(): void }) => void): void; removeEventListener(type: string, listener: unknown): void };
  const key = (event: { key: string; repeat: boolean; preventDefault(): void; stopPropagation(): void }) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) { event.preventDefault(); event.stopPropagation(); activate(); }
  };
  element.addEventListener("keydown", key);
  return () => element.removeEventListener("keydown", key);
}
interface PageElement {
  getBoundingClientRect(): { top: number; bottom: number };
  scrollIntoView(options: { block: "start"; behavior: "smooth" }): void;
}
declare const document: {
  querySelectorAll(selector: string): ArrayLike<PageElement>;
  querySelector(selector: string): PageElement | null;
  createElement(tag: "style"): StyleElement;
  createElement(tag: "a"): AnchorElement;
  head: { appendChild(node: StyleElement): unknown };
  body: { appendChild(node: AnchorElement): unknown };
  visibilityState: "visible" | "hidden";
  hasFocus(): boolean;
  addEventListener(type: "keydown" | "visibilitychange", listener: () => void, capture: boolean): void;
  removeEventListener(type: "keydown" | "visibilitychange", listener: () => void, capture: boolean): void;
  addEventListener(type: "wheel", listener: () => void, options: { capture: boolean; passive: boolean }): void;
  removeEventListener(type: "wheel", listener: () => void, options: { capture: boolean }): void;
  addEventListener(type: "pointerdown", listener: PressListener, capture: boolean): void;
  addEventListener(type: "pointermove" | "pointerout", listener: PointerListener, capture: boolean): void;
  removeEventListener(type: "pointerdown", listener: PressListener, capture: boolean): void;
  removeEventListener(type: "pointermove" | "pointerout", listener: PointerListener, capture: boolean): void;
};
interface NotificationConstructor {
  new (title: string, options: { body: string; tag: string }): unknown;
  permission: "default" | "granted" | "denied";
  requestPermission(): Promise<"default" | "granted" | "denied">;
}
interface AnchorElement {
  href: string;
  download: string;
  click(): void;
  remove(): void;
}
declare const globalThis: {
  paseoDesktop?: unknown;
  Notification?: NotificationConstructor;
  matchMedia?(query: string): { matches: boolean };
  navigator?: { platform?: string; userAgent?: string };
  Blob?: new (parts: string[], options: { type: string }) => unknown;
  URL?: { createObjectURL(blob: unknown): string; revokeObjectURL(url: string): void };
};

// Whether this is Paseo's desktop app, the only client with a workspace browser. Paseo decides the same way (its getElectronHost reads
// window.paseoDesktop); panels get the official answer as navigation.openBrowser, but chat rows and the sidebar get no navigation.
export function desktopApp(): boolean {
  return Platform.OS === "web" && typeof globalThis.paseoDesktop === "object" && globalThis.paseoDesktop !== null;
}

/** The desktop app's folder picker (Paseo's Browse uses the same bridge); null when this client has none. */
export async function pickFolder(): Promise<string | null> {
  const dialog = (globalThis as { paseoDesktop?: { dialog?: { open?(options: object): Promise<unknown> } } }).paseoDesktop?.dialog;
  if (typeof dialog?.open !== "function") return null;
  const picked = await dialog.open({ directory: true, multiple: false, createDirectory: true });
  return typeof picked === "string" ? picked : null;
}

// Calls `handler` each time this window gains focus. Web and desktop only.
export function onWindowFocus(handler: () => void): () => void {
  if (Platform.OS !== "web") return () => {};
  window.addEventListener("focus", handler);
  return () => window.removeEventListener("focus", handler);
}

// Whether this web app runs on a Mac ("Show in Finder" rather than "Show in folder").
export function isMac(): boolean {
  if (Platform.OS !== "web") return Platform.OS === "ios";
  const nav = globalThis.navigator;
  return /Mac/i.test(nav?.platform ?? nav?.userAgent ?? "");
}

// Hover tooltips for Morphise's icon buttons, drawn like Paseo's own (its components/ui/tooltip.tsx:
// the page colour, a 1px border, 12px text and corners, a soft shadow, 6px above the button, no
// delay), so they match the app's. React Native for web has no tooltip, so this places one element on
// the page. `node` is the Pressable's DOM element from its ref; native apps have no hover.
export interface TooltipColors {
  surface0: string;
  border: string;
  foreground: string;
}
interface TipElement {
  style: Record<string, string>;
  textContent: string;
  remove(): void;
  getBoundingClientRect(): { width: number; height: number };
}
interface TipTarget {
  setAttribute(name: string, value: string): void;
  removeAttribute?(name: string): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
  getBoundingClientRect(): { top: number; bottom: number; left: number; width: number };
  contains?(node: unknown): boolean;
  closest?(selector: string): { appendChild(node: TipElement): unknown } | null;
  isConnected?: boolean;
}
declare const window: {
  innerWidth: number;
  innerHeight: number;
  addEventListener(type: "focus" | "blur" | "resize", listener: () => void): void;
  removeEventListener(type: "focus" | "blur" | "resize", listener: () => void): void;
};
declare const MutationObserver: new (callback: () => void) => { observe(target: unknown, options: { subtree?: boolean; childList?: boolean; attributes?: boolean; attributeFilter?: string[] }): void; disconnect(): void };
declare function requestAnimationFrame(callback: () => void): number;
declare function cancelAnimationFrame(handle: number): void;
const TIP_GAP = 6;
let tip: TipElement | null = null;
let tipOwner: TipTarget | null = null;

// While a tooltip shows, the pointer is watched: it closes as soon as the pointer is off its button
// or the button is gone (a button that disappears under the pointer, such as a card's hover-only
// Move, sends no mouseleave), and on scroll.
// Read only when a tooltip shows (web): phones have no document.
const page = () =>
  document as unknown as {
    addEventListener(type: string, listener: (event: { target: unknown }) => void, capture: boolean): void;
    removeEventListener(type: string, listener: (event: { target: unknown }) => void, capture: boolean): void;
  };
function pointerMoved(event: { target: unknown }) {
  const owner = tipOwner;
  if (!owner || owner.isConnected === false || !owner.contains?.(event.target)) hideTooltip();
}

function hideTooltip() {
  tip?.remove();
  if (tip) {
    page().removeEventListener("pointermove", pointerMoved, true);
    page().removeEventListener("scroll", hideTooltip, true);
  }
  tip = null;
  tipOwner = null;
}

function showTooltip(target: TipTarget, label: string, colors: TooltipColors, wrap = false) {
  const info = { label, colors };
  hideTooltip();
  const element = (document as unknown as { createElement(tag: "div"): TipElement }).createElement("div");
  element.textContent = info.label;
  Object.assign(element.style, {
    position: "fixed",
    zIndex: "2147483000",
    pointerEvents: "none",
    padding: "4px 8px",
    borderRadius: "12px",
    border: `1px solid ${info.colors.border}`,
    background: info.colors.surface0,
    color: info.colors.foreground,
    font: "12px/16px var(--paseo-ui-font, system-ui, sans-serif)",
    boxShadow: "0 4px 8px rgba(0, 0, 0, 0.2)",
    whiteSpace: wrap ? "normal" : "nowrap",
    maxWidth: `${Math.min(wrap ? 400 : 280, window.innerWidth - 16)}px`,
    overflow: wrap ? "visible" : "hidden",
    overflowWrap: wrap ? "anywhere" : "normal",
    textOverflow: wrap ? "clip" : "ellipsis",
  });
  // Inside the open popover that holds the button (full screen, a saved page): a popover sits in the top layer, which nothing in the body
  // can paint above, whatever its z-index.
  (target.closest?.(":popover-open") ?? (document as unknown as { body: { appendChild(node: TipElement): unknown } }).body).appendChild(element);
  const anchor = target.getBoundingClientRect();
  const size = element.getBoundingClientRect();
  // Above the button, or below it when there is no room; kept inside the window.
  const top = anchor.top - size.height - TIP_GAP >= 0 ? anchor.top - size.height - TIP_GAP : anchor.bottom + TIP_GAP;
  const left = Math.min(Math.max(4, anchor.left + anchor.width / 2 - size.width / 2), window.innerWidth - size.width - 4);
  element.style.top = `${Math.round(top)}px`;
  element.style.left = `${Math.round(left)}px`;
  tip = element;
  tipOwner = target;
  page().addEventListener("pointermove", pointerMoved, true);
  page().addEventListener("scroll", hideTooltip, true);
}

// Spread on the root view of a Morphise screen: its buttons show a quiet keyboard outline instead of Paseo's
// focus ring, which the desktop app draws after a click too (rule in client/polish/web/plugin-views.ts).
// A data attribute only; other platforms ignore it.
export const FOCUS_SCOPE = { dataSet: { mxFocusScope: "" } } as object;

// The ref to pass to a button: stable across renders, so hovering (which re-renders the button)
// never resets it. The label and colours are read when the pointer arrives, so a changed label
// shows; no label means no tooltip. React calls the returned cleanup when the button goes away or
// stops passing this ref, and it takes the listeners and any tooltip on screen with it. Touch
// screens get none: a tap would leave it up. `data-tooltip` carries the label for styling and tests.
export function useTooltip(label: string | undefined, colors: TooltipColors, keyboard = false, wrap = false) {
  const latest = useRef({ label, colors });
  latest.current = { label, colors };
  const node = useRef<TipTarget | null>(null);
  useEffect(() => {
    const target = node.current;
    if (!target) return;
    if (label) target.setAttribute("data-tooltip", label);
    else target.removeAttribute?.("data-tooltip");
  }, [label]);
  return useCallback((element: unknown) => {
    if (Platform.OS !== "web" || cannotHover()) return;
    // A host React older than 19 calls the ref with null instead of the cleanup below.
    if (!element) {
      if (node.current && tipOwner === node.current) hideTooltip();
      node.current = null;
      return;
    }
    const target = element as TipTarget;
    node.current = target;
    if (latest.current.label) target.setAttribute("data-tooltip", latest.current.label);
    const enter = () => {
      const { label: text, colors: palette } = latest.current;
      if (text) showTooltip(target, text, palette, wrap);
    };
    target.addEventListener("mouseenter", enter);
    target.addEventListener("mouseleave", hideTooltip);
    target.addEventListener("mousedown", hideTooltip);
    if (keyboard) {
      target.addEventListener("focus", enter);
      target.addEventListener("blur", hideTooltip);
    }
    return () => {
      target.removeEventListener?.("mouseenter", enter);
      target.removeEventListener?.("mouseleave", hideTooltip);
      target.removeEventListener?.("mousedown", hideTooltip);
      if (keyboard) {
        target.removeEventListener?.("focus", enter);
        target.removeEventListener?.("blur", hideTooltip);
      }
      if (tipOwner === target) hideTooltip();
      node.current = null;
    };
  }, [keyboard, wrap]);
}

// Whether the main pointer cannot hover (a phone or tablet browser), so hover-only controls must
// always show. Native apps answer from the platform instead.
interface FocusTarget {
  addEventListener(type: "focusin" | "focusout", listener: (event: { target?: unknown; relatedTarget?: unknown }) => void): void;
  removeEventListener(type: "focusin" | "focusout", listener: (event: { target?: unknown; relatedTarget?: unknown }) => void): void;
  contains?(node: unknown): boolean;
}

// Whether keyboard focus is on or inside the element behind `ref` (web only), so buttons a row shows on hover also show to
// someone tabbing through it. Only keyboard focus (:focus-visible) counts: the desktop app keeps focus on a row after a
// click, which must not pin its buttons open (the same rule as the stylesheet in polish/web/plugin-views.ts).
export function useFocusWithin(ref: { current: unknown }): boolean {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = ref.current as FocusTarget | null;
    if (!el?.addEventListener) return;
    const focusIn = (event: { target?: unknown }) => setInside(!!(event.target as { matches?(selector: string): boolean } | undefined)?.matches?.(":focus-visible"));
    const focusOut = (event: { relatedTarget?: unknown }) => {
      if (!event.relatedTarget || !el.contains?.(event.relatedTarget)) setInside(false);
    };
    el.addEventListener("focusin", focusIn);
    el.addEventListener("focusout", focusOut);
    return () => {
      el.removeEventListener("focusin", focusIn);
      el.removeEventListener("focusout", focusOut);
    };
  }, [ref]);
  return inside;
}

export function cannotHover(): boolean {
  if (Platform.OS !== "web") return true;
  return globalThis.matchMedia?.("(hover: none)").matches === true;
}

// Runs `handler` when the user presses anywhere on the page outside `inside` (a rendered View's
// element on the web). A plugin view's own backdrop cannot catch presses on Paseo's panes, which
// paint above it. Native apps get nothing here: their popovers sit in a modal with a backdrop.
export function onPressOutside(inside: unknown, handler: () => void): () => void {
  if (Platform.OS !== "web" || !inside) return () => {};
  const node = inside as { contains(target: unknown): boolean };
  const listener: PressListener = (event) => {
    if (!node.contains(event.target)) handler();
  };
  document.addEventListener("pointerdown", listener, true);
  return () => document.removeEventListener("pointerdown", listener, true);
}

// Runs `moved` after each pointer move anywhere on the page has been through React's own handlers (they
// listen on the app's root, which an event reaches before the document), and `left` when the pointer leaves
// the window. Hover built on these cannot go stale: a browser drops a moved node's hover without any leave
// event, but the next move still arrives here. Native apps have no hover; nothing is applied.
export function afterPointerMoves(moved: () => void, left: () => void): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const onMove: PointerListener = () => moved();
  const onOut: PointerListener = (event) => {
    if (!event.relatedTarget) left();
  };
  document.addEventListener("pointermove", onMove, false);
  document.addEventListener("pointerout", onOut, false);
  return () => {
    document.removeEventListener("pointermove", onMove, false);
    document.removeEventListener("pointerout", onOut, false);
  };
}

export function applyStyleSheet(css: string): () => void {
  if (Platform.OS !== "web" || css === "") return () => {};
  const element = document.createElement("style");
  element.id = "morphise-style";
  element.textContent = css;
  document.head.appendChild(element);
  return () => element.remove();
}

// Whether M is using this window now: shown and holding the keyboard focus. Native apps answer with AppState.
export function windowInFront(): boolean {
  return Platform.OS !== "web" || (document.visibilityState === "visible" && document.hasFocus());
}

// Calls `report(true)` when M starts using this window (focus, a press, a key) and `report(false)`
// when M leaves it (blur, page hidden); `typed` on every key. Web and desktop only.
export function watchWindowUse(report: (inFront: boolean) => void, typed: () => void = () => {}): () => void {
  if (Platform.OS !== "web") return () => {};
  const using = () => report(true);
  const key = () => {
    typed();
    report(true);
  };
  const left = () => report(false);
  const visibility = () => report(windowInFront());
  window.addEventListener("focus", using);
  window.addEventListener("blur", left);
  document.addEventListener("visibilitychange", visibility, false);
  document.addEventListener("pointerdown", using, true);
  document.addEventListener("keydown", key, true);
  document.addEventListener("wheel", using, { capture: true, passive: true });
  return () => {
    window.removeEventListener("focus", using);
    window.removeEventListener("blur", left);
    document.removeEventListener("visibilitychange", visibility, false);
    document.removeEventListener("pointerdown", using, true);
    document.removeEventListener("keydown", key, true);
    document.removeEventListener("wheel", using, { capture: true });
  };
}

// Whether this window is the one the user is looking at; native apps are always "visible".
export function isWindowVisible(): boolean {
  return Platform.OS !== "web" || document.visibilityState === "visible";
}

export type NotificationSupport = "unsupported" | "default" | "granted" | "denied";

export function notificationSupport(): NotificationSupport {
  if (Platform.OS !== "web" || !globalThis.Notification) return "unsupported";
  return globalThis.Notification.permission;
}

// Browsers only ask from a user action, so call this from a press.
export async function requestNotifications(): Promise<NotificationSupport> {
  if (notificationSupport() !== "default") return notificationSupport();
  return globalThis.Notification!.requestPermission();
}

// `tag` collapses the same reminder shown by several windows into one notification.
export function showNotification(title: string, body: string, tag: string): boolean {
  if (notificationSupport() !== "granted") return false;
  try {
    new globalThis.Notification!(title, { body, tag });
    return true;
  } catch (error) {
    // Some browsers (Chrome on Android) only allow notifications from a service worker.
    console.error("[morphise] Could not show a desktop notification", error);
    return false;
  }
}

// Saves text as a file through the browser's download (the desktop app's own handling where it runs); false where there
// is no DOM (phones) or the page can't make one.
export function downloadFile(name: string, content: string, type: string): boolean {
  if (Platform.OS !== "web" || !globalThis.Blob || !globalThis.URL) return false;
  const url = globalThis.URL.createObjectURL(new globalThis.Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => globalThis.URL?.revokeObjectURL(url), 10_000);
  return true;
}

// Never move a React-owned node: React must retain its original parent during unmount.
// The bar sits under the chat area only, between the side panels. Read from Paseo 0.21.1's live desktop window: the chat area
// is the shown workspace's split panes (split-container.tsx tags each pane workspace-pane-<id>), wrapped by a run of
// same-sized boxes up to the window row, where the sidebar slot sits beside it; an open Explorer panel narrows that run. The
// highest box that still spans exactly the panes takes a bottom padding of the bar's height, so the chat ends above the bar,
// and the bar spans that box's width; both side panels keep the full window height. With no workspace panes on screen
// (Settings, other screens) the whole root shrinks under a full-width bar instead.
export function mountStatusBar(node: unknown, height: number): (() => void) | null {
  if (Platform.OS !== "web" || !node) return null;
  interface Box { left: number; right: number; bottom: number; width: number; height: number }
  interface Element { id: string; contains(node: Element): boolean; setAttribute(name: string, value: string): void; removeAttribute(name: string): void; showPopover?(): void; hidePopover?(): void; parentElement: Element | null; closest(selector: string): Element | null; getBoundingClientRect(): Box; style: { setProperty(name: string, value: string): void; removeProperty(name: string): void } }
  const page = document as unknown as { querySelector(selector: string): Element | null; querySelectorAll(selector: string): ArrayLike<Element>; createElement(tag: "style"): StyleElement; head: { appendChild(style: StyleElement): void }; documentElement: Element; body: unknown };
  const root = page.querySelector("#root"), element = node as Element;
  if (!root || !root.contains(element) || !element.showPopover || !element.hidePopover || window.innerWidth < 900 || page.querySelector("#morphise-status-inset")) return null;
  const style = page.createElement("style");
  style.id = "morphise-status-inset";
  const bar = `[data-testid="morphise-status-bar"]:popover-open{display:flex!important;position:fixed!important;inset:auto auto var(--morphise-bar-bottom,0px) var(--morphise-bar-left,0px)!important;width:var(--morphise-bar-width,100vw)!important;margin:0!important;border:0!important;border-radius:0 0 var(--morphise-bar-corner,0px) var(--morphise-bar-corner,0px)!important;box-sizing:border-box;height:${height}px!important;overflow:visible!important} [data-testid="morphise-status-bar"]::backdrop{pointer-events:none} [data-testid="morphise-status-bar"] [role="button"]:focus-visible{outline:2px solid var(--colors-accent,#888);outline-offset:-2px}`;
  const column = `[${BAR_HOST}]{padding-bottom:${height}px!important;box-sizing:border-box!important}`;
  const whole = `#root{height:calc(100% - ${height}px)!important;min-height:0!important;max-height:calc(100% - ${height}px)!important}`;
  // While the chat is a panel with space under it (Islands), the bar is that panel's foot: it ends where the panel ends, takes
  // its lower corners and shows the panel's own colour.
  const foot = `[data-testid="morphise-status-bar"]:popover-open{background-color:transparent!important}`;
  const near = (a: number, b: number) => Math.abs(a - b) <= 1;
  // The chat area: the highest ancestor of the shown workspace panes whose box still spans exactly them. Boxes with no size
  // (display: contents wrappers) are passed through, never chosen.
  const chatArea = (): Element | null => {
    const panes = Array.from(page.querySelectorAll('[data-testid^="workspace-pane-"]')).filter((pane) => root.contains(pane) && !pane.closest('[data-testid="workspace-explorer-sidebar"]') && pane.getBoundingClientRect().width > 0);
    // No chat on screen (the Workbench, a plugin page): the page is the panel while Islands is on.
    if (!panes.length) { const panel = page.querySelector(ISLAND_PAGE); return panel && panel.getBoundingClientRect().width >= 200 ? panel : null; }
    const left = Math.min(...panes.map((pane) => pane.getBoundingClientRect().left)), right = Math.max(...panes.map((pane) => pane.getBoundingClientRect().right));
    let area: Element | null = null;
    for (let box: Element | null = panes[0]!; box && box !== root; box = box.parentElement) {
      const r = box.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (!near(r.left, left) || !near(r.right, right)) break;
      area = box;
    }
    return area && area.getBoundingClientRect().width >= 200 ? area : null;
  };
  // The bar is drawn from inside Morphise's sidebar view; when Paseo hides the sidebar (its focus mode sets the sidebar slot to
  // display: none), the bar cannot show, so nothing reserves room for it and the chat runs to the window's foot.
  const view = globalThis as unknown as { getComputedStyle(element: Element): { display: string; borderBottomLeftRadius: string }; ResizeObserver: new (changed: () => void) => { observe(element: Element): void; disconnect(): void } };
  const barHidden = () => { for (let box = element.parentElement; box && box !== root; box = box.parentElement) if (view.getComputedStyle(box).display === "none") return true; return false; };
  let host: Element | null = null, mode = "", stopped = false;
  const place = () => {
    if (stopped) return;
    const hidden = barHidden();
    const target = hidden ? null : chatArea();
    if (target !== host) { host?.removeAttribute(BAR_HOST); target?.setAttribute(BAR_HOST, ""); host = target; sizes.disconnect(); if (target) sizes.observe(target); }
    const box = target?.getBoundingClientRect();
    const below = box ? Math.max(0, Math.round(window.innerHeight - box.bottom)) : 0;
    const css = hidden ? bar : target ? `${column} ${bar}${below ? ` ${foot}` : ""}` : `${whole} ${bar}`;
    if (css !== mode) { mode = css; style.textContent = css; }
    page.documentElement.style.setProperty("--morphise-bar-bottom", `${below}px`);
    page.documentElement.style.setProperty("--morphise-bar-corner", target && below ? view.getComputedStyle(target).borderBottomLeftRadius : "0px");
    page.documentElement.style.setProperty("--morphise-bar-left", box ? `${Math.max(0, Math.round(box.left))}px` : "0px");
    page.documentElement.style.setProperty("--morphise-bar-width", box ? `${Math.round(box.width)}px` : "100vw");
  };
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(); }); };
  // A change of the panel's margins (Islands on or off, its spacing) comes from a style sheet: only the panel's size tells.
  const sizes = new view.ResizeObserver(schedule);
  place();
  page.head.appendChild(style);
  element.setAttribute("popover", "manual");
  element.showPopover();
  const observer = new MutationObserver(schedule);
  observer.observe(page.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class", "data-mi-page"] });
  window.addEventListener("resize", schedule);
  return () => {
    stopped = true;
    observer.disconnect();
    sizes.disconnect();
    window.removeEventListener("resize", schedule);
    if (frame) cancelAnimationFrame(frame);
    host?.removeAttribute(BAR_HOST);
    host = null;
    for (const name of ["--morphise-bar-bottom", "--morphise-bar-corner"]) page.documentElement.style.removeProperty(name);
    page.documentElement.style.removeProperty("--morphise-bar-left");
    page.documentElement.style.removeProperty("--morphise-bar-width");
    element.hidePopover?.();
    element.removeAttribute("popover");
    style.remove();
  };
}
const BAR_HOST = "data-morphise-bar-host";
/** The panel right of the sidebar while Islands is on (client/islands/web.ts tags it). */
const ISLAND_PAGE = "[data-mi-page]";


export function watchPageVisibility(changed: () => void): () => void {
  if (Platform.OS !== "web") return () => {};
  document.addEventListener("visibilitychange", changed, false);
  return () => document.removeEventListener("visibilitychange", changed, false);
}
