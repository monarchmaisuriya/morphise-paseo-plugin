import { Platform } from "react-native";
import { type DomElement, watchDom, type WebDocument } from "../polish/web/dom";
import { GLASS } from "../../shared/polish/theme";

declare const document: WebDocument & { body: DomElement; documentElement: DomElement };
declare const navigator: { userAgentData?: { brands?: { brand: string }[] } };

// Morphise Glass: a soft backdrop painted behind the whole window, and Paseo's sidebar, header, message box and menus drawn as
// glass over it. The styles apply only while the root carries the attribute below, which `installGlass` sets.
const ROOT = "data-morphise-glass";
const BEND = "data-morphise-glass-bend";
const FILTER_ID = "morphise-glass-bend";
const SHELL = "data-morphise-glass-shell";

const sidebarPane = '[data-testid="leading-region-slot"]';
const header = '[data-testid="composer-dock-header"]';
const tabs = '[data-testid="workspace-tabs-row"]';
const composer = '[data-testid="message-input-root"]';
const composerCard = `${composer} > div > div > div:has(textarea[data-composer-input])`;
const menus = ':is([data-menu-surface="true"], [data-testid="combobox-desktop-container"], [data-testid="workspace-hover-card"])';
const statusBar = '[data-testid="morphise-status-bar"]';

const frost = (blur: number) => `-webkit-backdrop-filter: blur(${blur}px) saturate(1.6); backdrop-filter: blur(${blur}px) saturate(1.6);`;
// The bright rim of a curved pane: a lit top edge, a darker bottom edge and a hairline all round.
const rim = "inset 0 1px 0 rgba(255, 255, 255, 0.14), inset 0 -1px 0 rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.06)";

export const GLASS_CSS = `
html[${ROOT}] body {
  background:
    radial-gradient(60vw 50vh at 8% 0%, color-mix(in srgb, ${GLASS.accent} 22%, transparent), transparent 70%),
    radial-gradient(50vw 60vh at 100% 100%, rgba(80, 110, 255, 0.16), transparent 70%),
    radial-gradient(40vw 40vh at 70% 20%, rgba(180, 90, 255, 0.10), transparent 70%),
    linear-gradient(160deg, #101413 0%, #0b0b0d 55%, #0d0f14 100%) fixed !important;
}
/* The window's own layers (the sidebar slot's ancestors, marked by markShell) let the backdrop through, behind the sidebar and the chat alike. */
html[${ROOT}] [${SHELL}] { background-color: transparent !important; }
/* Inside the sidebar, Paseo's sidebar colours become see-through so the pane's glass shows. */
html[${ROOT}] ${sidebarPane} {
  --colors-surface-sidebar: transparent !important;
  --colors-surface-sidebar-hover: rgba(255, 255, 255, 0.06) !important;
  --colors-surface-sidebar-selected: rgba(255, 255, 255, 0.1) !important;
}
html[${ROOT}] ${sidebarPane} [data-testid^="morphise-status-sticky-"] { background-color: rgba(20, 20, 24, 0.55) !important; ${frost(16)} }

html[${ROOT}] ${sidebarPane} > * {
  background-color: ${GLASS.sidebarTint} !important;
  ${frost(28)}
  box-shadow: ${rim}, 12px 0 40px rgba(0, 0, 0, 0.35);
  border-right: 0 !important;
  border-radius: 14px;
}
html[${ROOT}][${BEND}] ${sidebarPane} > * {
  -webkit-backdrop-filter: url(#${FILTER_ID}) blur(26px) saturate(1.7);
  backdrop-filter: url(#${FILTER_ID}) blur(26px) saturate(1.7);
}

html[${ROOT}] :is(${header}, ${tabs}:not([data-testid="workspace-explorer-sidebar"] *), ${statusBar}) {
  background-color: rgba(18, 18, 20, 0.45) !important;
  ${frost(18)}
  border-bottom-color: rgba(255, 255, 255, 0.06) !important;
}

html[${ROOT}] ${composerCard} {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.025)) !important;
  ${frost(24)}
  border: 0 !important;
  border-radius: 20px !important;
  box-shadow: ${rim}, 0 12px 36px rgba(0, 0, 0, 0.4) !important;
}
html[${ROOT}] ${composerCard}:focus-within {
  box-shadow: ${rim}, 0 0 0 1px color-mix(in srgb, ${GLASS.accent} 55%, transparent), 0 12px 36px rgba(0, 0, 0, 0.4) !important;
}

html[${ROOT}] ${menus} {
  background-color: rgba(24, 24, 28, 0.62) !important;
  ${frost(22)}
  border: 0 !important;
  border-radius: 12px !important;
  box-shadow: ${rim}, 0 18px 48px rgba(0, 0, 0, 0.5) !important;
}

@media (prefers-reduced-transparency: reduce) {
  html[${ROOT}] :is(${sidebarPane} > *, ${header}, ${composerCard}, ${menus}) { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; background-color: #161618 !important; }
}
`;

// The bend: soft noise shifts the backdrop a few pixels, as thick glass does. Only Chromium runs an SVG filter inside
// backdrop-filter (WebKit bug 245510; Firefox drops it), and the attribute that turns it on is set only there.
const FILTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><filter id="${FILTER_ID}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="2" seed="7" result="noise"/><feGaussianBlur in="noise" stdDeviation="3" result="soft"/><feDisplacementMap in="SourceGraphic" in2="soft" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;

export const bendSupported = () => navigator.userAgentData?.brands?.some((entry) => entry.brand === "Chromium") ?? false;

/** Turns Morphise Glass on for the page; returns its cleanup. Web and desktop only. */
export function installGlass(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const style = document.createElement("style");
  style.textContent = GLASS_CSS;
  document.head.appendChild(style);
  const holder = document.createElement("div");
  holder.innerHTML = FILTER_SVG;
  document.body.appendChild(holder);
  const root = document.documentElement;
  root.setAttribute(ROOT, "");
  if (bendSupported()) root.setAttribute(BEND, "");
  let shell: DomElement[] = [];
  // The sidebar slot's ancestors draw the page colour behind it; they are marked again as Paseo re-renders.
  const markShell = () => {
    const next: DomElement[] = [];
    for (let element = document.querySelector(sidebarPane)?.parentElement ?? null; element && element !== document.body; element = element.parentElement) next.push(element);
    for (const element of shell) if (!next.includes(element)) element.removeAttribute(SHELL);
    for (const element of next) if (!element.hasAttribute(SHELL)) element.setAttribute(SHELL, "");
    shell = next;
  };
  markShell();
  const unwatch = watchDom({ settled: markShell }, () => {});
  return () => {
    unwatch();
    for (const element of shell) element.removeAttribute(SHELL);
    root.removeAttribute(ROOT);
    root.removeAttribute(BEND);
    holder.remove();
    style.remove();
  };
}
