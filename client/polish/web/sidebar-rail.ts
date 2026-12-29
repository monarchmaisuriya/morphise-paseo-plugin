import { Platform } from "react-native";
import { applyStyleSheet } from "../../web";
import { RAIL_SOLID_CSS, SOLID_GAUGE } from "./rail-solid-icons";
import { watchDom, type DomElement, type WebDocument } from "./dom";
import { currentPrefs, subscribePrefs } from "../prefs";
// Lucide "circle-gauge" (ISC), Paseo's Usage icon (sidebar-nav/model.ts), drawn in the rail where the summary would not fit.
const GAUGE = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M15.6 2.7a10 10 0 1 0 5.7 5.7'/><circle cx='12' cy='12' r='2'/><path d='M13.4 10.6 19 5'/></svg>\")";
// Rail icons are dim at rest (outlined, or filled on the Minimal rail when chosen); hover, keyboard focus and the open screen bring them to full strength.
const ICON_REST = 0.55;

declare const document: WebDocument;
declare function getComputedStyle(element: DomElement): { fontFamily: string };

// Paseo 0.21.1's desktop sidebar (packages/app/src/components/left-sidebar.tsx): a border box holding the chrome row (with
// Search and New workspace), the nav scroll with the plugin header rows, a separator, the sidebar view slot, the callout,
// and footer. Paseo 0.23 moved the resize handle beside that box inside the dock frame.
const NAV_SCROLL = '[data-testid="sidebar-nav-scroll"]';
// Paseo 0.21's Search and New workspace in the sidebar's top row (left-sidebar.tsx, DesktopSidebarTopChrome). While the rail
// shows, they leave the top row: Search is a rail row of its own (client/rail-search.tsx), placed by Settings > Sidebar.
// A tab card in the workspace's tab strip (workspace-desktop-tabs-row.tsx): its top is the line the sidebar's heads align to.
const TAB_CARD = '[data-testid="workspace-tabs-row"] [data-testid^="workspace-tab-"]';
const EXPLORER = '[data-testid="workspace-explorer-sidebar"]';
const TOP_ACTIONS = '[data-testid="sidebar-search"], [data-testid="sidebar-global-new-workspace"]';
const FOOTER = '[data-testid="sidebar-footer"]';
const FOOTER_LINE = '[data-testid="sidebar-footer-bottom-line"]';
const SEPARATOR = '[data-testid="sidebar-nav-separator"]';
const ROW = '[data-testid][role="button"]';
const RESIZE_HANDLE = '[data-testid="left-sidebar-resize-handle"]';
// A plugin's multi-row block (Botwise's Bots list). In the rail it shows as one icon: its first button with an icon and
// a label (else its first button with an icon); the rest of the block is hidden until the rail is off.
const BLOCK = "[data-morphise-nav-block]";
// A row's trailing part shown in the rail: only a count (Quick Chat, Workbench). Paseo also puts the shortcut chip there on
// hover (Search's ⌘K, New workspace's ⌘N), which is hidden.
const COUNT = /^\d{1,3}\+?$/;
const RAIL = "data-morphise-rail";
const STATIC = "data-morphise-rail-static";
const FILL = "data-morphise-rail-fill";
const STYLE = "data-morphise-rail-style";
// "filled" while the Minimal rail draws filled icons.
const ICONS = "data-morphise-rail-icons";
const HIDE = "data-morphise-rail-hide";
// The designs that show a button as its icon alone: the Minimal column, and Rows, which has no column (a row of icons above
// the list and one below it, as one centred row).
const bare = (fill: string) => fill === "minimal" || fill === "rows";
const BARE = `:is([${FILL}="minimal"], [${FILL}="rows"])`;
const ROWS = `[${RAIL}="box"][${FILL}="rows"]`;
// One icon to the next in a row: the button, the 4px its frame adds, and the gap. A row with more icons than fit at that
// step gets a smaller one (--morphise-rail-row-step), so it never runs past the sidebar's edges.
const ROW_FULL_STEP = `(var(--morphise-rail-button, 36px) + 4px + var(--morphise-rail-gap))`;
const ROW_STEP = `var(--morphise-rail-row-step, calc${ROW_FULL_STEP})`;
// What a smaller step takes off each side of a header icon (zero or less).
const ROW_SQUEEZE = `(${ROW_STEP} - ${ROW_FULL_STEP}) / 2`;
// The Rows design's one row: the header icons, then the footer icons, one step apart and centred in the sidebar.
const ROW_ICONS = `(var(--morphise-rail-heads, 0) + var(--morphise-rail-items, 0))`;
// A footer icon's left edge in that row: after the header icons, in the footer's order.
const ROW_LEFT = `calc(50% - ${ROW_ICONS} * ${ROW_STEP} / 2 + (var(--morphise-rail-heads, 0) + var(--morphise-rail-order, 0)) * ${ROW_STEP} + (${ROW_STEP} - var(--morphise-rail-button, 36px)) / 2)`;
// Paseo's Usage footer row (usage/sidebar-item.tsx): a button holding the usage summary, with no icon of its own once loaded.
const USAGE = '[data-testid="sidebar-usage"]';
const GLYPH = "data-morphise-rail-glyph";
// Paseo's fixed footer buttons, each listed in Settings > Sidebar > Footer by a Morphise item (client/rail-footer-buttons.tsx)
// whose marker names the button. While those items are registered, the rail shows a button only where its item is on, in the
// list's order.
export const RAIL_FOOTER_BUTTONS = [
  { id: "rail-add-project", title: "Add project", testID: "sidebar-add-project" },
  { id: "rail-hosts", title: "Hosts", testID: "sidebar-hosts-trigger" },
  { id: "rail-help", title: "Help and support", testID: "sidebar-help" },
  { id: "rail-settings", title: "Settings", testID: "sidebar-settings" },
] as const;
const BUTTON_MARKER = "data-morphise-rail-button";
let footerButtonsListed = false;
/** Called while the footer items that list Paseo's footer buttons are registered. */
export function listRailFooterButtons(listed: boolean) {
  footerButtonsListed = listed;
  notifyRail();
}
// Paseo 0.21's sidebar rows (components/ui/press-row.tsx) are a box holding an empty press target laid over the row, then the
// icon and label in a sibling that lets presses through, then the trailing slot. Plugin markup can still put the icon inside
// its button. `railRow` finds the box to shrink in either shape.
const SPLIT = "data-morphise-rail-split";
// Below this the sidebar is a phone or a narrow overlay: Paseo's own layout stays.
const MIN_WIDTH = 240;
// Paseo's footer measures its own width to decide how many buttons fit and moves the rest behind a menu
// (sidebar-footer-layout.ts). It keeps this width in the rail, so all five stay buttons, and draws them as a column.
const FOOTER_MEASURE_WIDTH = 240;

// Whether the rail is on screen right now, so the navigation restyle steps aside only then (and still applies when the
// rail setting is on but the sidebar is too narrow or an overlay).
let railApplied = false;
const railListeners = new Set<() => void>();
const notifyRail = () => { for (const listener of railListeners) listener(); };
export const sidebarRailApplied = () => railApplied;
export function subscribeSidebarRail(listener: () => void) {
  railListeners.add(listener);
  return () => { railListeners.delete(listener); };
}

const W = "var(--morphise-rail-width, 52px)";
// The space between two rail buttons, in the header and the footer alike: wider when the buttons are drawn as cards.
export function railGap(fill: string): number {
  return fill === "filled" || fill === "bordered" ? 8 : bare(fill) ? 2 : 4;
}
const CARD_HEIGHT = 36;
// A rail button's side. A minimal button shows only its 16px icon, so the space seen is measured between icons: 26px buttons
// 2px apart in a 40px column leave 12px on every side of an icon.
export function railButton(fill: string): number {
  return bare(fill) ? 26 : CARD_HEIGHT;
}
const MINIMAL_WIDTH = 40;
// How far the first and last buttons sit inside the edges of the list's first and last cards. A button you can see has its
// own edge on the card's; a minimal one shows only its icon, so it reaches past the card until the icon's edge is on it.
const cardInset = (fill: string, icon: number) => (bare(fill) ? (icon - railButton(fill)) / 2 : 0);
const B = "var(--morphise-rail-button, 36px)";
const INSET = "var(--morphise-rail-inset, 0px)";
const ROW_FILL = "var(--colors-surface-sidebar-hover, var(--colors-surface2))";

// The nav scroll is pulled out of the flow into a column on the left; the view slot, callout and footer rows shift right
// of it and the view slot takes the height the nav used. The chrome row stays full width above both, because macOS's
// window buttons are 78px wide (Paseo constants/layout.ts DESKTOP_TRAFFIC_LIGHT_WIDTH). The footer's icon line is placed
// at the bottom of the rail; its ancestors drop their own positioning so it is placed against the sidebar box. The resize
// handle is absolutely positioned by Paseo and is left alone.
// The space between the status bar's top line and the rail's last footer button and the sidebar's last bottom card, which
// end on the same line.
export const PANE_BOTTOM_INSET = 10;

export const SIDEBAR_RAIL_CSS = `
[${RAIL}="box"] { position: relative; box-sizing: border-box; }
[${RAIL}="box"] > :is([${RAIL}="content"], [${RAIL}="after"]) { margin-left: ${W} !important; min-width: 0; max-width: calc(100% - ${W}) !important; box-sizing: border-box; }
[${RAIL}="box"] > [${RAIL}="nav"] { position: absolute !important; left: 0; top: calc(var(--morphise-rail-top, 0px) + ${INSET}); bottom: var(--morphise-rail-footer, 0px); width: ${W} !important; max-height: none !important; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; padding-top: var(--morphise-rail-head, 8px); padding-bottom: 8px; z-index: 1; }
[${RAIL}="box"]::before { content: ""; position: absolute; left: calc(${W} - 1px); top: var(--morphise-rail-top, 0px); bottom: 0; width: 1px; background: var(--colors-border); pointer-events: none; z-index: 1; }
[${RAIL}="box"] > [${RAIL}="separator"] { display: none !important; }
[${RAIL}="box"] > [${RAIL}="content"] { flex: 1 1 auto !important; min-height: 0 !important; }
[${RAIL}="nav"] [${RAIL}="group"] { display: flex !important; flex-direction: column !important; align-items: center !important; gap: var(--morphise-rail-gap) !important; padding: 0 !important; }
[${RAIL}="nav"] :is([${RAIL}="frame"], [${RAIL}="wrap"]) { width: calc(${B} + 4px) !important; min-width: 0 !important; max-width: calc(${B} + 4px) !important; padding: 0 !important; margin: 0 !important; position: relative; background-color: transparent !important; }
[${RAIL}="nav"] [${RAIL}="frame"] > * { width: calc(${B} + 4px) !important; min-width: 0 !important; }
[${RAIL}="nav"] [${RAIL}="wrap"] { display: flex !important; justify-content: center !important; align-items: center !important; }
[${RAIL}="row"] { width: ${B} !important; min-width: ${B} !important; max-width: ${B} !important; height: ${B} !important; min-height: ${B} !important; padding: 0 !important; justify-content: center !important; align-items: center !important; gap: 0 !important; flex: 0 0 auto !important; border-radius: 8px; margin: 0 auto !important; box-sizing: border-box; }
[${RAIL}="row"]:hover, [${RAIL}="row"][aria-selected="true"], [${RAIL}="row"]:has(> [${RAIL}="press"][aria-selected="true"]) { background-color: ${ROW_FILL} !important; }
:is([${RAIL}="row"], [${RAIL}="press"]):focus-visible { outline: 2px solid var(--colors-accent); outline-offset: -2px; }
:is([${RAIL}="row"], [${RAIL}="press"]):focus:not(:focus-visible) { outline: none !important; box-shadow: none !important; }
[${RAIL}="press"] { border-radius: 8px; }
[${RAIL}="face"] { flex: 1 1 auto !important; justify-content: center !important; align-items: center !important; padding: 0 !important; gap: 0 !important; min-height: 0 !important; }
:is([${RAIL}="row"]:not([${SPLIT}]) > :not(svg):not(:first-child), [${RAIL}="label"]) { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }
[${RAIL}="row"]:not([${SPLIT}]) ~ :not([${RAIL}="badge"]) { display: none !important; }
[${RAIL}="badge"] { position: absolute !important; top: 0 !important; right: 0 !important; left: auto !important; bottom: auto !important; width: auto !important; padding: 0 3px !important; min-width: 14px; height: 14px; display: flex !important; align-items: center; justify-content: center; border-radius: 7px; background: var(--colors-surface2); font-size: 10px !important; line-height: 14px !important; pointer-events: none; }
[${RAIL}="badge"] * { font-size: 10px !important; line-height: 14px !important; padding: 0 !important; transform: none !important; }
:is([${RAIL}="row"], [${RAIL}="footer"]) svg { width: var(--morphise-rail-icon, 16px) !important; height: var(--morphise-rail-icon, 16px) !important; }
:is([${RAIL}="row"], [${RAIL}="footer"]) svg { opacity: ${ICON_REST}; transition: opacity 120ms ease; }
:is([${RAIL}="row"], [${RAIL}="footer"]) svg * { stroke: var(--colors-foreground-muted, var(--colors-foreground)) !important; stroke-width: var(--morphise-rail-stroke, 2.25px) !important; transition: stroke 120ms ease; }
:is([${RAIL}="row"]:hover, [${RAIL}="row"]:focus-within, [${RAIL}="row"][aria-selected="true"], [${RAIL}="row"]:has(> [${RAIL}="press"][aria-selected="true"]), [${RAIL}="footer"] [role="button"]:hover, [${RAIL}="footer"] [role="button"]:focus-visible) svg { opacity: 1; }
:is([${RAIL}="row"]:hover, [${RAIL}="row"]:focus-within, [${RAIL}="row"][aria-selected="true"], [${RAIL}="row"]:has(> [${RAIL}="press"][aria-selected="true"]), [${RAIL}="footer"] [role="button"]:hover, [${RAIL}="footer"] [role="button"]:focus-visible) svg * { stroke: var(--colors-foreground) !important; }
${RAIL_SOLID_CSS(`[${ICONS}="filled"] :is([${RAIL}="row"], [${RAIL}="footer"])`, `[${ICONS}="filled"] :is([${RAIL}="row"][aria-selected="true"], [${RAIL}="row"]:has(> [${RAIL}="press"][aria-selected="true"]))`)}
[${STATIC}] { position: static !important; }
[${STATIC}="empty"] { border-top-width: 0 !important; }
[${RAIL}="footer"] { position: absolute !important; left: 0; bottom: 0; width: ${FOOTER_MEASURE_WIDTH}px !important; min-height: 0 !important; display: grid !important; grid-template-columns: ${W} minmax(0, 1fr); justify-items: center; align-items: center; row-gap: 4px; padding: 8px 0 !important; box-sizing: border-box; pointer-events: none; z-index: 2; }
[${RAIL}="footer"] > * { grid-column: 1; pointer-events: auto; }
/* Paseo adds its own Usage icon to the icon line whenever the Usage footer item is off (sidebar-footer-layout.ts,
   sidebarFooterActions). In the rail, Settings > Sidebar > Footer alone decides whether Usage shows, so that icon never does. */
[${RAIL}="box"] [data-testid="sidebar-usage-icon"] { display: none !important; }
[${RAIL}="footer"] [role="button"] { width: ${B} !important; height: ${B} !important; border-radius: 8px; box-sizing: border-box; }
[${RAIL}="footer"] [role="button"]:hover { background-color: ${ROW_FILL} !important; }
[${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"]) :is([${RAIL}="row"], [${RAIL}="footer"] [role="button"]) { background-color: var(--morphise-rail-button-bg, var(--colors-surface1, var(--colors-surface2))) !important; border: 1px solid var(--colors-border) !important; }
[${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"]) :is([${RAIL}="row"], [${RAIL}="footer"] [role="button"]):hover, [${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"]) :is([${RAIL}="row"][aria-selected="true"], [${RAIL}="row"]:has(> [${RAIL}="press"][aria-selected="true"])) { background-color: var(--colors-surface2) !important; border-color: var(--colors-border) !important; }
[${RAIL}="box"][${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"], ${BARE})::before { display: none; }
/* With filled, bordered or minimal buttons there is no divider, so the list's 8px card margin already spaces it from the buttons: the
   list starts at the buttons' right edge (8px in from the column's right side), and the gaps window-button, button-card and
   card-sidebar edge are all 8px. */
[${RAIL}="box"][${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"], ${BARE}):not([${STYLE}="container"]) > :is([${RAIL}="content"], [${RAIL}="after"]) { margin-left: calc(${W} - 8px) !important; max-width: calc(100% - ${W} + 8px) !important; }
[${RAIL}="box"] { --morphise-rail-gap: ${railGap("empty")}px; }
[${RAIL}="box"][${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"]) { --morphise-rail-gap: ${railGap("filled")}px; }
[${RAIL}="box"][${FILL}]:is([${FILL}="filled"], [${FILL}="bordered"]) [${RAIL}="footer"] { row-gap: 8px; }
[${FILL}="bordered"] { --morphise-rail-button-bg: transparent; }
[${RAIL}="box"]${BARE} { --morphise-rail-gap: ${railGap("minimal")}px; }
${BARE} :is([${RAIL}="row"], [${RAIL}="footer"] [role="button"]) { border-radius: 6px; }
${BARE} [${RAIL}="footer"] { row-gap: ${railGap("minimal")}px; padding: ${railGap("minimal")}px 0 calc(8px + ${INSET}) !important; }
${BARE} [${RAIL}="badge"] { top: -4px !important; right: -4px !important; }
/* Filled container: a panel 8px in from the window edge and 4px from the list, with the workspace toolbar's 6px corner
   (Morphise's control radius); the icons and footer buttons move 2px right to stay centred in it. */
[${RAIL}="box"][${STYLE}="container"]::before { left: 8px; width: calc(${W} - 12px); top: calc(var(--morphise-rail-top, 0px) + 4px); bottom: 6px; z-index: 0; box-sizing: border-box; border: 1px solid var(--colors-border); border-radius: 6px; background: var(--colors-surface1, var(--colors-surface2)); }
[${RAIL}="box"][${STYLE}="container"] > [${RAIL}="nav"] { padding-left: 4px; }
[${RAIL}="box"][${STYLE}="container"] [${RAIL}="footer"] { grid-template-columns: calc(${W} + 4px) minmax(0, 1fr); }
/* Rows: no column. The header icons and then the footer icons are one centred row above the list, and the list takes
   the sidebar's full width and height. */
${ROWS} > [${RAIL}="nav"] { position: relative !important; top: auto; bottom: auto; width: 100% !important; flex: 0 0 auto !important; overflow: visible; padding: var(--morphise-rail-head, 8px) calc(6px + ${INSET}) 4px; }
${ROWS} [${RAIL}="nav"] [${RAIL}="group"] { flex-direction: row !important; justify-content: center !important; padding-right: calc(var(--morphise-rail-items, 0) * ${ROW_STEP}) !important; }
/* A row with no frame of its own takes the 2px a frame gives on each side, so every icon is one step from the next. */
${ROWS} [${RAIL}="nav"] [${RAIL}="group"] > [${RAIL}="row"] { margin: 0 calc(2px + ${ROW_SQUEEZE}) !important; }
${ROWS} [${RAIL}="nav"] [${RAIL}="group"] > [${RAIL}="frame"] > [${RAIL}="wrap"] { margin: 0 calc(${ROW_SQUEEZE}) !important; }
/* The header row spans the sidebar, over the footer icons at its end: only its own icons take the pointer. */
${ROWS} > [${RAIL}="nav"] { pointer-events: none; }
${ROWS} > [${RAIL}="nav"] :is([${RAIL}="row"], [${RAIL}="press"], [${RAIL}="wrap"]) { pointer-events: auto; }
${ROWS} [${RAIL}="footer"] { width: 100% !important; position: static !important; display: flex !important; flex-direction: row; padding: 0 !important; }
${ROWS} [${RAIL}="footer-item"] { left: ${ROW_LEFT}; top: var(--morphise-rail-row-top, 0px); bottom: auto !important; width: ${B} !important; z-index: 2 !important; }
${ROWS} [${RAIL}="footer"] > [${RAIL}="footer-button"] { left: ${ROW_LEFT}; top: var(--morphise-rail-row-top, 0px); bottom: auto !important; z-index: 2 !important; }
[${HIDE}] { display: none !important; }
/* Sidebar footer items (Settings > Sidebar > Footer, in its order and visibility) as icons above the footer's own buttons;
   items that are not rows (a status bar) stay under the list. */
[${RAIL}="footer-rows"][${RAIL}-moved="all"] { padding: 0 !important; gap: 0 !important; }
[${RAIL}="box"] { --morphise-rail-footer: calc(var(--morphise-rail-line, 0px) + var(--morphise-rail-items, 0) * var(--morphise-rail-step, 40px)); }
[${RAIL}="footer-item"] { position: absolute !important; left: 0; bottom: calc(var(--morphise-rail-line, 0px) + var(--morphise-rail-slot, 0) * var(--morphise-rail-step, 40px)) !important; width: ${W} !important; height: ${B} !important; margin: 0 !important; padding: 0 !important; display: flex !important; justify-content: center !important; align-items: center !important; z-index: 2; }
[${RAIL}="box"][${STYLE}="container"] [${RAIL}="footer-item"] { width: calc(${W} + 4px) !important; }
[${RAIL}="footer"] > [${RAIL}="footer-button"] { position: absolute !important; left: calc((${W} - ${B}) / 2); bottom: calc(var(--morphise-rail-line, 0px) + var(--morphise-rail-slot, 0) * var(--morphise-rail-step, 40px)) !important; width: ${B}; height: ${B}; display: flex; justify-content: center; align-items: center; }
[${RAIL}="box"][${STYLE}="container"] [${RAIL}="footer"] > [${RAIL}="footer-button"] { left: calc((${W} + 4px - ${B}) / 2); }
[${RAIL}="footer-item"] > :not([${RAIL}="row"]):not(:has([${RAIL}="row"])) { position: absolute !important; width: 1px !important; height: 1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; }
[${RAIL}="footer-item"] :is([${RAIL}="frame"], [${RAIL}="wrap"]) { width: ${B} !important; padding: 0 !important; margin: 0 !important; display: flex !important; justify-content: center !important; }
[${GLYPH}] > * { position: absolute !important; width: 1px !important; height: 1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; }
[${GLYPH}]::before { content: ""; width: var(--morphise-rail-icon, 16px); height: var(--morphise-rail-icon, 16px); background-color: var(--colors-foreground-muted, var(--colors-foreground)); -webkit-mask: ${GAUGE} center / contain no-repeat; mask: ${GAUGE} center / contain no-repeat; opacity: ${ICON_REST}; transition: opacity 120ms ease, background-color 120ms ease; }
[${GLYPH}]:hover::before { background-color: var(--colors-foreground); opacity: 1; }
[${ICONS}="filled"] [${GLYPH}]::before { -webkit-mask-image: ${SOLID_GAUGE}; mask-image: ${SOLID_GAUGE}; }
[data-morphise-rail-tip] { position: fixed; z-index: 2147483000; pointer-events: none; transform: translateY(-50%); padding: 4px 8px; border-radius: 6px; border: 1px solid var(--colors-border); background: var(--colors-popover, var(--colors-surface2)); color: var(--colors-popover-foreground, var(--colors-foreground)); font-size: 12px; line-height: 16px; white-space: nowrap; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3); }
`;

/** Presses one of Paseo's own sidebar buttons, which the rail keeps in the page while hiding it. */
function pressPaseoButton(testID: string): boolean {
  if (Platform.OS !== "web" || typeof document === "undefined") return false;
  const button = document.querySelector(`[data-testid="${testID}"]`);
  if (!button) return false;
  button.click();
  return true;
}

/** Opens Paseo's Command Center through its own Search button. */
export const openSearch = () => pressPaseoButton("sidebar-search");
/** Opens Paseo's Schedules through its own footer button. */
export const openSchedules = () => pressPaseoButton("sidebar-schedules");

/** The row a press target belongs to: its box when the icon sits in a sibling (Paseo 0.21), else the target itself. */
export function railRow(press: DomElement): { box: DomElement; face: DomElement | null } {
  const empty = press.firstElementChild === null && !(press.textContent ?? "").trim();
  const face = empty ? press.nextElementSibling : null;
  if (face && press.parentElement && !face.matches('[role="button"]') && face.querySelector("svg")) return { box: press.parentElement, face };
  return { box: press, face: null };
}

const isInside = (ancestor: DomElement, element: DomElement) => {
  for (let step: DomElement | null = element; step; step = step.parentElement) if (step === ancestor) return true;
  return false;
};

type Tags = Map<DomElement, Map<string, string>>;
const put = (tags: Tags, element: DomElement, name: string, value: string) => {
  const entry = tags.get(element) ?? new Map<string, string>();
  entry.set(name, value);
  tags.set(element, entry);
};

export function installSidebarRail() {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  let attributes: Tags = new Map();
  let styles: Tags = new Map();
  let clearStyle: (() => void) | null = null;
  let tip: DomElement | null = null;

  const hideTip = () => { tip?.remove(); tip = null; };
  // A tooltip for the rail's icons: their labels are hidden, and a native title appears only after a long delay. It is
  // a single floating element, so the rail's own scroll clipping cannot cut it off.
  const onOver = (event: { target: unknown }) => {
    const target = event.target as DomElement | null;
    const row = railApplied && target && typeof target.closest === "function" ? target.closest(`[${RAIL}="row"]`) : null;
    const label = row?.getAttribute("aria-label") ?? row?.querySelector(`[${RAIL}="press"]`)?.getAttribute("aria-label");
    if (!row || !label) return hideTip();
    if (!tip) {
      tip = document.createElement("div");
      tip.setAttribute("data-morphise-rail-tip", "");
      tip.setAttribute("aria-hidden", "true");
      (document.body as DomElement).appendChild(tip);
    }
    const rect = row.getBoundingClientRect();
    tip.textContent = label;
    // The tooltip sits on <body>, which Paseo leaves without a font (it sets one on the app root); take the icon's own.
    tip.style.setProperty("font-family", getComputedStyle(row.querySelector(`[${RAIL}="label"]`) ?? row).fontFamily);
    // Beside the icon in a column; under it in a row, or over it where the row is the sidebar's last line.
    const inRow = row.closest(ROWS) !== null, low = rect.top > document.documentElement.getBoundingClientRect().height / 2;
    tip.style.setProperty("left", `${Math.round(inRow ? rect.left : rect.right + 8)}px`);
    tip.style.setProperty("top", `${Math.round(inRow ? (low ? rect.top - 18 : rect.bottom + 18) : rect.top + rect.height / 2)}px`);
  };

  const commit = (next: Tags, current: Tags, set: (element: DomElement, name: string, value: string) => void, unset: (element: DomElement, name: string) => void) => {
    for (const [element, entry] of current) for (const name of entry.keys()) if (!next.get(element)?.has(name)) unset(element, name);
    for (const [element, entry] of next) for (const [name, value] of entry) set(element, name, value);
    return next;
  };
  const setAttribute = (element: DomElement, name: string, value: string) => { if (element.getAttribute(name) !== value) element.setAttribute(name, value); };
  const removeAttribute = (element: DomElement, name: string) => element.removeAttribute(name);
  const setStyle = (element: DomElement, name: string, value: string) => { if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value); };
  const removeStyle = (element: DomElement, name: string) => element.style.removeProperty(name);

  // The box that holds both the nav scroll and the footer, as a direct-child parent of each.
  const findBox = (nav: DomElement): DomElement | null => {
    for (let box = nav.parentElement; box && box !== document.documentElement; box = box.parentElement) {
      if (box.querySelector(FOOTER)) return box;
    }
    return null;
  };
  const childOf = (box: DomElement, element: DomElement): DomElement | null => {
    let child: DomElement | null = element;
    while (child && child.parentElement !== box) child = child.parentElement;
    return child;
  };

  // Tags one row for the rail: the row to shrink, and on Paseo 0.21 rows its press target, icon, label and trailing slot.
  const tagRow = (tags: Tags, press: DomElement) => {
    const { box: row, face } = railRow(press);
    put(tags, row, RAIL, "row");
    if (face) {
      put(tags, row, SPLIT, "");
      put(tags, press, RAIL, "press");
      put(tags, face, RAIL, "face");
      for (const part of Array.from(face.children)) if (!part.matches("svg") && !part.querySelector("svg")) put(tags, part, RAIL, "label");
      // After the face: the trailing slot. A count shows as the badge; anything else (a shortcut chip) is hidden.
      for (let slot = face.nextElementSibling; slot; slot = slot.nextElementSibling)
        if (COUNT.test(slot.textContent?.trim() ?? "")) put(tags, slot, RAIL, "badge");
        else put(tags, slot, HIDE, "");
    }
    return { box: row, face };
  };

  const sync = () => {
    let footerLine: DomElement | null = null;
    let controlledLine = false;
    // The Rows design: the first header icon, whose top the footer icons share.
    let rowHead: DomElement | null = null;
    let rowIcons = 0;
    const nextAttributes: Tags = new Map();
    const nextStyles: Tags = new Map();
    const prefs = currentPrefs();
    const nav = prefs.sidebarRail ? document.querySelector(NAV_SCROLL) : null;
    const box = nav ? findBox(nav) : null;
    const navChild = box && nav ? childOf(box, nav) : null;
    const footer = box?.querySelector(FOOTER) ?? null;
    const footerChild = box && footer ? childOf(box, footer) : null;
    // The handle identifies a resizable dock. Keep the rail on its content box, not the frame that owns resizing.
    const docked = box?.querySelector(RESIZE_HANDLE) || box?.parentElement?.querySelector(`:scope > ${RESIZE_HANDLE}`);
    if (nav && box && navChild && footer && footerChild && docked && box.getBoundingClientRect().width >= MIN_WIDTH) {
      put(nextAttributes, box, RAIL, "box");
      put(nextAttributes, box, FILL, prefs.sidebarRailFill);
      put(nextAttributes, box, STYLE, prefs.sidebarRailStyle);
      put(nextAttributes, box, ICONS, bare(prefs.sidebarRailFill) ? prefs.sidebarRailIcons : "outlined");
      put(nextStyles, box, "--morphise-rail-icon", `${prefs.sidebarRailIconSize}px`);
      put(nextStyles, box, "--morphise-rail-stroke", `${prefs.sidebarRailIconWeight}px`);
      // Filled buttons need 36px + 8px on each side; the container needs the same minimum to contain its buttons.
      const inRows = prefs.sidebarRailFill === "rows";
      // Rows has no column: 8px is the width at which the list starts at the sidebar's edge (its cards bring their own margin).
      const width = inRows ? 8 : prefs.sidebarRailFill === "minimal" ? MINIMAL_WIDTH : prefs.sidebarRailFill !== "empty" || prefs.sidebarRailStyle === "container" ? Math.max(52, prefs.sidebarRailWidth) : prefs.sidebarRailWidth;
      put(nextStyles, box, "--morphise-rail-button", `${railButton(prefs.sidebarRailFill)}px`);
      put(nextStyles, box, "--morphise-rail-inset", `${cardInset(prefs.sidebarRailFill, prefs.sidebarRailIconSize)}px`);
      put(nextStyles, box, "--morphise-rail-width", `${width}px`);
      put(nextAttributes, navChild, RAIL, "nav");
      const children = Array.from(box.children);
      const navIndex = children.indexOf(navChild);
      // The rail starts below the chrome row so it never sits under macOS's window buttons.
      const lead = navIndex > 0 ? children[navIndex - 1]! : null;
      const top = lead ? Math.max(0, Math.round(lead.getBoundingClientRect().bottom - box.getBoundingClientRect().top)) : 0;
      // The first rail button's top meets the top of the workspace's tab cards (Paseo's tab strip), so the rail's head, the
      // sidebar's first card and the tabs share one line. The tabs can start above the chrome row's foot; then the rail and
      // the sidebar view lift into that row by the difference. With no tab strip on screen the usual 8px gap stays.
      // Paseo keeps other open workspaces' tab strips mounted but hidden (retained-panel.tsx, display none: a zero box), and the
      // Explorer panel has its own tab strip; the line is the shown workspace's own tab cards.
      const tab = Array.from(document.querySelectorAll(TAB_CARD)).find((card) => !card.closest(EXPLORER) && card.getBoundingClientRect().height > 0) ?? null;
      const measured = tab ? Math.round(tab.getBoundingClientRect().top - box.getBoundingClientRect().top - top) : NaN;
      const head = Number.isFinite(measured) && measured > -top && measured < 40 ? measured : 8;
      const lift = Math.min(0, head);
      put(nextStyles, box, "--morphise-rail-top", `${top + lift}px`);
      if (inRows && lift < 0) put(nextStyles, navChild, "margin-top", `${lift}px`);
      put(nextStyles, box, "--morphise-rail-head", `${Math.max(0, head)}px`);
      let contentPlaced = false;
      if (lead) for (const action of Array.from(lead.querySelectorAll(TOP_ACTIONS))) put(nextAttributes, action, HIDE, "");
      children.forEach((child, index) => {
        if (child === navChild || child === docked) return;
        // Before the nav: the chrome row, kept above the list in the content column.
        if (index < navIndex) return void put(nextAttributes, child, RAIL, "lead");
        if (child.matches(SEPARATOR)) return void put(nextAttributes, child, RAIL, "separator");
        // The first child after the nav (the view slot) takes the stretching row; the rest (callout, footer) follow it.
        put(nextAttributes, child, RAIL, contentPlaced ? "after" : "content");
        if (!contentPlaced && lift < 0 && !inRows) put(nextStyles, child, "margin-top", `${lift}px`);
        contentPlaced = true;
      });
      const rows = Array.from(nav.querySelectorAll(ROW)).filter((row) => !row.closest(BLOCK));
      for (const block of Array.from(nav.querySelectorAll(BLOCK))) {
        // The block's icon: its first button that starts with an icon and has a label (Botwise's Bots row, or its first
        // bot), so a bare arrow or chevron button is never the one shown; else its first button that starts with an icon.
        const leads = Array.from(block.querySelectorAll('[role="button"]')).filter((button) => button.firstElementChild?.matches("svg") || button.firstElementChild?.querySelector("svg") || railRow(button).face !== null);
        const icon = leads.find((button) => (railRow(button).box.textContent ?? "").trim() !== "") ?? leads[0];
        if (!icon) continue;
        // Everything in the block beside the path down to that button is hidden while the rail shows.
        for (let element: DomElement = icon; element !== block && element.parentElement; element = element.parentElement)
          for (const sibling of Array.from(element.parentElement.children)) if (sibling !== element) put(nextAttributes, sibling, HIDE, "");
        rows.push(icon);
      }
      const group = rows[0]?.parentElement ? (() => {
        // The group is the nearest ancestor that holds every row.
        let candidate: DomElement | null = rows[0]!.parentElement;
        while (candidate && candidate !== nav && rows.some((row) => !isInside(candidate!, row))) candidate = candidate.parentElement;
        return candidate;
      })() : null;
      if (group && group !== nav) put(nextAttributes, group, RAIL, "group");
      for (const press of rows) {
        const { box: row, face } = tagRow(nextAttributes, press);
        // The frame is the row's outermost wrapper inside the group: it carries the badge and fixes the width.
        // Every wrapper in between (plugin rows add a padded one) is centred at the same width, so all icons line up.
        let frame: DomElement | null = row.parentElement;
        while (frame && frame.parentElement && frame.parentElement !== group && frame.parentElement !== nav) {
          put(nextAttributes, frame, RAIL, "wrap");
          frame = frame.parentElement;
        }
        if (frame && frame !== group) put(nextAttributes, frame, RAIL, "frame");
        const trailing = face ? null : row.nextElementSibling;
        if (trailing && COUNT.test(trailing.textContent?.trim() ?? "")) put(nextAttributes, trailing, RAIL, "badge");
      }
      const line = footer.querySelector(FOOTER_LINE);
      if (line) {
        put(nextAttributes, line, RAIL, "footer");
        // Paseo's horizontal footer has an empty flex spacer before Help. It must not become a blank grid row.
        for (const child of Array.from(line.children))
          if (!child.matches('[role="button"]') && !child.querySelector('[role="button"]') && !(child.textContent ?? "").trim()) put(nextAttributes, child, HIDE, "");
        for (let element = line.parentElement; element && element !== box; element = element.parentElement) put(nextAttributes, element, STATIC, "");
        // The list is found by what it holds: a button, a test id, or Morphise's footer button markers, which have neither
        // (with Usage off they can be all it holds).
        // Paseo draws the footer items the user keeps on (Settings > Sidebar > Footer, in that order) in one view above the
        // icon line (left-sidebar.tsx, SidebarFooterRows), then a hairline spacer. Each item that is a row moves into the rail
        // as an icon, stacked above the icon line in the same order; any other item stays under the list.
        const lineChild = childOf(footer, line);
        const rowsView = Array.from(footer.children).find((child) => child !== lineChild && child.children.length > 0 && child.querySelector(`[role="button"], [data-testid], [${BUTTON_MARKER}]`)) ?? null;
        // An item that draws nothing (Morphise's Add project dialog until it opens) takes no place in either column.
        const items = rowsView ? Array.from(rowsView.children).filter((child) => child.getBoundingClientRect().height > 0 || child.querySelector(`[role="button"], [${BUTTON_MARKER}]`)) : [];
        const moved: DomElement[] = [];
        const placedButtons = new Set<DomElement>();
        // Items that leave nothing under the list: moved icons, and button markers whether or not Paseo draws that button.
        let handled = 0;
        for (const item of items) {
          // A footer button's item: Paseo's own button, from the icon line, takes the item's place in the order.
          const named = item.querySelector(`[${BUTTON_MARKER}]`)?.getAttribute(BUTTON_MARKER);
          if (named !== undefined && named !== null) {
            handled++;
            const button = line.querySelector(`[data-testid="${named}"]`);
            const slot = button ? childOf(line, button) : null;
            if (slot) {
              placedButtons.add(slot);
              moved.push(slot);
              put(nextAttributes, slot, RAIL, "footer-button");
            }
            continue;
          }
          const usage = item.matches(USAGE) ? item : item.querySelector(USAGE);
          const press = usage ?? Array.from(item.querySelectorAll('[role="button"]')).find((button) => railRow(button).face !== null) ?? null;
          if (!press) continue;
          handled++;
          moved.push(item);
          put(nextAttributes, item, RAIL, "footer-item");
          if (usage) {
            put(nextAttributes, usage, RAIL, "row");
            put(nextAttributes, usage, GLYPH, "");
          } else {
            const { box: row } = tagRow(nextAttributes, press);
            for (let wrap = row.parentElement; wrap && wrap !== item; wrap = wrap.parentElement) put(nextAttributes, wrap, RAIL, "wrap");
          }
        }
        // Listed in Settings > Sidebar > Footer, a footer button shows only where its item is on: the rest of the icon line
        // (buttons turned off, the overflow caret, the spacer) is hidden, and the line itself only pads the column's foot.
        if (footerButtonsListed) {
          for (const child of Array.from(line.children)) if (!placedButtons.has(child)) put(nextAttributes, child, HIDE, "");
          controlledLine = true;
        }
        // Schedules is a header item of the rail (client/rail-header-buttons.tsx): Paseo's footer button stays in the page
        // for it to press, but never shows in the rail's footer.
        const schedules = line.querySelector('[data-testid="sidebar-schedules"]');
        const schedulesSlot = schedules ? childOf(line, schedules) : null;
        if (schedulesSlot && !placedButtons.has(schedulesSlot)) put(nextAttributes, schedulesSlot, HIDE, "");
        // Positions come from the icon line's height once it is a column, measured after the tags apply (below).
        // The footer buttons stack one button apart plus the same gap as the header's buttons, so the rail's top and foot match.
        const step = railButton(prefs.sidebarRailFill) + railGap(prefs.sidebarRailFill);
        put(nextStyles, box, "--morphise-rail-step", `${step}px`);
        put(nextStyles, box, "--morphise-rail-items", String(moved.length));
        if (inRows) {
          put(nextStyles, box, "--morphise-rail-heads", String(rows.length));
          rowHead = rows[0] ?? null;
          rowIcons = rows.length + moved.length;
        }
        moved.forEach((item, index) => {
          put(nextStyles, item, "--morphise-rail-slot", String(moved.length - 1 - index));
          put(nextStyles, item, "--morphise-rail-order", String(index));
        });
        const allMoved = rowsView !== null && handled > 0 && handled === items.length;
        if (rowsView && handled) {
          put(nextAttributes, rowsView, RAIL, "footer-rows");
          put(nextAttributes, rowsView, STATIC, "");
          if (allMoved) {
            put(nextAttributes, rowsView, RAIL + "-moved", "all");
            const spacer = rowsView.nextElementSibling;
            if (spacer && spacer !== lineChild && spacer.children.length === 0) put(nextAttributes, spacer, HIDE, "");
          }
        }
        // With nothing left above the icon line, the footer is now empty: its top border would draw a stray line.
        const others = Array.from(footer.children).filter((child) => child !== lineChild && !(allMoved && (child === rowsView || child === rowsView?.nextElementSibling)) && child.getBoundingClientRect().height > 0);
        if (others.length === 0) put(nextAttributes, footer, STATIC, "empty");
        // The nav column ends where the footer column starts, so neither covers the other's buttons (measured once the
        // footer is in place; until then the nav runs to the bottom).
        footerLine = line;
      }
    }
    const applied = nextAttributes.size > 0;
    if (applied) clearStyle ??= applyStyleSheet(SIDEBAR_RAIL_CSS);
    attributes = commit(nextAttributes, attributes, setAttribute, removeAttribute);
    // The icon line's height as a column, now that the tags have made it one.
    const railBox = footerLine ? Array.from(nextAttributes.keys()).find((element) => nextAttributes.get(element)?.get(RAIL) === "box") : undefined;
    if (footerLine && railBox) put(nextStyles, railBox, "--morphise-rail-line", controlledLine ? `${PANE_BOTTOM_INSET + cardInset(prefs.sidebarRailFill, prefs.sidebarRailIconSize)}px` : `${Math.round(footerLine.getBoundingClientRect().height)}px`);
    if (rowHead && railBox && rowIcons) put(nextStyles, railBox, "--morphise-rail-row-step", `${Math.min(railButton("rows") + 4 + railGap("rows"), Math.floor((railBox.getBoundingClientRect().width - 16) / rowIcons))}px`);
    if (rowHead && railBox) put(nextStyles, railBox, "--morphise-rail-row-top", `${Math.round(rowHead.getBoundingClientRect().top - railBox.getBoundingClientRect().top)}px`);
    styles = commit(nextStyles, styles, setStyle, removeStyle);
    if (!applied) { clearStyle?.(); clearStyle = null; hideTip(); }
    if (applied !== railApplied) { railApplied = applied; notifyRail(); }
  };

  const clear = () => {
    attributes = commit(new Map(), attributes, setAttribute, removeAttribute);
    styles = commit(new Map(), styles, setStyle, removeStyle);
    hideTip();
    if (railApplied) { railApplied = false; notifyRail(); }
  };

  document.addEventListener("pointerover", onOver, true);
  document.addEventListener("click", hideTip, true);
  sync();
  const unsubscribe = subscribePrefs(sync);
  const unsubscribeRail = subscribeSidebarRail(() => { if (railApplied) sync(); });
  return watchDom({ settled: sync }, () => {
    unsubscribe();
    unsubscribeRail();
    document.removeEventListener("pointerover", onOver, true);
    document.removeEventListener("click", hideTip, true);
    clearStyle?.(); clearStyle = null;
    clear();
  });
}
