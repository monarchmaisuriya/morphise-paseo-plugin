import { Platform } from "react-native";
import { applyStyleSheet } from "../../web";
import { watchDom, type DomElement, type WebDocument } from "./dom";
import { currentPrefs, subscribePrefs } from "../prefs";

declare const document: WebDocument;
declare function getComputedStyle(element: DomElement): { borderBottomWidth: string };

// Paseo 0.18.1's ScreenHeader (packages/app/src/components/headers/screen-header.tsx): composer-dock-header holds an inner
// view, then the row with the bottom rule; the row's last child is the right-hand group (plugin header buttons, scripts,
// Open in editor, workspace actions, the Explorer toggle). Workspaces, Settings and plugin screens all draw it.
const FRAME = '[data-testid="composer-dock-header"]';
const ROW = "data-morphise-header";
const RIGHT = "data-morphise-header-right";
const DIVIDER = "data-morphise-header-divider";

export const SCREEN_HEADER_CSS = `
[${ROW}][${DIVIDER}="off"] { border-bottom-color: transparent !important; }
[${RIGHT}] { display: none !important; }
`;

// The header row: the first descendant with a bottom rule, as window.ts finds it.
function headerRow(frame: DomElement): DomElement | null {
  for (let el = frame.firstElementChild; el; el = el.firstElementChild) {
    if (el.hasAttribute(ROW) || getComputedStyle(el).borderBottomWidth !== "0px") return el;
  }
  return null;
}

export function installScreenHeader() {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let tagged = new Map<DomElement, Map<string, string>>();
  let clearStyle: (() => void) | null = null;

  const sync = () => {
    const prefs = currentPrefs();
    const next = new Map<DomElement, Map<string, string>>();
    const put = (element: DomElement, name: string, value: string) => next.set(element, (next.get(element) ?? new Map()).set(name, value));
    if (!prefs.headerDivider || !prefs.headerButtons) {
      for (const frame of Array.from(document.querySelectorAll(FRAME))) {
        const row = headerRow(frame);
        if (!row) continue;
        put(row, ROW, "");
        if (!prefs.headerDivider) put(row, DIVIDER, "off");
        // The right group is the row's last child, only when a left group sits before it.
        const right = row.children.length >= 2 ? row.lastElementChild : null;
        if (!prefs.headerButtons && right) put(right, RIGHT, "");
      }
    }
    for (const [element, names] of tagged) for (const name of names.keys()) if (!next.get(element)?.has(name)) element.removeAttribute(name);
    for (const [element, names] of next) for (const [name, value] of names) if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    tagged = next;
    if (next.size && !clearStyle) clearStyle = applyStyleSheet(SCREEN_HEADER_CSS);
    if (!next.size && clearStyle) { clearStyle(); clearStyle = null; }
  };

  sync();
  const unsubscribe = subscribePrefs(sync);
  return watchDom({ settled: sync }, () => {
    unsubscribe();
    for (const [element, names] of tagged) for (const name of names.keys()) element.removeAttribute(name);
    tagged = new Map();
    clearStyle?.(); clearStyle = null;
  });
}
