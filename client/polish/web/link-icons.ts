// Marks in front of links in Paseo's replies and Markdown previews (Settings › Chat › Messages › Link icons): the website's own icon, a
// file mark for paths. Paseo draws each link as a plain <a href> inside the message (its markdown Link renderer), so this only tags the
// anchor and sets one CSS variable; the link's text, address and clicks are untouched. A web link first shows a bundled logo or a globe
// in the link's colour, then the site's real icon once the daemon has it (fetched once per site, kept a week).
import { Platform } from "react-native";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { BRANDS, linkMark, readSiteIcon, type LinkMark } from "../../../shared/link-icons";
import { currentPrefs, subscribePrefs } from "../prefs";
import { watchDom, within, type DomElement, type WebDocument } from "./dom";
import { DOC } from "./selectors";

declare const document: WebDocument;

export const LINK_MARK = "data-morphise-link";
// Set on a link once its site's own icon is known; the icon itself is in --morphise-site-icon.
export const SITE_ICON = "data-morphise-site-icon";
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

// Sized to the text (0.9em), sitting on the text's middle, a small gap before the words. A site's own icon keeps its colours, with a faint
// light outline so a black icon (GitHub's) still shows on a dark theme; on a light theme the outline cannot be seen. The mark inherits the link colour through
// currentColor, so it follows themes and visited or hovered states without its own colours.
export const LINK_ICON_CSS = `${Object.entries(masks).map(([name, image]) => `[${LINK_MARK}="${name}"]::before { -webkit-mask-image: ${image}; mask-image: ${image}; }`).join("\n")}
[${LINK_MARK}]::before { content: ""; display: inline-block; width: 0.9em; height: 0.9em; margin-right: 0.3em; vertical-align: -0.12em; background-color: currentColor; -webkit-mask-size: contain; mask-size: contain; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: center; mask-position: center; opacity: 0.85; }
[${LINK_MARK}="web"]::before, [${LINK_MARK}="file"]::before, [${LINK_MARK}="code"]::before, [${LINK_MARK}="folder"]::before { opacity: 0.7; }
[${SITE_ICON}]::before { -webkit-mask-image: none; mask-image: none; background: var(--morphise-site-icon) center / contain no-repeat; opacity: 1; border-radius: 3px; filter: drop-shadow(0 0 0.6px rgba(255, 255, 255, 0.75)) drop-shadow(0 0 0.6px rgba(255, 255, 255, 0.75)); }`;

type IconSource = (host: string) => Promise<string | null>;

// Each site's icon for this session: a data URI, null for none, or the request still running.
const siteIcons = new Map<string, string | null | Promise<string | null>>();

function showSiteIcon(anchor: DomElement, uri: string) {
  anchor.style.setProperty("--morphise-site-icon", `url("${uri}")`);
  anchor.setAttribute(SITE_ICON, "");
}

function clearSiteIcon(anchor: DomElement) {
  if (!anchor.hasAttribute(SITE_ICON)) return;
  anchor.removeAttribute(SITE_ICON);
  anchor.style.removeProperty("--morphise-site-icon");
}

/** Gives a web link its site's own icon: at once when this session already has it, otherwise once the daemon answers. */
function applySiteIcon(anchor: DomElement, host: string, source: IconSource) {
  const known = siteIcons.get(host);
  if (typeof known === "string") return showSiteIcon(anchor, known);
  if (known === null) return clearSiteIcon(anchor);
  const request = known ?? source(host).then((uri) => uri, () => null);
  if (!known) siteIcons.set(host, request);
  void request.then((uri) => {
    siteIcons.set(host, uri);
    // The link may have changed address, or the setting gone off, while the icon was on its way.
    if (uri && anchor.isConnected && anchor.hasAttribute(LINK_MARK) && hostOf(anchor.getAttribute("href") ?? "") === host) showSiteIcon(anchor, uri);
  });
}

const hostOf = (href: string) => {
  if (!/^https?:\/\//i.test(href.trim())) return null;
  try { return new URL(href.trim()).hostname.toLowerCase(); } catch { return null; }
};

/** Tags every link under `roots` with its mark, and keeps the tag in step when Paseo rewrites a link's address. */
export function markLinks(roots: ArrayLike<DomElement>, source?: IconSource) {
  const list = Array.from(roots);
  // A rewrite inside a link (streaming text) reports a node below the anchor, so its own enclosing link is checked too.
  const anchors = new Set([...within(list, LINKS), ...list.map((root) => root.closest(LINKS)).filter((anchor): anchor is DomElement => anchor !== null)]);
  for (const anchor of anchors) {
    const href = anchor.getAttribute("href") ?? "";
    const mark = linkMark(href);
    const value = mark ? markValue(mark) : null;
    if (value !== anchor.getAttribute(LINK_MARK)) {
      if (value) anchor.setAttribute(LINK_MARK, value);
      else anchor.removeAttribute(LINK_MARK);
    }
    const host = mark && mark.kind !== "file" ? hostOf(href) : null;
    if (host && source) applySiteIcon(anchor, host, source);
    else clearSiteIcon(anchor);
  }
}

/** Link marks in replies while the Messages setting is on (web and desktop). */
export function installLinkIcons(client?: Pick<PluginClientContext, "rpc">) {
  const source: IconSource | undefined = client ? async (host) => (await client.rpc(readSiteIcon, { host })).dataUri : undefined;
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let style: DomElement | undefined;
  const clear = () => { for (const anchor of Array.from(document.querySelectorAll(`[${LINK_MARK}]`))) { anchor.removeAttribute(LINK_MARK); clearSiteIcon(anchor); } };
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
    markLinks(roots, source);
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
