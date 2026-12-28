import { applyStyleSheet } from "../../web";
import { currentPrefs, subscribePrefs } from "../prefs";
import { watchDom, type DomElement, type WebDocument } from "./dom";

declare const document: WebDocument & { body: DomElement };
declare function requestAnimationFrame(callback: () => void): number;
declare function cancelAnimationFrame(frame: number): void;

const CHAT = '[data-testid="agent-chat-scroll"]';
const PROMPT = '[data-testid="user-message"]';
export const SENT_PROTECTION_CSS = '[data-testid="user-message-trailing-row"] [data-testid="rewind-menu-trigger"]{display:none!important}';
const STICKY_CSS = '[data-morphise-sticky-question]{position:fixed;z-index:10;pointer-events:none;padding:6px 10px;box-sizing:border-box;background:var(--colors-surface1);color:var(--colors-foreground);border-radius:8px;font:inherit;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';

export function installConversationControls() {
  let protection = () => {};
  let sticky = () => {};
  let protectedRows = false, pinned = false;
  function sync() {
    const prefs = currentPrefs();
    if (protectedRows !== !!prefs.protectSentMessages) {
      protection();
      protectedRows = !!prefs.protectSentMessages;
      protection = protectedRows ? applyStyleSheet(SENT_PROTECTION_CSS) : () => {};
    }
    if (pinned !== !!prefs.stickyQuestions) {
      sticky();
      pinned = !!prefs.stickyQuestions;
      sticky = pinned ? pinPrompts() : () => {};
    }
  }
  sync();
  const stop = subscribePrefs(sync);
  return () => { stop(); protection(); sticky(); };
}

function pinPrompts() {
  const clear = applyStyleSheet(STICKY_CSS);
  const bars = new Map<DomElement, DomElement>();
  let frame = 0;
  function update() {
    frame = 0;
    const keep = new Set<DomElement>();
    for (const chat of Array.from(document.querySelectorAll(CHAT))) {
      const bounds = chat.getBoundingClientRect();
      if (bounds.width < 150 || bounds.height < 100 || bounds.bottom <= 0) continue;
      // Only use a mounted prompt from this viewport; a virtualized or replaced row is never guessed.
      const prompt = Array.from(chat.querySelectorAll(PROMPT)).filter((row) => row.getBoundingClientRect().bottom <= bounds.top).at(-1);
      const text = prompt?.querySelector('[data-paseo-markdown-tag]')?.textContent ?? prompt?.textContent;
      if (!text?.trim() || chat.scrollHeight - chat.clientHeight - chat.scrollTop < 4) continue;
      keep.add(chat);
      let bar = bars.get(chat);
      if (!bar) {
        bar = document.createElement("div");
        bar.setAttribute("data-morphise-sticky-question", "");
        bar.setAttribute("aria-hidden", "true");
        document.body.appendChild(bar);
        bars.set(chat, bar);
      }
      const line = `You asked: ${text.replace(/\s+/g, " ").trim().slice(0, 240)}`;
      if (bar.textContent !== line) bar.textContent = line;
      bar.style.setProperty("top", `${Math.max(0, bounds.top) + 4}px`);
      bar.style.setProperty("left", `${bounds.left + 8}px`);
      bar.style.setProperty("width", `${bounds.width - 16}px`);
    }
    for (const [chat, bar] of bars) if (!keep.has(chat)) { bar.remove(); bars.delete(chat); }
  }
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  const viewport = document as unknown as { addEventListener(type: "scroll", fn: () => void, capture: boolean): void; removeEventListener(type: "scroll", fn: () => void, capture: boolean): void };
  const resize = globalThis as unknown as { addEventListener(type: "resize", callback: () => void): void; removeEventListener(type: "resize", callback: () => void): void };
  viewport.addEventListener("scroll", schedule, true);
  resize.addEventListener("resize", schedule);
  schedule();
  return watchDom({ settled: schedule }, () => {
    viewport.removeEventListener("scroll", schedule, true);
    resize.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    for (const bar of bars.values()) bar.remove();
    clear();
  });
}
