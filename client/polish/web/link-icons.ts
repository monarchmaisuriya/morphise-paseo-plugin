// Marks in front of links in Paseo's replies and Markdown previews (Settings › Chat › Messages › Link icons): a site's logo, a globe for
// other web pages, a file mark for paths. Paseo draws each link as a plain <a href> inside the message (its markdown Link renderer), so
// this only tags the anchor; CSS draws the mark as a mask in the link's own colour, and the link's text, address and clicks are untouched.
import { Platform } from "react-native";
import { BRANDS, linkMark, type LinkMark } from "../../../shared/link-icons";
import { currentPrefs, subscribePrefs } from "../prefs";
import { watchDom, within, type DomElement, type WebDocument } from "./dom";
import { DOC } from "./selectors";

declare const document: WebDocument;

export const LINK_MARK = "data-morphise-link";
const LINKS = `${DOC} a[href]`;

const svg = (body: string, filled: boolean) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${filled ? 'fill="black"' : 'fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`)}")`;

// Lucide "globe" and "file" (ISC), drawn as outlines like Paseo's own icons; logos are filled.
const GLOBE = svg('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>', false);
const FILE = svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>', false);
const CODE_FILE = svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>', false);
const FOLDER = svg('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>', false);
const CODE_EXTENSIONS = new Set(["ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "rb", "go", "rs", "java", "kt", "swift", "c", "h", "cc", "cpp", "cs", "php", "sh", "sql", "json", "yaml", "yml", "toml", "css", "scss", "html", "vue", "svelte"]);

/** The value of the anchor's mark attribute: the brand name, "web", "code", "file" or "folder". */
export function markValue(mark: LinkMark): string {
  if (mark.kind === "brand") return mark.brand;
  if (mark.kind === "web") return "web";
  if (!mark.ext) return "folder";
  return CODE_EXTENSIONS.has(mark.ext) ? "code" : "file";
}

const masks: Record<string, string> = { web: GLOBE, file: FILE, code: CODE_FILE, folder: FOLDER, ...Object.fromEntries(Object.entries(BRANDS).map(([name, path]) => [name, svg(`<path d="${path}"/>`, true)])) };

// Sized to the text (0.9em), sitting on the text's middle, a small gap before the words. The mark inherits the link colour through
// currentColor, so it follows themes and visited or hovered states without its own colours.
export const LINK_ICON_CSS = `${Object.entries(masks).map(([name, image]) => `[${LINK_MARK}="${name}"]::before { -webkit-mask-image: ${image}; mask-image: ${image}; }`).join("\n")}
[${LINK_MARK}]::before { content: ""; display: inline-block; width: 0.9em; height: 0.9em; margin-right: 0.3em; vertical-align: -0.12em; background-color: currentColor; -webkit-mask-size: contain; mask-size: contain; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: center; mask-position: center; opacity: 0.85; }
[${LINK_MARK}="web"]::before, [${LINK_MARK}="file"]::before, [${LINK_MARK}="code"]::before, [${LINK_MARK}="folder"]::before { opacity: 0.7; }`;

/** Tags every link under `roots` with its mark, and keeps the tag in step when Paseo rewrites a link's address. */
export function markLinks(roots: ArrayLike<DomElement>) {
  const list = Array.from(roots);
  // A rewrite inside a link (streaming text) reports a node below the anchor, so its own enclosing link is checked too.
  const anchors = new Set([...within(list, LINKS), ...list.map((root) => root.closest(LINKS)).filter((anchor): anchor is DomElement => anchor !== null)]);
  for (const anchor of anchors) {
    const mark = linkMark(anchor.getAttribute("href") ?? "");
    const value = mark ? markValue(mark) : null;
    if (value === anchor.getAttribute(LINK_MARK)) continue;
    if (value) anchor.setAttribute(LINK_MARK, value);
    else anchor.removeAttribute(LINK_MARK);
  }
}

/** Link marks in replies while the Messages setting is on (web and desktop). */
export function installLinkIcons() {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let style: DomElement | undefined;
  const clear = () => { for (const anchor of Array.from(document.querySelectorAll(`[${LINK_MARK}]`))) anchor.removeAttribute(LINK_MARK); };
  const sync = (roots: ArrayLike<DomElement>) => {
    if (currentPrefs().linkIcons === "off") {
      style?.remove();
      style = undefined;
      clear();
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.setAttribute("data-morphise-link-icons", "");
      style.textContent = LINK_ICON_CSS;
      document.head.appendChild(style);
    }
    markLinks(roots);
  };
  const all = () => sync([document.documentElement]);
  all();
  const unsubscribe = subscribePrefs(all);
  return watchDom({ added: sync, settled: sync }, () => {
    unsubscribe();
    style?.remove();
    clear();
  });
}
