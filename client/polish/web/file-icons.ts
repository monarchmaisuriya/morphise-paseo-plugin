import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { readFileIcons, type IconEntry } from "../../../shared/file-icons";
import { watchDom, type DomElement, type WebDocument } from "./dom";

declare const document: WebDocument;
declare function getComputedStyle(el: DomElement): { transform: string };

// Paseo turns the chevron's box 90° for an open folder. A hidden box (display: none) computes no transform, so this hides Paseo's box with
// visibility and zero width instead, and reads the turn from the inline style first (React Native Web), then the computed one.
const turned = (value: string | null | undefined) => !!value && /rotate\(\s*90deg\)|matrix\(\s*(?:-?\d(?:\.\d+)?e-\d+|0)\s*,\s*1\s*,/.test(value);
const rotated = (el: DomElement) => turned(el.getAttribute("style")) || turned(getComputedStyle(el).transform);

// Material Icon Theme's file and folder icons (shared/file-icons.ts) in Paseo's Files panel and on its file tabs. Paseo draws a row as
// `file-explorer-row-<n>` (or `file-filter-row-<n>` while searching) whose first box holds the icon: a 16px SVG for a file, and for a folder
// a chevron (an SVG turned 90° when open) or a spinner while loading. A file tab is `workspace-tab-file_<path>` with the icon as its first
// SVG. This hides Paseo's icon and shows the theme's beside it; the theme has an open and a closed icon per folder, so it still shows state.

const ROWS = '[data-testid^="file-explorer-row-"], [data-testid^="file-filter-row-"]';
const FILE_TABS = '[data-testid^="workspace-tab-file_"]';
export const ICON_MARK = "data-morphise-file-icon";
const HIDDEN = "data-morphise-file-icon-hidden";

export const FILE_ICON_CSS = `
[${HIDDEN}] { visibility: hidden !important; position: absolute !important; width: 0 !important; overflow: hidden !important; }
[${ICON_MARK}] { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 16px; height: 16px; }
[${ICON_MARK}] svg { width: 16px; height: 16px; display: block; }
`;

const CHEVRON_PATH = "m9 18 6-6-6-6";
// Lucide's folder, which Paseo draws for a folder found by search (it has no chevron there).
const FOLDER_PATH = "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9";

/**
 * What a row or tab shows, read from Paseo's markup (file-explorer-pane.tsx TreeRowItem): the name is `<row>-name`, and the icon box is the
 * element just before it. Unistyles writes styles as classes, so an open folder is read from its chevron's computed rotation.
 */
export function readEntry(el: DomElement, tab: boolean, rotated: (el: DomElement) => boolean): (IconEntry & { box: DomElement }) | null {
  if (tab) {
    const path = el.getAttribute("data-testid")!.slice("workspace-tab-file_".length);
    const box = el.querySelector("svg")?.parentElement ?? null;
    const name = path.split(/[\\/]/).pop() ?? "";
    return box && name ? { name, kind: "file", box } : null;
  }
  const label = el.querySelector(`[data-testid="${el.getAttribute("data-testid")}-name"]`);
  let box = label?.previousElementSibling ?? null;
  // Our own icon sits between Paseo's box and the name once drawn.
  if (box?.hasAttribute(ICON_MARK)) box = box.previousElementSibling;
  const name = label?.textContent?.trim();
  if (!name || !box) return null;
  const paths = Array.from(box.querySelectorAll("path")).map((path) => path.getAttribute("d") ?? "");
  const spinner = box.querySelector('[role="progressbar"]') !== null || box.getAttribute("role") === "progressbar";
  const chevron = paths.some((d) => d.startsWith(CHEVRON_PATH));
  if (!chevron && !spinner && !paths.some((d) => d.startsWith(FOLDER_PATH))) return { name, kind: "file", box };
  const turner = box.querySelector("svg")?.parentElement ?? box;
  return { name, kind: chevron && rotated(turner) ? "folder-open" : "folder", box };
}

/** Puts the icon beside Paseo's (hidden) and returns whether anything changed. `svg` null puts Paseo's own back. */
export function showIcon(box: DomElement, entry: IconEntry, svg: string | null): boolean {
  const next = box.nextElementSibling;
  const existing = next?.hasAttribute(ICON_MARK) ? next : null;
  if (!svg) {
    if (!existing) return false;
    existing.remove();
    box.removeAttribute(HIDDEN);
    return true;
  }
  const key = `${entry.kind}:${entry.name.toLowerCase()}`;
  if (existing?.getAttribute(ICON_MARK) === key) return false;
  const holder = existing ?? document.createElement("span");
  holder.setAttribute(ICON_MARK, key);
  holder.setAttribute("aria-hidden", "true");
  holder.innerHTML = svg;
  if (!existing) box.insertAdjacentElement("afterend", holder);
  box.setAttribute(HIDDEN, "");
  return true;
}

/** Every Files row and file tab with the theme's icon, while `enabled()`; asks the daemon only for names it has not seen. */
export function installFileIcons(client: Pick<PluginClientContext, "rpc">, enabled: () => boolean = () => true) {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const known = new Map<string, string | null>();
  const keyOf = (entry: IconEntry) => `${entry.kind}\t${entry.name.toLowerCase()}`;
  let pending = false;
  let style: DomElement | undefined;
  const clear = () => {
    for (const el of Array.from(document.querySelectorAll(`[${ICON_MARK}]`))) el.remove();
    for (const el of Array.from(document.querySelectorAll(`[${HIDDEN}]`))) el.removeAttribute(HIDDEN);
  };
  const sync = () => {
    if (!enabled()) { style?.remove(); style = undefined; clear(); return; }
    if (!style) {
      style = document.createElement("style");
      style.setAttribute("data-morphise-file-icons", "");
      style.textContent = FILE_ICON_CSS;
      document.head.appendChild(style);
    }
    const found = [
      ...Array.from(document.querySelectorAll(ROWS)).map((el) => readEntry(el, false, rotated)),
      ...Array.from(document.querySelectorAll(FILE_TABS)).map((el) => readEntry(el, true, rotated)),
    ].filter((entry): entry is IconEntry & { box: DomElement } => entry !== null);
    const missing = new Map<string, IconEntry>();
    for (const entry of found) {
      const key = keyOf(entry);
      if (known.has(key)) { showIcon(entry.box, entry, known.get(key)!); continue; }
      // A folder's open and closed icons are asked for together, so opening it later needs no second trip.
      const kinds: IconEntry["kind"][] = entry.kind === "file" ? ["file"] : ["folder", "folder-open"];
      for (const kind of kinds) { const pair = { name: entry.name, kind }; if (!known.has(keyOf(pair))) missing.set(keyOf(pair), pair); }
    }
    if (!missing.size || pending) return;
    pending = true;
    const asked = [...missing.entries()].slice(0, 400);
    void client.rpc(readFileIcons, { entries: asked.map(([, entry]) => entry) }).then(({ svgs, icons }) => {
      asked.forEach(([key], index) => known.set(key, icons[index] === null || icons[index] === undefined ? null : svgs[icons[index]!] ?? null));
    }, (error: unknown) => {
      // No theme (not installed yet): Paseo's own icons stay, and these names are not asked again this session.
      for (const [key] of asked) known.set(key, null);
      console.warn("[morphise] file icons unavailable", error);
    }).finally(() => { pending = false; sync(); });
  };
  return watchDom({ settled: sync }, () => { style?.remove(); clear(); });
}
