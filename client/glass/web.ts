import { COMPOSER_FIELD } from "../polish/web/composer-field";
import { Platform } from "react-native";
import { type DomElement, watchDom, type WebDocument } from "../polish/web/dom";
import { GLASS } from "../../shared/polish/theme";

declare const document: Omit<WebDocument, "createElement"> & { body: DomElement; documentElement: DomElement; createElement(tag: "canvas"): Canvas; createElement(tag: "style" | "div"): DomElement };
declare const navigator: { userAgentData?: { brands?: { brand: string }[] } };
declare const ResizeObserver: new (callback: () => void) => { observe(element: DomElement): void; disconnect(): void };
declare function requestAnimationFrame(callback: () => void): number;
interface Canvas {
  width: number;
  height: number;
  getContext(kind: "2d"): { createImageData(w: number, h: number): { data: Uint8ClampedArray }; putImageData(image: unknown, x: number, y: number): void } | null;
  toDataURL(): string;
}

// Morphise Glass, after Apple's Liquid Glass as liquidglassdesign.com describes it for the web
// (liquidglassdesign.com/blog/liquid-glass-css-svg, /liquid-glass-background, /liquid-glass-vs-glassmorphism):
// - Glass is for the floating layer only: the sidebar, the message box, the screen header's buttons, menus. The chat
//   itself stays a calm, solid surface ("don't use Liquid Glass in the content layer").
// - Each piece of glass is a thick lens: a light tint, a small blur with extra saturation, a lit top rim brighter than its
//   bottom rim, a soft sheen, a shadow lifting it off the page. A large blur turns it back into frosted glassmorphism.
// - On a dark page glass needs light to catch, so the window behind it carries two soft, colourless glows: the glass
//   stays neutral and translucent, and only its rim and sheen catch the light.
// - In Chromium the backdrop bends at the rim only, through a displacement map drawn for each pane's size and corner
//   radius (flat grey in the middle, pushing pixels along the edge normal near it). Other browsers keep the CSS glass.
// - Reduced transparency turns every pane solid.
// The styles apply only while the root carries ROOT, which `installGlass` sets.
export const GLASS_ROOT = "data-morphise-glass";
const ROOT = GLASS_ROOT;
const SHELL = "data-morphise-glass-shell";
const LENS = "data-morphise-glass-lens";

const sidebarPane = '[data-testid="leading-region-slot"]';
const sidebarPanel = `${sidebarPane} > *`;
const composer = '[data-testid="message-input-root"]';
const composerCard = `${composer} > div > div > div:has(${COMPOSER_FIELD})`;
const menus = ':is([data-menu-surface="true"], [data-testid="combobox-desktop-container"], [data-testid="workspace-hover-card"])';
const headerButtons = '[data-testid="composer-dock-header"] :is([role="button"], button):not([data-testid^="workspace-tab-"])';

// The glass recipe, one token each (liquidglassdesign.com/blog/liquid-glass-theme's token set, tuned for a dark page).
const TINT = "rgba(255, 255, 255, 0.04)";
const TINT_STRONG = "rgba(28, 30, 34, 0.62)";
// The chat sheet: Morphise's page colour, a touch cooler so it sits with the glass.
const CONTENT = "#121317";
const BLUR = "blur(10px) saturate(180%) brightness(1.06)";
const RIM = [
  "inset 0 1px 0 rgba(255, 255, 255, 0.22)", // lit top rim
  "inset 0 -1px 0 rgba(255, 255, 255, 0.05)", // faint bottom rim
  "inset 0 0 0 0.5px rgba(255, 255, 255, 0.14)", // hairline edge
  "inset 1px 0 0 rgba(255, 255, 255, 0.04)", // the side facing the light
].join(", ");
const LIFT = "0 1px 2px rgba(0, 0, 0, 0.35), 0 14px 40px rgba(0, 0, 0, 0.38)";
// A sheen from the top left, where the light comes from; brighter on the rim than inside.
const SHEEN = "radial-gradient(130% 60% at 18% 0%, rgba(255, 255, 255, 0.10), transparent 58%)";
const glass = (tint: string) => `
  background: ${SHEEN}, ${tint} !important;
  -webkit-backdrop-filter: ${BLUR} !important;
  backdrop-filter: ${BLUR} !important;
  box-shadow: ${RIM}, ${LIFT} !important;
  border-color: transparent !important;`;

export const GLASS_CSS = `
html[${ROOT}] body {
  background:
    radial-gradient(40vw 36vh at 4% -6%, rgba(255, 255, 255, 0.075), transparent 70%),
    radial-gradient(34vw 40vh at 0% 92%, rgba(255, 255, 255, 0.04), transparent 70%),
    #0b0b0c fixed !important;
}
/* The window's own layers (the sidebar slot's ancestors, marked by markShell) let the backdrop through. */
html[${ROOT}] [${SHELL}] { background-color: transparent !important; }

/* The sidebar floats as one glass pane, inset from the window's edges with concentric corners. */
html[${ROOT}] ${sidebarPane} { padding: 8px 8px 8px 8px !important; box-sizing: border-box; }
html[${ROOT}] ${sidebarPanel} {
  position: relative;
  border-radius: 18px !important;
  overflow: hidden;
  ${glass(TINT)}
}
html[${ROOT}] ${sidebarPane} {
  --colors-surface-sidebar: transparent !important;
  --colors-surface-sidebar-hover: rgba(255, 255, 255, 0.06) !important;
  --colors-surface-sidebar-selected: rgba(255, 255, 255, 0.11) !important;
}
/* Rows on the glass: the selected one is a lighter lens of its own. */
html[${ROOT}] ${sidebarPane} [aria-selected="true"] { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), inset 0 0 0 0.5px rgba(255, 255, 255, 0.08); }
/* Morphise's sticky section cards keep their place but take the glass instead of the old page colour. */
html[${ROOT}] ${sidebarPane} [data-testid^="morphise-status-sticky-"] { background-color: transparent !important; }
/* Rows scroll under the headings, so a heading is dense enough to hide them. */
html[${ROOT}] ${sidebarPane} [data-testid^="morphise-status-heading-"] { background: rgba(30, 32, 37, 0.86) !important; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 0 0 0.5px rgba(255, 255, 255, 0.05); }

/* The chat stays a calm, solid page (the content layer), so text always sits on one colour; Paseo pins its width, so it
   keeps its place and only its colour changes. Its left edge meets the glass with a soft shadow instead of a divider. */
html[${ROOT}] ${sidebarPane} ~ * { border-color: transparent !important; }
html[${ROOT}] ${sidebarPane} ~ :last-child {
  --colors-surface0: ${CONTENT};
  background-color: ${CONTENT} !important;
  box-shadow: -1px 0 0 rgba(255, 255, 255, 0.04), -18px 0 40px rgba(0, 0, 0, 0.25);
}
html[${ROOT}] ${sidebarPane} ~ :not(:last-child) { background-color: transparent !important; }

/* The message box is the main floating control: a capsule of glass over the chat. */
html[${ROOT}] ${composerCard} {
  border-radius: 22px !important;
  ${glass("rgba(36, 38, 44, 0.55)")}
}
html[${ROOT}] ${composerCard}:focus-within {
  box-shadow: ${RIM}, 0 0 0 1px color-mix(in srgb, ${GLASS.accent} 50%, transparent), 0 0 24px color-mix(in srgb, ${GLASS.accent} 18%, transparent), ${LIFT} !important;
}

/* Header buttons share the glass, as toolbar items do. */
html[${ROOT}] ${headerButtons} { border-radius: 999px !important; }
html[${ROOT}] ${headerButtons}:hover { background: rgba(255, 255, 255, 0.07) !important; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 0.5px rgba(255, 255, 255, 0.1) !important; }

/* Menus grow out of the glass: denser, since text sits on them. */
html[${ROOT}] ${menus} {
  border-radius: 14px !important;
  ${glass(TINT_STRONG)}
}

/* Reduced transparency, or a high-contrast request: every pane goes solid, with a clear edge. */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  html[${ROOT}] :is(${sidebarPanel}, ${composerCard}, ${menus}) {
    background: #1b1c20 !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22) !important;
  }
  html[${ROOT}] body { background: #0b0b0c !important; }
}
`;

// The lens: in Chromium the backdrop is bent through each pane's own displacement map. A map is neutral grey (no shift) over
// the flat middle and, within BEZEL of the edge, pulls pixels in from further inside along the edge's normal, strongest at
// the rim. color-interpolation-filters="sRGB" keeps 128 at "no shift". Only Chromium runs an SVG filter inside
// backdrop-filter (WebKit bug 245510; Firefox drops it), so the lens is added only there.
const BEZEL = 22;
const SCALE = 42;
const LENS_BLUR = "blur(3px) saturate(180%) brightness(1.06)";
// The map is drawn per pane, so very large panes skip it rather than walk millions of pixels on every resize.
const MAX_LENS_PIXELS = 1_600_000;

export const bendSupported = () => navigator.userAgentData?.brands?.some((entry) => entry.brand === "Chromium") ?? false;

/** A displacement map for a rounded rectangle of `w` by `h` with corner radius `r`: red is the x shift, green the y shift. */
export function lensMap(w: number, h: number, r: number, bezel = BEZEL): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  const radius = Math.min(r, w / 2, h / 2);
  // Signed distance to the rounded rectangle: negative inside.
  const sdf = (x: number, y: number) => {
    const qx = Math.abs(x - w / 2) - (w / 2 - radius);
    const qy = Math.abs(y - h / 2) - (h / 2 - radius);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inset = -sdf(x + 0.5, y + 0.5);
      let dx = 0;
      let dy = 0;
      if (inset > 0 && inset < bezel) {
        const nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
        const ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
        const length = Math.hypot(nx, ny) || 1;
        const t = 1 - inset / bezel;
        const strength = t * t;
        dx = (-nx / length) * strength;
        dy = (-ny / length) * strength;
      }
      const i = (y * w + x) * 4;
      data[i] = 128 + dx * 127;
      data[i + 1] = 128 + dy * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return data;
}

function lensFilter(id: string, href: string, w: number, h: number) {
  return `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${SCALE}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
}

/** Turns Morphise Glass on for the page; returns its cleanup. Web and desktop only. */
export function installGlass(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const style = document.createElement("style");
  style.textContent = GLASS_CSS;
  document.head.appendChild(style);
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
  document.body.appendChild(holder);
  const root = document.documentElement;
  root.setAttribute(ROOT, "");
  const bend = bendSupported();
  const unlens = (pane: DomElement) => { pane.removeAttribute(LENS); pane.style.removeProperty("backdrop-filter"); pane.style.removeProperty("-webkit-backdrop-filter"); };

  // The panes that get a lens, each with the size its map was drawn for.
  const lenses = new Map<DomElement, { id: string; size: string; filter: string }>();
  const writeFilters = () => { holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">${Array.from(lenses.values(), (lens) => lens.filter).join("")}</svg>`; };
  let nextId = 0;
  let pending = false;
  const drawLenses = () => {
    pending = false;
    if (!bend) return;
    const panes = Array.from(document.querySelectorAll(`${sidebarPanel}, ${composerCard}`));
    let changed = false;
    for (const [pane] of lenses) if (!panes.includes(pane) || !pane.isConnected) { unlens(pane); lenses.delete(pane); changed = true; }
    for (const pane of panes) {
      const box = pane.getBoundingClientRect();
      const w = Math.round(box.width), h = Math.round(box.height);
      if (w < 40 || h < 30 || w * h > MAX_LENS_PIXELS) continue;
      const size = `${w}x${h}`;
      if (lenses.get(pane)?.size === size) continue;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext("2d");
      if (!context) continue;
      const image = context.createImageData(w, h);
      image.data.set(lensMap(w, h, pane.matches(composerCard) ? 22 : 18));
      context.putImageData(image, 0, 0);
      // A new id per map: Chromium caches filter output by id.
      const id = `morphise-glass-lens-${nextId++}`;
      lenses.set(pane, { id, size, filter: lensFilter(id, canvas.toDataURL(), w, h) });
      changed = true;
    }
    if (!changed) return;
    // The filters first, then the panes that point at them.
    writeFilters();
    for (const [pane, { id }] of lenses) {
      if (pane.getAttribute(LENS) === id) continue;
      pane.setAttribute(LENS, id);
      pane.style.setProperty("backdrop-filter", `url(#${id}) ${LENS_BLUR}`, "important");
      pane.style.setProperty("-webkit-backdrop-filter", `url(#${id}) ${LENS_BLUR}`, "important");
    }
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(drawLenses);
  };

  let shell: DomElement[] = [];
  // The sidebar slot's ancestors draw the page colour behind it; they are marked again as Paseo re-renders.
  const markShell = () => {
    const next: DomElement[] = [];
    for (let element = document.querySelector(sidebarPane)?.parentElement ?? null; element && element !== document.body; element = element.parentElement) next.push(element);
    for (const element of shell) if (!next.includes(element)) element.removeAttribute(SHELL);
    for (const element of next) if (!element.hasAttribute(SHELL)) element.setAttribute(SHELL, "");
    shell = next;
    schedule();
  };
  markShell();
  const resize = bend ? new ResizeObserver(schedule) : null;
  resize?.observe(document.body);
  const unwatch = watchDom({ settled: markShell }, () => {});
  return () => {
    unwatch();
    resize?.disconnect();
    for (const [pane] of lenses) unlens(pane);
    for (const element of shell) element.removeAttribute(SHELL);
    root.removeAttribute(ROOT);
    holder.remove();
    style.remove();
  };
}
