import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { showAsPopover } from "./popover";

interface KeyListenerEvent { key: string; preventDefault(): void }
declare const window: { addEventListener(type: "keydown", listener: (event: KeyListenerEvent) => void): void; removeEventListener(type: "keydown", listener: (event: KeyListenerEvent) => void): void };
declare const document: { activeElement: unknown; addEventListener(type: "focusin", listener: (event: { target: unknown }) => void, capture: boolean): void; removeEventListener(type: "focusin", listener: (event: { target: unknown }) => void, capture: boolean): void };
interface PagePresentation {
  style: { height: string };
  getBoundingClientRect(): { height: number };
  querySelectorAll(selector: string): ArrayLike<{ focus(): void }>;
  contains(target: unknown): boolean;
  addEventListener(type: string, listener: (event: { key: string; shiftKey: boolean; preventDefault(): void; target: unknown }) => void): void;
  removeEventListener(type: string, listener: unknown): void;
}

/** Retains the row footprint and owns keyboard entry/return while its existing frame is presented. */
export function presentPage(target: unknown, footprint: unknown): () => void {
  const page = target as PagePresentation | null, row = footprint as PagePresentation | null;
  if (!page || !row || Platform.OS !== "web") return () => {};
  const previous = document.activeElement as { focus?(): void; isConnected?: boolean } | null;
  const height = row.getBoundingClientRect().height;
  const before = row.style.height;
  row.style.height = `${height}px`;
  const hide = showAsPopover(target);
  const controls = () => Array.from(page.querySelectorAll('button,[role="button"],input,select,textarea,a[href],iframe'));
  controls()[0]?.focus();
  const key = (event: { key: string; shiftKey: boolean; preventDefault(): void; target: unknown }) => {
    if (event.key !== "Tab") return;
    const items = controls(), first = items[0], last = items.at(-1);
    if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
  };
  page.addEventListener("keydown", key);
  const contain = (event: { target: unknown }) => { if (!page.contains(event.target)) controls()[0]?.focus(); };
  document.addEventListener("focusin", contain, true);
  return () => { document.removeEventListener("focusin", contain, true); page.removeEventListener("keydown", key); hide(); row.style.height = before; if (previous?.isConnected) previous.focus?.(); };
}

export function pageFootprint(target: unknown): number | undefined {
  const row = target as { getBoundingClientRect?(): { height: number } } | null;
  return Platform.OS === "web" ? row?.getBoundingClientRect?.().height : undefined;
}

/** Esc pressed outside a full-screen page (its header, after a click on the backdrop); the page passes its own through HtmlFrame's onEscape. */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    // Phones have no window to listen on (React Native's window has no addEventListener); their back gesture closes the modal.
    if (!active || Platform.OS !== "web") return;
    const onKey = (event: KeyListenerEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

