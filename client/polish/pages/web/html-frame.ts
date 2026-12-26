// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): client/html-frame.ts
import { createElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { htmlPage, themeCss, type HtmlColors } from "../../../../shared/polish/page";
import { chartPalette } from "../../../../shared/polish/palette";
import { readHostAppearance } from "../../web/host";
import { showAsPopover } from "../../web/popover";
export { presentPage, pageFootprint, useEscapeKey } from "../../web/presentation";
import { usePrefs } from "../../prefs";
import { askAllowed, FRAME_SANDBOX, fitFrame, frameMessage, heightAt, limitFrameHeight, recentPages } from "../frame";
import { previewChannel, previewScript } from "./preview-channel";
import { PreviewReview, reviewScript } from "./preview-review";
import { PreviewMemory, memoryScript } from "./preview-memory";
import { openLink } from "../../../open-link";

// Web only (html-item.tsx checks Platform.OS); just the DOM this module touches.
declare const navigator: { userAgent: string; userActivation?: { isActive: boolean } } | undefined;
declare const document: { activeElement: unknown };
type MessageListener = (event: { source: unknown; data: unknown }) => void;
interface KeyListenerEvent {
  key: string;
  preventDefault(): void;
}
declare const window: {
  addEventListener(type: "message", listener: MessageListener): void;
  removeEventListener(type: "message", listener: MessageListener): void;
  addEventListener(type: "keydown", listener: (event: KeyListenerEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyListenerEvent) => void): void;
};
interface HoverTarget {
  addEventListener(type: "mouseenter" | "mouseleave" | "focusin" | "focusout", listener: () => void): void;
  removeEventListener(type: "mouseenter" | "mouseleave" | "focusin" | "focusout", listener: () => void): void;
}
declare const KeyboardEvent: new (type: "keydown", init: object) => unknown;
interface Frame {
  clientWidth: number;
  contentWindow: { postMessage(message: unknown, target: string): void } | null;
  dispatchEvent(event: unknown): boolean;
}

// Each page's frame size in the chat. The chat's list unmounts rows it scrolls past; a row mounted again starts at this size rather than
// growing from the default under the reader. Only recent pages: the chat shows a few at a time, and a session can render many.
const lastSizes = recentPages<{ height: number; width: number }>(50);
const START_HEIGHT = 160;

// The width a page's measured heights are read at before its frame has one: the chat's column on desktop.
const COLUMN = 700;

/** The height a page's frame last had in the chat, or else its measured height, for a stand-in of the same size while the page gets ready. */
export const lastFrameHeight = (id: string, heights?: ReadonlyArray<readonly [number, number]>) => lastSizes.get(id)?.height ?? (heights ? heightAt(heights, COLUMN) : START_HEIGHT);
// Mod is Cmd on a Mac, Ctrl elsewhere, as in Paseo's shortcuts.
const isMac = () => typeof navigator !== "undefined" && /Macintosh/.test(navigator.userAgent);
// After a width change, a shorter page has to stay shorter this long before the frame follows (see fitFrame).
const SHRINK_AFTER_MS = 400;
// The last follow-up any page put in a message box (Morphise.ask), for askAllowed.
let lastAsk: { at: number; text: string } | null = null;
// How long the chat waits for a page's SVG before treating it as having none.
const EXPORT_WAIT_MS = 2000;

/** Asks a page's frame for its SVG; set on the `exporter` a caller passes to HtmlFrame. */
export type SvgExporter = { current: (() => Promise<string | null>) | null };

const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif';
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/** The CSS variables a page gets from the app's theme, fonts and text sizes (Settings > Appearance), read again on each render. */
export function useHtmlTheme(colors: HtmlColors, compact = false) {
  const a = readHostAppearance();
  return useMemo(
    () => themeCss(colors, { sans: a.uiFont ? `${a.uiFont}, ${SANS}` : SANS, mono: a.monoFont ? `${a.monoFont}, ${MONO}` : MONO, text: a.contentSize, code: a.codeSize }, chartPalette(colors.surface0), compact),
    [colors, compact, a.uiFont, a.monoFont, a.contentSize, a.codeSize],
  );
}

/**
 * An html_render page in a sandboxed frame: scripts run, but with no same-origin access the page can't reach the app's session or storage.
 * `id` names the page across remounts (its source, before images were inlined). The frame fits the page's reported height (or, with `fill`, its container) and follows the app's theme without reloading, so the page keeps its state.
 * `heights`, the daemon's measurements, size a frame the chat hasn't shown yet, so the page arrives at its size instead of growing into it.
 */
export function HtmlFrame({
  html,
  owner,
  id = html,
  title,
  colors,
  compact = false,
  heights,
  fill = false,
  onEscape,
  onAsk,
  exporter,
  tools,
}: {
  html: string;
  owner?: unknown;
  id?: string;
  title: string;
  colors: HtmlColors;
  // Paseo's compact layout, which sets the page's text size as it does a reply's.
  compact?: boolean;
  heights?: ReadonlyArray<readonly [number, number]>;
  fill?: boolean;
  onEscape?: () => void;
  // A follow-up the page asked for (Morphise.ask) after a click in it; it goes into the message box, never sent.
  onAsk?: (text: string) => void;
  exporter?: SvgExporter;
  tools?: { revision: string; scope?: string; append(text: string): Promise<void> };
}) {
  const ref = useRef<Frame | null>(null);
  const escape = useRef(onEscape);
  escape.current = onEscape;
  const ask = useRef(onAsk);
  ask.current = onAsk;
  const pendingSvg = useRef(new Map<string, { resolve(svg: string | null): void; timer: ReturnType<typeof setTimeout> }>());
  const filling = useRef(fill);
  filling.current = fill;
  const css = useHtmlTheme(colors, compact);
  const latest = useRef(css);
  latest.current = css;
  // The page starts in the theme of its first render; later themes are posted, since a new srcdoc would reload it.
  const interactive = !!tools;
  const session = useMemo(() => `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, [html, id, owner, interactive]);
  const currentSession = useRef(session);
  currentSession.current = session;
  const channel = useMemo(() => previewChannel(session, () => ref.current?.contentWindow), [session]);
  const srcDoc = useMemo(() => htmlPage(html, latest.current, false, session,
    interactive ? previewScript(session, [reviewScript, memoryScript]) : undefined), [html, session, interactive]);
  // Width -1 until the page reports one, so its first report always sets the frame: up at once, down after SHRINK_AFTER_MS (fitFrame).
  // A remounted row starts at its last height, but the page reloads in its first state (sections closed), so that report decides.
  const shown = useRef({ height: lastFrameHeight(id, heights), width: -1 });
  const [height, setHeight] = useState(shown.current.height);
  const [pageStatus, setPageStatus] = useState<{ session: string; state: "loading" | "ready" | "error" | "timeout" }>({ session, state: "loading" });
  const status = pageStatus.session === session ? pageStatus.state : "loading";
  useEffect(() => { const timer = setTimeout(() => setPageStatus((value) => value.session === session && value.state !== "loading" ? value : { session, state: "timeout" }), 15000); return () => clearTimeout(timer); }, [session]);
  // The page's own height is still tracked (fitFrame, lastSizes); only the frame on screen stops at the limit.
  const limit = usePrefs().pageHeight;
  const shrink = useRef<ReturnType<typeof setTimeout>>(undefined);
  const resize = (size: { height: number; width: number }) => {
    shown.current = size;
    if (!filling.current) lastSizes.set(id, size);
    setHeight(size.height);
  };
  const postTheme = () => ref.current?.contentWindow?.postMessage({ type: "cp-html-theme", version: 1, session: currentSession.current, css: latest.current }, "*");
  // The frame's width is known from the commit that inserts it, before it's painted: its measured height there.
  useLayoutEffect(() => {
    shown.current = { height: lastFrameHeight(id, heights), width: -1 };
    setHeight(shown.current.height);
    const width = ref.current?.clientWidth;
    if (!fill && heights && width && !lastSizes.get(id)) resize({ height: heightAt(heights, width), width: -1 });
  }, [id, session]);
  // Listen from the commit that inserts the frame: a fast page can report its height before a passive effect runs.
  useLayoutEffect(() => {
    const onMessage: MessageListener = ({ source, data }) => {
      const frame = ref.current;
      if (!frame) return;
      channel.receive(source, data);
      const activated = typeof navigator !== "undefined" && navigator.userActivation?.isActive === true;
      const message = frameMessage(data, { own: source === frame.contentWindow, focused: document.activeElement === frame, mac: isMac(), activated, session: currentSession.current });
      if (message?.kind === "status") return setPageStatus((value) => value.session === session && value.state === "error" ? value : { session, state: message.state });
      if (message?.kind === "ask") {
        const now = Date.now();
        if (!askAllowed(message.text, now, lastAsk)) return;
        lastAsk = { at: now, text: message.text };
        return ask.current?.(message.text);
      }
      if (message?.kind === "svg") {
        const pending = pendingSvg.current.get(message.id);
        if (pending) { clearTimeout(pending.timer); pending.resolve(message.svg); }
        return void pendingSvg.current.delete(message.id);
      }
      if (message?.kind === "link") return void openLink(message.url).catch((error: unknown) => console.warn("[morphise] Opening a page's link failed", error));
      // Esc only leaves full screen; an allowed shortcut replays on the frame element, so the app's listeners get it as if the chat had focus.
      if (message?.kind === "escape") return escape.current?.();
      if (message?.kind === "shortcut") return void frame.dispatchEvent(new KeyboardEvent("keydown", { ...message.key, bubbles: true, cancelable: true }));
      if (message?.kind !== "report") return;
      const report = message.report;
      clearTimeout(shrink.current);
      const next = fitFrame(shown.current, report);
      if (!next) return;
      if (next.later) shrink.current = setTimeout(() => resize(report), SHRINK_AFTER_MS);
      else resize({ height: next.height, width: report.width });
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(shrink.current);
    };
  }, [id, session]);
  useEffect(postTheme, [css]);
  useEffect(() => {
    if (!exporter) return;
    exporter.current = () =>
      new Promise((resolve) => {
        const request = Math.random().toString(36).slice(2);
        const timer = setTimeout(() => {
          if (pendingSvg.current.delete(request)) resolve(null);
        }, EXPORT_WAIT_MS);
        pendingSvg.current.set(request, { resolve, timer });
        ref.current?.contentWindow?.postMessage({ type: "cp-html-export-svg", version: 1, session: currentSession.current, id: request }, "*");
      });
    return () => {
      exporter.current = null;
      for (const pending of pendingSvg.current.values()) { clearTimeout(pending.timer); pending.resolve(null); }
      pendingSvg.current.clear();
    };
  }, [exporter, session]);
  const frame = createElement("iframe", {
    key: session,
    ref,
    srcDoc,
    title,
    // No modals, forms or same-origin access; links reach the chat as messages (see BOOT in shared/polish/page.ts).
    sandbox: FRAME_SANDBOX,
    onLoad: postTheme,
    style: { display: "block", width: "100%", height: fill ? "100%" : limitFrameHeight(height, limit), ...(fill ? { flex: "1 1 0%", minHeight: 0 } : {}), border: 0, background: "transparent", colorScheme: /color-scheme:light/.test(css) ? "light" : "dark" },
  });
  return createElement(View, { style: { ...(fill ? { flex: 1, minHeight: 0 } : {}), width: "100%" } },
    status !== "ready" ? createElement(Text, { accessibilityRole: status === "error" || status === "timeout" ? "alert" : undefined, style: { color: status === "error" ? colors.statusDanger : colors.foregroundMuted, fontSize: 12, paddingVertical: 4 } }, status === "error" ? "Page script reported an error. Original source remains available." : status === "timeout" ? "Page readiness was not confirmed within 15 seconds. Source and export controls remain available." : "Loading page document…") : null,
    tools && status === "ready" ? createElement(View, {
      key: `tools-${session}`, style: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, paddingVertical: 4 },
    },
    createElement(PreviewReview, { channel, colors, title, revision: tools.revision, append: tools.append }),
    tools.scope ? createElement(PreviewMemory, { key: tools.scope, channel, colors, scope: tools.scope }) : null) : null,
    frame);
}

/**
 * Whether the pointer is over the element behind `ref`, its frame and buttons included, or keyboard focus is inside it, so
 * buttons that show on hover also show to someone tabbing to them. mouseenter/leave don't fire when the pointer moves between
 * descendants, so moving from the page onto a button keeps it; react-native-web's nested Pressable hover flickered there.
 */
export function useHovered(ref: { current: unknown }) {
  const [pointer, setPointer] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const el = ref.current as HoverTarget | null;
    if (!el?.addEventListener) return;
    const enter = () => setPointer(true);
    const leave = () => setPointer(false);
    const focusIn = () => setFocused(true);
    const focusOut = () => setFocused(false);
    el.addEventListener("mouseenter", enter);
    el.addEventListener("mouseleave", leave);
    el.addEventListener("focusin", focusIn);
    el.addEventListener("focusout", focusOut);
    return () => {
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mouseleave", leave);
      el.removeEventListener("focusin", focusIn);
      el.removeEventListener("focusout", focusOut);
    };
  }, [ref]);
  return pointer || focused;
}

/** A ref that shows its element (a full-window overlay) as a native popover while it is mounted, so Escape stays the overlay's (see showAsPopover). */
export function usePopoverRef() {
  const hide = useRef<() => void>(undefined);
  return useCallback((el: unknown) => {
    hide.current?.();
    hide.current = el ? showAsPopover(el) : undefined;
  }, []);
}

/** Room for the macOS window buttons, which Paseo's desktop app draws over its own content, at the start of a full-window header. */
export const windowButtonsInset = () => (typeof navigator !== "undefined" && /Electron/.test(navigator.userAgent) && /Macintosh/.test(navigator.userAgent) ? 80 : 16);
