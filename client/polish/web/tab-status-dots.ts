import { Platform } from "react-native";
import { STATUS_DOTS, STATUS_SPIN_MS, statusDot } from "../../../shared/status-dot";
import type { Indicator } from "../../../shared/profile";
import { applyStyleSheet } from "../../web";
import { watchDom, type WebDocument } from "./dom";

declare const document: WebDocument;

// Paseo 0.21.1's workspace tab, read from the live desktop window: the tab button (workspace-tab-<identity>: agent_<id>, a
// draft's draft_<id> while it creates its agent, and the rest; workspace-desktop-tabs-row.tsx) holds a handle
// marked with its status (data-status-bucket: running, waiting, needs_input, failed, attention, done or none), whose first
// child is the icon slot (workspace-desktop-tabs-row.tsx tabIcon), holding Paseo's StatusIcon box: the provider icon, then
// its status ring, dot or alert laid over the icon's corner (status-icon.tsx), all present only while the tab has that status.
// Morphise hides those overlays and draws its status spinner on the provider icon's corner instead, in the same colours and speeds as
// the sidebar's (status-dots.ts).
// Every tab kind shares the handle, so any tab Paseo gives a status (an agent, or a draft creating its agent) gets the spinner.
const TAB = '[data-testid^="workspace-tab-"]';
const HANDLE = `${TAB} > [data-status-bucket]`;
const BUCKETS: readonly Indicator[] = ["needs_input", "failed", "running", "waiting", "attention", "done"];
const DOT = "data-morphise-tab-dot", SPIN = "data-morphise-tab-spin";
// The spinner sits on the provider icon's lower-right corner, as the sidebar's sits on its source tile: a 7px faint ring in the
// status colour with one bright quarter turning, in a disc of the tab's own colour so it reads as cut out of the icon.
const DOT_SIZE = 7, DOT_STROKE = 1.5, DOT_RING = 2, DOT_OUT = 3;

export const TAB_STATUS_CSS = `${HANDLE}[${DOT}] > :first-child > :first-child > :not(:first-child) { display: none !important; }
${HANDLE}[${DOT}] > :first-child { overflow: visible !important; position: relative !important; }
${HANDLE}[${DOT}] > :first-child::before { content: ""; position: absolute; right: -${DOT_OUT}px; bottom: -${DOT_OUT}px; width: ${DOT_SIZE + DOT_RING * 2}px; height: ${DOT_SIZE + DOT_RING * 2}px; border-radius: 50%; background: var(--morphise-tab-dot-ring, var(--colors-surface-sidebar, #141414)); pointer-events: none; z-index: 1; }
${HANDLE}[${DOT}] > :first-child::after { content: ""; position: absolute; right: ${DOT_RING - DOT_OUT}px; bottom: ${DOT_RING - DOT_OUT}px; width: ${DOT_SIZE}px; height: ${DOT_SIZE}px; box-sizing: border-box; border: ${DOT_STROKE}px solid color-mix(in srgb, var(--morphise-tab-dot-color) 30%, transparent); border-top-color: var(--morphise-tab-dot-color); border-radius: 50%; pointer-events: none; z-index: 2; animation: morphise-status-spin var(--morphise-tab-dot-spin, ${STATUS_SPIN_MS.slow}ms) linear infinite; }
@media (prefers-reduced-motion: reduce) { ${HANDLE} > :first-child::after { animation: none !important; } }`;

// The dot colours as CSS: the same sources as statusDotColor (client/ui/hues.ts), read from Paseo's published theme
// variables, so tabs match the sidebar in either theme.
const COLOR: Record<(typeof STATUS_DOTS)[number], string> = {
  waiting_on_you: "var(--colors-status-warning, #e0b040)",
  running: "var(--colors-status-dot-running, var(--morphise-running-color, #5caaf6))",
  failed: "var(--colors-status-danger, #e5484d)",
  done_unread: "var(--colors-status-success, #30a46c)",
};

interface Handle { getAttribute(name: string): string | null; setAttribute(name: string, value: string): void; removeAttribute(name: string): void; style: { setProperty(name: string, value: string): void; removeProperty(name: string): void } }

/** Marks every agent tab's handle with its status dot. */
export function markTabs(root: { querySelectorAll(selector: string): ArrayLike<Handle> }, tabColor: (handle: Handle) => string | null = () => null) {
  for (const handle of Array.from(root.querySelectorAll(HANDLE))) {
    const bucket = handle.getAttribute("data-status-bucket") as Indicator | "none" | null;
    if (!bucket || !BUCKETS.includes(bucket as Indicator)) { unmark(handle); continue; }
    const mark = statusDot(bucket as Indicator);
    if (!mark) { unmark(handle); continue; }
    const { dot, spin } = mark;
    if (handle.getAttribute(DOT) !== dot) handle.setAttribute(DOT, dot);
    if (handle.getAttribute(SPIN) !== spin) handle.setAttribute(SPIN, spin);
    handle.style.setProperty("--morphise-tab-dot-color", COLOR[dot]);
    handle.style.setProperty("--morphise-tab-dot-spin", `${STATUS_SPIN_MS[spin]}ms`);
    // The ring takes the tab's own fill (selected, hovered or plain), so the dot reads as cut out of the icon on every tab.
    const ring = tabColor(handle);
    if (ring) handle.style.setProperty("--morphise-tab-dot-ring", ring); else handle.style.removeProperty("--morphise-tab-dot-ring");
  }
}

const unmark = (handle: Handle) => {
  handle.removeAttribute(DOT);
  handle.removeAttribute(SPIN);
  handle.style.removeProperty("--morphise-tab-dot-color");
  handle.style.removeProperty("--morphise-tab-dot-spin");
  handle.style.removeProperty("--morphise-tab-dot-ring");
};

export function installTabStatusDots(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const clear = applyStyleSheet(TAB_STATUS_CSS);
  // The first painted fill from the tab button down to the handle's parent; transparent ones are skipped.
  const view = globalThis as unknown as { getComputedStyle(element: unknown): { backgroundColor: string } };
  const tabColor = (handle: Handle) => {
    for (let box = (handle as unknown as { parentElement: unknown }).parentElement, steps = 0; box && steps < 4; box = (box as { parentElement: unknown }).parentElement, steps++) {
      const fill = view.getComputedStyle(box).backgroundColor;
      if (fill && fill !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(fill)) return fill;
    }
    return null;
  };
  const sync = () => markTabs(document as never, tabColor);
  sync();
  // Hovering a tab changes its fill without changing the page; re-read on pointer moves over tabs, once per frame.
  const events = globalThis as unknown as { addEventListener(type: string, listener: (event: { target: unknown }) => void, capture: boolean): void; removeEventListener(type: string, listener: (event: { target: unknown }) => void, capture: boolean): void; requestAnimationFrame(callback: () => void): number };
  let queued = false;
  const onPointer = (event: { target: unknown }) => {
    const target = event.target as { closest?(selector: string): unknown } | null;
    if (queued || !target?.closest?.(TAB)) return;
    queued = true;
    events.requestAnimationFrame(() => { queued = false; sync(); });
  };
  events.addEventListener("pointerover", onPointer, true);
  events.addEventListener("pointerout", onPointer, true);
  return watchDom({ settled: sync }, () => {
    events.removeEventListener("pointerover", onPointer, true);
    events.removeEventListener("pointerout", onPointer, true);
    for (const handle of Array.from((document as never as { querySelectorAll(s: string): ArrayLike<Handle> }).querySelectorAll(`[${DOT}]`))) unmark(handle);
    clear();
  });
}
