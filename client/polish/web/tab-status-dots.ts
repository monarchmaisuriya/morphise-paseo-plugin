import { Platform } from "react-native";
import { STATUS_DOTS, statusDot } from "../../../shared/status-dot";
import type { Indicator } from "../../../shared/profile";
import { readShownPullRequest, watchShownWorkspace } from "../../shown-workspace";
import { applyStyleSheet } from "../../web";
import { watchDom, type WebDocument } from "./dom";

declare const document: WebDocument;

// Paseo 0.21.1's agent tab, read from the live desktop window: the tab button (workspace-tab-agent_<id>) holds a handle
// marked with its status (data-status-bucket: running, waiting, needs_input, failed, attention, done or none), whose first
// child is the icon slot (workspace-desktop-tabs-row.tsx tabIcon), holding Paseo's StatusIcon box: the provider icon, then
// its status ring, dot or alert laid over the icon's corner (status-icon.tsx), all present only while the tab has that status.
// Morphise hides those overlays and draws its status dot after the provider icon instead, in the same colours and pulse as
// the sidebar's (status-dots.ts). A finished tab takes its colour from the shown workspace's pull request.
const TAB = '[data-testid^="workspace-tab-agent_"]';
const HANDLE = `${TAB} > [data-status-bucket]`;
const BUCKETS: readonly Indicator[] = ["needs_input", "failed", "running", "waiting", "attention", "done"];
const DOT = "data-morphise-tab-dot", PULSE = "data-morphise-tab-pulse";
// The dot sits 2px after the provider icon; the icon box takes room for it, so the label keeps Paseo's gap after the dot.
const DOT_SIZE = 6, DOT_GAP = 2, DOT_ROOM = DOT_GAP + DOT_SIZE;

export const TAB_STATUS_CSS = `${HANDLE}[${DOT}] > :first-child > :first-child > :not(:first-child) { display: none !important; }
${HANDLE}[${DOT}] > :first-child { overflow: visible !important; margin-right: ${DOT_ROOM}px !important; }
${HANDLE}[${DOT}] > :first-child::after { content: ""; position: absolute; right: -${DOT_GAP + DOT_SIZE}px; top: 50%; width: ${DOT_SIZE}px; height: ${DOT_SIZE}px; margin-top: -${DOT_SIZE / 2}px; border-radius: 50%; background: var(--morphise-tab-dot-color); pointer-events: none; }
${HANDLE}[${PULSE}="on"] > :first-child::after { animation: morphise-status-pulse var(--morphise-tab-dot-pulse, 1200ms) ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { ${HANDLE} > :first-child::after { animation: none !important; } }`;

// The dot colours as CSS: the same sources as statusDotColor (client/ui/hues.ts), read from Paseo's published theme
// variables, so tabs match the sidebar in either theme.
const COLOR: Record<(typeof STATUS_DOTS)[number], string> = {
  waiting_on_you: "var(--colors-status-warning, #e0b040)",
  running: "var(--colors-status-dot-running, var(--morphise-running-color, #5caaf6))",
  failed: "var(--colors-status-danger, #e5484d)",
  done_pr_open: "var(--colors-status-success, #30a46c)",
  done_pr_merged: "#a371f7",
  done_nothing: "var(--colors-foreground-muted, #888)",
};
const PULSE_MS: Record<(typeof STATUS_DOTS)[number], number> = { waiting_on_you: 1200, running: 1200, failed: 1200, done_pr_open: 2400, done_pr_merged: 2400, done_nothing: 2400 };

interface Handle { getAttribute(name: string): string | null; setAttribute(name: string, value: string): void; removeAttribute(name: string): void; style: { setProperty(name: string, value: string): void; removeProperty(name: string): void } }

/** Marks every agent tab's handle with its status dot. */
export function markTabs(root: { querySelectorAll(selector: string): ArrayLike<Handle> }, pullRequest: Parameters<typeof statusDot>[1]) {
  for (const handle of Array.from(root.querySelectorAll(HANDLE))) {
    const bucket = handle.getAttribute("data-status-bucket") as Indicator | "none" | null;
    if (!bucket || !BUCKETS.includes(bucket as Indicator)) { unmark(handle); continue; }
    const { dot, pulse } = statusDot(bucket as Indicator, pullRequest);
    if (handle.getAttribute(DOT) !== dot) handle.setAttribute(DOT, dot);
    if (handle.getAttribute(PULSE) !== (pulse ? "on" : "off")) handle.setAttribute(PULSE, pulse ? "on" : "off");
    handle.style.setProperty("--morphise-tab-dot-color", COLOR[dot]);
    handle.style.setProperty("--morphise-tab-dot-pulse", `${PULSE_MS[dot]}ms`);
  }
}

const unmark = (handle: Handle) => {
  handle.removeAttribute(DOT);
  handle.removeAttribute(PULSE);
  handle.style.removeProperty("--morphise-tab-dot-color");
  handle.style.removeProperty("--morphise-tab-dot-pulse");
};

export function installTabStatusDots(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const clear = applyStyleSheet(TAB_STATUS_CSS);
  const sync = () => markTabs(document as never, readShownPullRequest());
  sync();
  const stopShown = watchShownWorkspace(sync);
  return watchDom({ settled: sync }, () => {
    stopShown();
    for (const handle of Array.from((document as never as { querySelectorAll(s: string): ArrayLike<Handle> }).querySelectorAll(`[${DOT}]`))) unmark(handle);
    clear();
  });
}
