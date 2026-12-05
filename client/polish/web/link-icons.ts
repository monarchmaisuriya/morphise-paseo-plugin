// Marks in front of links in Paseo's replies and Markdown previews (Settings › Chat › Messages › Link icons): the website's own icon, a
// file-type mark for paths. Paseo draws each link as a plain <a href> inside the message (its markdown Link renderer), so this only tags the
// anchor and sets one CSS variable; the link's text, address and clicks are untouched. A web link first shows a bundled logo or a globe
// in the link's colour; a site without a bundled logo then shows its real icon once the daemon has it (fetched once per site, kept a week).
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
// On <html> when the Link icons style is "Matching text".
const STYLE_ATTR = "data-morphise-link-style";
const LINKS = `${DOC} a[href]`;

const svg = (body: string, filled: boolean) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${filled ? 'fill="black"' : 'fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`)}")`;

// Lucide 1.7.0 shapes (ISC, see NOTICE.md), outlines like Paseo's own icons: a globe for web pages, a folder, and a mark per file type.
const OUTLINES: Record<string, string> = {
  web: "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\"/><path d=\"M2 12h20\"/>",
  folder: "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>",
  file: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/>",
  code: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 12.5 8 15l2 2.5\"/><path d=\"m14 12.5 2 2.5-2 2.5\"/>",
  text: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>",
  image: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><circle cx=\"10\" cy=\"12\" r=\"2\"/><path d=\"m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22\"/>",
  video: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M15.033 13.44a.647.647 0 0 1 0 1.12l-4.065 2.352a.645.645 0 0 1-.968-.56v-4.704a.645.645 0 0 1 .967-.56z\"/>",
  audio: "<path d=\"M11.65 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v10.35\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 20v-7l3 1.474\"/><circle cx=\"6\" cy=\"20\" r=\"2\"/>",
  archive: "<path d=\"M13.659 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v11.5\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 12v-1\"/><path d=\"M8 18v-2\"/><path d=\"M8 7V6\"/><circle cx=\"8\" cy=\"20\" r=\"2\"/>",
  sheet: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 13h2\"/><path d=\"M14 13h2\"/><path d=\"M8 17h2\"/><path d=\"M14 17h2\"/>",
  shell: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"m8 16 2-2-2-2\"/><path d=\"M12 18h4\"/>",
  secret: "<path d=\"M4 9.8V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M9 17v-2a2 2 0 0 0-4 0v2\"/><rect width=\"8\" height=\"5\" x=\"3\" y=\"17\" rx=\"1\"/>",
  config: "<path d=\"M15 8a1 1 0 0 1-1-1V2a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8z\"/><path d=\"M20 8v12a2 2 0 0 1-2 2h-4.182\"/><path d=\"m3.305 19.53.923-.382\"/><path d=\"M4 10.592V4a2 2 0 0 1 2-2h8\"/><path d=\"m4.228 16.852-.924-.383\"/><path d=\"m5.852 15.228-.383-.923\"/><path d=\"m5.852 20.772-.383.924\"/><path d=\"m8.148 15.228.383-.923\"/><path d=\"m8.53 21.696-.382-.924\"/><path d=\"m9.773 16.852.922-.383\"/><path d=\"m9.773 19.148.922.383\"/><circle cx=\"7\" cy=\"18\" r=\"3\"/>",
  data: "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>",
  font: "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M11 18h2\"/><path d=\"M12 12v6\"/><path d=\"M9 13v-.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v.5\"/>",
};

// File extension or whole file name → file-type mark; anything else with an extension is a plain file.
const TYPES: Record<string, string> = Object.fromEntries(Object.entries({
  code: "ts tsx mts cts js jsx mjs cjs py rb go rs java kt kts swift c h cc cpp cxx hpp cs php lua dart scala ex exs hs zig r jl vue svelte html htm css scss sass less astro graphql gql proto wasm ipynb makefile justfile rakefile gemfile dockerfile",
  text: "md mdx txt rst adoc org log readme license pdf doc docx rtf",
  image: "png jpg jpeg gif webp svg ico bmp tif tiff avif heic psd fig sketch",
  video: "mp4 mov webm mkv avi m4v",
  audio: "mp3 wav ogg flac m4a aac opus",
  archive: "zip tar gz tgz bz2 xz 7z rar jar war dmg iso",
  sheet: "csv tsv xls xlsx ods numbers",
  shell: "sh bash zsh fish ps1 bat cmd procfile",
  secret: "env pem key crt cer p12 pfx gpg asc lock",
  config: "json jsonc json5 yaml yml toml ini cfg conf xml plist properties editorconfig gitignore gitattributes npmrc nvmrc prettierrc eslintrc",
  data: "sql sqlite db parquet ndjson jsonl avro",
  font: "ttf otf woff woff2",
}).flatMap(([type, names]) => names.split(" ").map((name) => [name, type])));

/** The value of the anchor's mark attribute: a brand name, "web", "folder", a file-type mark or "file". */
export function markValue(mark: LinkMark): string {
  if (mark.kind === "brand") return mark.brand;
  if (mark.kind === "web") return "web";
  if (!mark.ext) return "folder";
  return TYPES[mark.ext] ?? "file";
}

const masks: Record<string, string> = { ...Object.fromEntries(Object.entries(OUTLINES).map(([name, body]) => [name, svg(body, false)])), ...Object.fromEntries(Object.entries(BRANDS).map(([name, path]) => [name, svg(`<path d="${path}"/>`, true)])) };

// Every mark sits in the same box: 1em square, centred on the text's x-height, a fixed gap before the words, so marks line up with the
// font whatever its size. Each mark is a CSS variable on the link; the box is drawn on the link, or inside its code chip when the link is
// inline code (`automations.json`), so the mark shares the chip's colour and background instead of sitting outside it. Outlines and
// logos are masks in the text colour at one opacity; a filled logo is drawn a little smaller so its weight matches an outline's.
// Sites with a bundled logo show it; any other site shows its own icon in its colours, a little inset like a logo, with a faint light
// outline so a black icon still shows on a dark theme.
// "Matching text" (the linkIconStyle pref, on <html>) keeps every mark in the text colour and never shows site icons.
const BOX = `content: ""; display: inline-block; flex: none; width: 1em; height: 1em; margin-right: 0.35em; vertical-align: -0.14em; background-color: currentColor; -webkit-mask: var(--morphise-mark) center / var(--morphise-mark-size, 100%) no-repeat; mask: var(--morphise-mark) center / var(--morphise-mark-size, 100%) no-repeat; opacity: 0.8;`;
export const LINK_ICON_CSS = `${Object.entries(masks).map(([name, image]) => `[${LINK_MARK}="${name}"] { --morphise-mark: ${image};${name in OUTLINES ? "" : " --morphise-mark-size: 84%;"} }`).join("\n")}
[${LINK_MARK}]:not(:has(> code:first-child))::before, [${LINK_MARK}] > code:first-child::before { ${BOX} }
[${LINK_MARK}] > code:first-child { white-space: nowrap; }
html:not([${STYLE_ATTR}="text"]) [${SITE_ICON}]:not(:has(> code:first-child))::before, html:not([${STYLE_ATTR}="text"]) [${SITE_ICON}] > code:first-child::before { -webkit-mask: none; mask: none; background: var(--morphise-site-icon) center / 88% no-repeat; opacity: 1; border-radius: 0.2em; filter: drop-shadow(0 0 0.5px rgba(255, 255, 255, 0.7)); }`;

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
    // A site with a bundled logo keeps it, drawn like the other marks; only other sites get their fetched icon.
    const host = mark?.kind === "web" ? hostOf(href) : null;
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
    const prefs = currentPrefs();
    if (prefs.linkIcons === "off") {
      style?.remove();
      style = undefined;
      document.documentElement.removeAttribute(STYLE_ATTR);
      clear();
      return;
    }
    if (prefs.linkIconStyle === "text") document.documentElement.setAttribute(STYLE_ATTR, "text");
    else document.documentElement.removeAttribute(STYLE_ATTR);
    if (!style) {
      style = document.createElement("style");
      style.setAttribute("data-morphise-link-icons", "");
      style.textContent = LINK_ICON_CSS;
      document.head.appendChild(style);
    }
    // Matching text never asks the daemon for site icons.
    markLinks(roots, prefs.linkIconStyle === "text" ? undefined : source);
  };
  const all = () => sync([document.documentElement]);
  all();
  const unsubscribe = subscribePrefs(all);
  return watchDom({ added: sync, settled: sync }, () => {
    unsubscribe();
    style?.remove();
    document.documentElement.removeAttribute(STYLE_ATTR);
    clear();
  });
}
