// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): shared/page.ts
import { fontSize, heading, headingLineHeight, lineHeight, textSize } from "../design/tokens";

/** The small size of a page's type scale: captions, notes, table headers and code. */
const SMALL = fontSize.sm;
import { KIT_CSS_BASE, KIT_CSS_LOOK, KIT_SCRIPT, KIT_WIDGETS } from "./page-kit";
import { pageMode } from "./html";
import { resourcePolicy } from "./page-policy";
// The page an html_render call published, as the chat frames it: the app's theme, the built-in styles and the boot script. Shared so the
// daemon can lay a page out the same way when it checks it (server/page-check.ts).

export interface HtmlColors {
  surface0: string;
  surface1: string;
  surface2: string;
  border: string;
  foreground: string;
  foregroundMuted: string;
  accent: string;
  accentForeground: string;
  statusSuccess: string;
  statusWarning: string;
  statusDanger: string;
}

export const isLight = (hex: string) => {
  const m = /^#([0-9a-f]{6})/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 140;
};

/**
 * The variables a page styles itself with; posted again when the app's theme changes. `series` are the chart colors mermaid and Pele use.
 * `fonts.text` and `fonts.code` are the reply and code sizes from Settings > Appearance; without them `compact` (Paseo's layout flag)
 * picks the default reply size. Either way a page's text matches the replies around it.
 */
export function themeCss(c: HtmlColors, fonts: { sans: string; mono: string; text?: number; code?: number }, series: readonly string[], compact = false) {
  const scheme = isLight(c.surface0) ? "light" : "dark";
  // Settings > Appearance text and code sizes when the app passes them, so a page reads at the size of the replies around it.
  const text = fonts.text ?? textSize(compact);
  const small = fonts.code ?? SMALL;
  const vars: Record<string, string> = {
    "--fg": c.foreground,
    "--muted": c.foregroundMuted,
    "--bg": c.surface0,
    "--surface": c.surface1,
    "--surface-2": c.surface2,
    "--border": c.border,
    "--accent": c.accent,
    "--accent-fg": c.accentForeground,
    "--success": c.statusSuccess,
    "--warning": c.statusWarning,
    "--danger": c.statusDanger,
    ...Object.fromEntries(series.slice(0, 6).map((color, i) => [`--chart-${i + 1}`, color])),
    "--radius": "8px",
    "--text": `${text}px`,
    "--leading": `${lineHeight(text)}px`,
    "--small": `${small}px`,
    ...Object.fromEntries(
      Object.entries(heading).flatMap(([h, scale]) => {
        const size = Math.round(text * scale);
        return [[`--${h}`, `${size}px`], [`--${h}-leading`, `${headingLineHeight(size)}px`]];
      }),
    ),
    "--font": fonts.sans,
    "--mono": fonts.mono,
  };
  return `:root{color-scheme:${scheme};${Object.entries(vars).map(([k, v]) => `${k}:${v};`).join("")}}`;
}

// The kit the tool's description promises (server/html.ts), drawn to Paseo's own scale (shared/design/tokens.ts): the defaults a page
// starts from, so one with no CSS of its own still looks like the replies around it. All of it sits in the `kit-base` layer, under the
// page's own styles (the later `page` layer), so the page designs itself: anything it styles wins, and what it leaves alone keeps the kit's
// look. KIT_BASE holds resets and layout, KIT_LOOK the look (type, colour, borders, padding).
const KIT_BASE = [
  "*,*::before,*::after{box-sizing:border-box}",
  // An important declaration in the first layer outranks every other rule but inline styles, so hidden always hides.
  "[hidden]{display:none!important}",
  "html{background:transparent;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;scrollbar-width:none}html::-webkit-scrollbar{display:none}body{margin:0;width:100%}",
  "h1,h2,h3,h4,h5,h6{margin:0;text-wrap:balance}p{margin:0;text-wrap:pretty}ul,ol{margin:0;padding-left:20px}blockquote,figure{margin:0}hr{margin:12px 0}",
  // Readable at any width: long words and links wrap, lines stay under about 75 characters, pictures and a page's own drawings shrink to fit.
  // Table cells only break a word that can't fit, and numbers and headings never wrap, so a wide table keeps its columns and scrolls in its box.
  "p,li,dd,figcaption,blockquote{overflow-wrap:anywhere}td,th{overflow-wrap:break-word}th,td.num{white-space:nowrap}img{max-width:100%;height:auto}svg:not(.mk-svg){max-width:100%;height:auto}",
  "details>:not(summary){margin:0 12px 12px}summary{list-style:none;display:flex;align-items:center;gap:8px}summary::-webkit-details-marker{display:none}",
  "summary::before{content:'';width:6px;height:6px;flex:none;transform:rotate(-45deg);transition:transform .15s ease-out}details[open]>summary::before{transform:rotate(45deg)}",
  "pre{margin:0;overflow:auto}",
  ".stack{display:flex;flex-direction:column;gap:12px}.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
  // Plain blocks in normal flow (the page's body, its lone wrappers and cards, marked by the kit script) get the .stack rhythm as margins,
  // so a page written without layout classes isn't a wall of touching blocks. A heading sits closer to what it introduces.
  // Only block elements are spaced, and only after a shown block: inline chips and buttons keep their line, a hidden element adds no space,
  // and boxes the kit script found out of flow (.mk-out: absolute or fixed) keep their own offsets.
  ".mk-flow>:where(p,div,section,article,main,header,footer,nav,aside,figure,ul,ol,dl,table,pre,blockquote,details,form,fieldset,hr,h1,h2,h3,h4,h5,h6):not([hidden],.mk-out)~:where(p,div,section,article,main,header,footer,nav,aside,figure,ul,ol,dl,table,pre,blockquote,details,form,fieldset,hr,h1,h2,h3,h4,h5,h6):not(.chip,.mk-out,.mk-tip){margin-top:12px}",
  ".card.mk-flow>:where(p,div,section,article,main,header,footer,nav,aside,figure,ul,ol,dl,table,pre,blockquote,details,form,fieldset,hr,h1,h2,h3,h4,h5,h6):not([hidden],.mk-out)~:where(p,div,section,article,main,header,footer,nav,aside,figure,ul,ol,dl,table,pre,blockquote,details,form,fieldset,hr,h1,h2,h3,h4,h5,h6):not(.chip,.mk-out,.mk-tip){margin-top:8px}",
  ".mk-flow>:where(h1,h2,h3,h4,h5,h6):not([hidden])+:where(p,div,section,article,main,header,footer,nav,aside,figure,ul,ol,dl,table,pre,blockquote,details,form,fieldset,hr,h1,h2,h3,h4,h5,h6):not(.chip,.mk-out,.mk-tip){margin-top:8px}",
  // Report rhythm belongs to the layout owner, not margins on arbitrary headings or chart internals.
  ".report,.report-section,.report-heading,.report-data{display:flex;flex-direction:column;min-width:0}",
  ".report{gap:24px;--report-legend-row:8px;--report-legend-column:16px;--report-legend-bottom:12px}.report-section{gap:12px}.report-heading{gap:8px}.report-data{gap:16px}",
  // Tiles sit side by side while each has room for a two-line label; below that they stack in one column, never one left alone on a row.
  ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px}@media (max-width:480px){.grid:has(>.stat:nth-child(3)){grid-template-columns:1fr}}",
  ".stat{display:flex;flex-direction:column;gap:4px;min-width:0}.stat .value{text-align:left}",
  ".chip{display:inline-flex;align-items:center;gap:6px;vertical-align:middle;white-space:nowrap}",
  ".chip.good::before,.chip.warn::before,.chip.bad::before,.chip.info::before{content:'';width:7px;height:7px;flex:none}",
  "button,input,select,textarea{margin:0}",
  // Full width, as Paseo draws a table in a reply.
  // Every table fills the page's width, as every other block does, so pages read the same at any size.
  "table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top}",
  // A table too wide for the reader's width (marked by the kit script) becomes one card per row: its first cell the title, every other
  // value under its column's name, so a phone reads every column without scrolling sideways.
  "table.mk-stacked,table.mk-stacked>tbody,table.mk-stacked>tbody>tr,table.mk-stacked>tbody>tr>td{display:block;width:100%}table.mk-stacked>thead{display:none}",
  "table.mk-stacked>tbody>tr>td{display:grid;grid-template-columns:minmax(96px,40%) 1fr;column-gap:12px;white-space:normal;text-align:left}",
  "table.mk-stacked>tbody>tr>td[data-mk-label]::before{content:attr(data-mk-label)}table.mk-stacked>tbody>tr>td:not([data-mk-label]){display:block}",
  "table.mk-stacked>tbody>tr>td:first-child{display:block}table.mk-stacked>tbody>tr>td:first-child::before{content:none}",
  "table.mk-stacked>tbody>tr>td>*{justify-self:start}",
  "table.mk-stacked>tbody>tr{overflow:hidden}table.mk-stacked>tbody>tr+tr{margin-top:8px}table.mk-stacked>tbody>tr>td:first-child{margin-bottom:4px}",
  // Numeric columns: the header follows its values (the kit script marks it), so a right-aligned column has a right-aligned title.
  "th.num{text-align:right}",
].join("");

export const KIT_LOOK = [
  "html,body{font:var(--text)/var(--leading) var(--font);color:var(--fg)}",
  ":where(p,li,dd,dt,td,th,figcaption,blockquote,label,summary,legend){font-size:var(--text);line-height:var(--leading)}",
  "h1,h2,h3,h4,h5,h6{font-weight:650;color:var(--fg);letter-spacing:-0.011em}h6{color:var(--muted)}",
  "h1{font-size:var(--h1);line-height:var(--h1-leading)}h2{font-size:var(--h2);line-height:var(--h2-leading)}h3{font-size:var(--h3);line-height:var(--h3-leading)}",
  "h4{font-size:var(--h4);line-height:var(--h4-leading)}h5{font-size:var(--h5);line-height:var(--h5-leading)}h6{font-size:var(--h6);line-height:var(--h6-leading)}",
  ".muted{color:var(--muted)}.small,.small :where(p,li,dd,dt,td,th,figcaption,blockquote,label,summary,legend){font-size:var(--small);line-height:18px}",
  "a{color:var(--accent);text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--accent) 35%,transparent);text-underline-offset:3px;transition:text-decoration-color .15s ease-out}a:hover{text-decoration-color:currentColor}",
  "li::marker{color:var(--muted)}li+li{padding-top:4px}",
  "blockquote{padding:12px;background:var(--surface);border-left:3px solid var(--surface-2);color:color-mix(in srgb,var(--fg) 80%,transparent)}",
  "hr{border:0;border-top:1px solid var(--border)}",
  "code,kbd,pre,samp{font-family:var(--mono);font-size:var(--small)}",
  ":not(pre)>code,kbd,samp{padding:1px 5px;border-radius:4px;background:var(--surface-2);border:0}kbd{border:1px solid var(--border)}",
  "pre{padding:12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);line-height:1.5}",
  "mark{background:color-mix(in srgb,var(--warning) 33%,transparent);color:inherit;padding:0 4px;border-radius:4px}",
  "::selection{background:color-mix(in srgb,var(--accent) 30%,transparent)}body *{scrollbar-width:thin;scrollbar-color:var(--border) transparent}",
  ":focus-visible{outline:2px solid var(--accent);outline-offset:-2px}",
  "details{border:1px solid var(--border);border-radius:8px;background:var(--surface)}",
  "summary{cursor:pointer;padding:8px 12px;border-radius:8px;font-weight:500}summary:hover{background:color-mix(in srgb,var(--fg) 5%,transparent)}",
  "summary::before{border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted)}",
  ".card{padding:16px;border-radius:12px;background:var(--surface);border:1px solid color-mix(in srgb,var(--border) 70%,transparent)}",
  // A stat is a tile of its own (label, then value, both from the left); inside a card it is just its text, so cards never nest.
  ".stat{padding:14px 16px;border-radius:10px;background:color-mix(in srgb,var(--fg) 3%,var(--bg));border:1px solid color-mix(in srgb,var(--border) 60%,transparent)}.card.stat{padding:16px}.card .stat{padding:0;background:none;border:0}",
  ".stat .label{color:var(--muted);font-size:var(--small);line-height:18px}.stat .value{font-size:clamp(22px,4vw,28px);font-weight:650;letter-spacing:-0.02em;line-height:1.15;font-variant-numeric:tabular-nums}",
  // A chip is Paseo's tag: a 22px pill (20px line and its border); a tone adds a coloured dot, and the word carries the meaning.
  ".chip{padding:0 9px;border-radius:9999px;font-size:var(--small);font-weight:500;line-height:22px;background:color-mix(in srgb,var(--fg) 7%,transparent);border:0;color:var(--fg)}",
  ".chip.good{background:color-mix(in srgb,var(--success) 16%,transparent)}.chip.warn{background:color-mix(in srgb,var(--warning) 18%,transparent)}.chip.bad{background:color-mix(in srgb,var(--danger) 16%,transparent)}.chip.info{background:color-mix(in srgb,var(--accent) 16%,transparent)}",
  ".chip.good::before{border-radius:9999px;background:var(--success)}.chip.warn::before{border-radius:9999px;background:var(--warning)}",
  ".chip.bad::before{border-radius:9999px;background:var(--danger)}.chip.info::before{border-radius:9999px;background:var(--accent)}",
  "button{font:inherit;font-size:var(--text);line-height:20px;color:var(--fg);padding:5px 12px;min-height:32px;border-radius:6px;border:1px solid var(--border);background:var(--surface);cursor:pointer;transition:border-color .15s ease-out,background-color .15s ease-out}",
  "button:hover{border-color:var(--muted)}button:disabled{opacity:.5;cursor:default}",
  "button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}button.primary:hover{filter:brightness(1.08)}",
  // A selected toggle or tab, which a mock-up marks with ARIA (or .active).
  "button[aria-pressed=true],button.active,button[aria-current],[role=tab][aria-selected=true],[role=tab].active{background:var(--surface-2);border-color:var(--muted);color:var(--fg)}",
  "input,select,textarea{font:inherit;font-size:var(--text);line-height:20px;color:var(--fg);background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:5px 8px;min-height:32px}::placeholder{color:var(--muted)}",
  "input[type=range],input[type=checkbox],input[type=radio]{accent-color:var(--accent);padding:0;min-height:0;border:0;background:none}",
  // Tables as Paseo draws them in a reply: a line round the table and every cell, a bold header on the third surface, rows shaded from
  // the page background; hover lays a tint over the shade, and an inline cell background (a heatmap) still wins.
  "table{border:0;font-variant-numeric:tabular-nums}",
  "th,td{padding:9px 14px;border:0;border-bottom:1px solid color-mix(in srgb,var(--border) 70%,transparent)}",
  "th{font-weight:600;font-size:var(--small);color:var(--muted);background:none;border-bottom-color:var(--border)}",
  "tbody tr:last-child>td{border-bottom:0}",
  "tbody tr:hover>td{background:color-mix(in srgb,var(--fg) 4%,transparent)}",
  // Stacked table cards: a card per row with the row's title in bold; labels muted; no inner grid lines.
  "table.mk-stacked{border:0;background:none}table.mk-stacked>tbody>tr{border:1px solid color-mix(in srgb,var(--border) 70%,transparent);border-radius:10px;background:color-mix(in srgb,var(--fg) 3%,var(--bg))}",
  "table.mk-stacked>tbody>tr>td{border:0;background:none!important;padding:4px 14px}",
  "table.mk-stacked>tbody>tr>td:first-child{padding-top:10px;padding-bottom:6px;font-weight:600;border-bottom:1px solid var(--border)}table.mk-stacked>tbody>tr>td:last-child{padding-bottom:10px}",
  "table.mk-stacked>tbody>tr>td::before{color:var(--muted);font-weight:400}",
].join("");

// Applies the theme the chat posts and reports the content's height, so the frame fits the page instead of scrolling inside it.
// A report within two seconds of the reader's own click, key or edit says so (`input`): the chat lets only those shrink the frame.
// A link to another site opens in the system browser through the chat (or a new tab, on its own), never in place of the page. A framed srcdoc
// page resolves relative links against the chat's own address, so an "#anchor" sets the page's hash itself (it scrolls, hashchange fires)
// and other relative links do nothing. Esc and app shortcuts (⌘ or Ctrl chords, but not clipboard, undo or select-all, nor in a text field) reach the
// chat unless one of the page's own listeners handled them; the check waits a tick so they all run first.
const BOOT = `(function(){var t=document.getElementById("cp-theme"),r=document.documentElement,h=-1,w=-1,u=-1e9;addEventListener("message",function(e){var d=e.data;if(e.source===parent&&d&&d.type==="cp-html-theme"&&typeof d.css==="string")t.textContent=d.css;});function post(){var v=Math.ceil(r.scrollHeight>r.clientHeight?r.scrollHeight:r.getBoundingClientRect().height),x=innerWidth;if(v!==h||x!==w){h=v;w=x;parent.postMessage({type:"cp-html-height",height:v,width:x,input:performance.now()-u<2000},"*");}}if(window.ResizeObserver){var o=new ResizeObserver(post);o.observe(r);document.addEventListener("DOMContentLoaded",function(){o.observe(document.body);post();});}addEventListener("load",post);["click","keydown","input","change"].forEach(function(n){addEventListener(n,function(e){if(e.isTrusted)u=performance.now();},true)});document.addEventListener("click",function(e){var l=e.isTrusted&&e.composedPath().find(function(n){return n&&n.matches&&n.matches("a[href]");}),h,u;if(!l)return;h=l.getAttribute("href").trim();if(h.charAt(0)==="#"){e.preventDefault();location.hash=h;return;}try{u=new URL(h);}catch(x){if(parent!==window)e.preventDefault();return;}if(!/^https?:$/.test(u.protocol))return;if(parent!==window){e.preventDefault();parent.postMessage({type:"cp-html-link",url:u.href},"*");}else{l.setAttribute("target","_blank");l.setAttribute("rel","noopener");}},true);if(parent!==window)addEventListener("keydown",function(e){var n=e.composedPath()[0],k=e.key==="Escape"||(e.metaKey||e.ctrlKey)&&!/^(?:[acvxyz]|Meta|Control|Shift|Alt)$/i.test(e.key)&&!(n&&(n.isContentEditable||/^(?:INPUT|TEXTAREA|SELECT)$/.test(n.tagName)));if(!e.isTrusted||e.isComposing||!k)return;setTimeout(function(){if(!e.defaultPrevented)parent.postMessage({type:"cp-html-key",key:e.key,code:e.code,metaKey:e.metaKey,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,altKey:e.altKey},"*");});});})();`;

// A page on its own (browser tab) has no chat around it: it takes the chat's background and a centered column.
const STANDALONE = "html{background:var(--bg)}body{max-width:1120px;margin:0 auto;padding:32px 24px}";

/**
 * What a page may reach, in every place it runs (chat frame, daemon's check, browser tab): nothing on the network but scripts, styles and
 * fonts over https, since the tool's description lets a page load a library from an https CDN (so a script or style address can still carry
 * data out), and workers from blob: URLs, which charting libraries make. Its local images arrive inlined as data URIs.
 */
export const PAGE_POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; style-src 'unsafe-inline' https:; font-src https: data:; img-src data: blob:; worker-src blob:; connect-src 'none'; form-action 'none'";
export const SELF_CONTAINED_POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; worker-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";

/**
 * The agent's page after a head of ours: the policy, theme, kit, boot script and the helpers (./page-kit.ts). A meta policy covers only what follows it, so the page comes
 * after all of it. The parser still files the page's own <meta>, <style>, <title> and <link> into this head, folds its <html> attributes onto
 * the root and drops its doctype and <head> tag.
 */
export function htmlPage(html: string, theme: string, standalone = false, session?: string, tools?: string) {
  if (session !== undefined && !/^[a-zA-Z0-9-]{1,100}$/.test(session)) throw new Error("Expected a bounded alphanumeric HTML session ID");
  const mockup = pageMode(html) === "mockup";
  const policy = resourcePolicy(html) === "self-contained" ? SELF_CONTAINED_POLICY : PAGE_POLICY;
  const envelope = (script: string) => session === undefined ? script : script.replace(/parent\.postMessage\(\{/g, `parent.postMessage({version:1,session:${JSON.stringify(session)},`).replace('e.source===parent&&d&&', `e.source===parent&&d&&d.session===${JSON.stringify(session)}&&d.version===1&&`).replace('e.source === parent && d &&', `e.source === parent && d && d.session === ${JSON.stringify(session)} && d.version === 1 &&`);
  const readiness = session === undefined ? "" : `<script>(function(){function post(state){parent.postMessage({type:"morphise-page-status",version:1,session:${JSON.stringify(session)},state:state},"*");}addEventListener("error",function(){post("error");});addEventListener("unhandledrejection",function(){post("error");});document.addEventListener("DOMContentLoaded",function(){post("ready");});})();</script>`;
  const head = `<meta http-equiv="Content-Security-Policy" content="${policy}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style id="cp-theme">${theme}</style><style>@layer kit-base,page;@layer kit-base{${KIT_BASE}${KIT_CSS_BASE}${KIT_LOOK}${KIT_CSS_LOOK}}${KIT_WIDGETS}${standalone ? STANDALONE : ""}</style>${readiness}<script>${envelope(BOOT)}</script><script>${envelope(KIT_SCRIPT)}</script>${session && tools && !standalone ? `<script>${tools}</script>` : ""}`;
  return `<!doctype html><html><head>${head}</head>${mockup ? html : layerPageStyles(html)}`;
}

// The page's own <style> elements (not those inside scripts, templates, text areas or comments, and not a closing tag that never comes).
const STYLE_SCAN = /<!--[\s\S]*?-->|<(script|template|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi;

/** Whether a style's braces pair up, outside strings and comments; one that closes early would leave its later rules outside the layer. */
function balanced(css: string) {
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) return false;
      i = end + 1;
    } else if (ch === '"' || ch === "'") {
      for (i++; i < css.length && css[i] !== ch; i++) if (css[i] === "\\") i++;
    } else if (ch === "{") depth++;
    else if (ch === "}" && --depth < 0) return false;
  }
  return depth === 0;
}

/** The end of an at-rule that runs to a semicolon, past strings and brackets. */
function statementEnd(css: string, from: number) {
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      for (i++; i < css.length && css[i] !== ch; i++) if (css[i] === "\\") i++;
    } else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === ";" && depth <= 0) return i + 1;
  }
  return css.length;
}

/** `@import url(a) screen;` as `@import url(a) layer(page) screen;`; an import that names its own layer keeps it. */
function layerImport(rule: string) {
  const m = /^@import\s+(url\([^)]*\)|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*([\s\S]*?);?\s*$/i.exec(rule);
  if (!m) return rule;
  const rest = m[2]!.trim();
  if (/^layer\b/i.test(rest)) return rule.trim().endsWith(";") ? rule.trim() : `${rule.trim()};`;
  return `@import ${m[1]} layer(page)${rest ? ` ${rest}` : ""};`;
}

/** One style's CSS inside the `page` layer, or null when its braces don't balance (the html_render check reports those). */
function layerCss(css: string): string | null {
  const cdata = /^(\s*<!\[CDATA\[)([\s\S]*?)(\]\]>\s*)$/.exec(css);
  if (cdata) {
    const inner = layerCss(cdata[2]!);
    return inner === null ? null : `${cdata[1]}${inner}${cdata[3]}`;
  }
  let body = css.replace(/^\s*<!--/, "").replace(/-->\s*$/, "");
  const imports: string[] = [];
  for (;;) {
    const lead = /^\s*(\/\*[\s\S]*?\*\/\s*)*/.exec(body)![0].length;
    const rest = body.slice(lead);
    if (/^@charset\b/i.test(rest)) body = rest.slice(statementEnd(rest, 0));
    else if (/^@import\b/i.test(rest)) {
      const end = statementEnd(rest, 0);
      imports.push(layerImport(rest.slice(0, end)));
      body = rest.slice(end);
    } else break;
  }
  if (!balanced(body)) return null;
  return `${imports.join("")}@layer page{${body.trim()}}`;
}

const cssType = (attributes: string) => /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1]?.toLowerCase();

/** The agent's page with each of its own CSS <style> blocks in the `page` layer; scripts' own style types (text/tailwindcss) stay as they are. */
export function layerPageStyles(html: string) {
  return html.replace(STYLE_SCAN, (match, raw: string | undefined, attributes: string | undefined, css: string | undefined) => {
    if (raw !== undefined || css === undefined) return match;
    const type = cssType(attributes ?? "");
    if (type && type !== "text/css") return match;
    const layered = layerCss(css);
    return layered === null ? match : `<style${attributes}>${layered}</style>`;
  });
}

/** The CSS of the page's own style blocks whose braces don't balance, which stay outside the layer. */
export function unbalancedStyles(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(STYLE_SCAN)) {
    const [, raw, attributes, css] = m;
    if (raw !== undefined || css === undefined) continue;
    const type = cssType(attributes ?? "");
    if (!(type && type !== "text/css") && layerCss(css) === null) out.push(css);
  }
  return out;
}
