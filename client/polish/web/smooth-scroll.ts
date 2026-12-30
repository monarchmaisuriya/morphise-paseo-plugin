// Adapted from joonheeu/smooth-scroll (Apache-2.0, see NOTICE.md).
// Morphise scopes the hold to one pane and restores the original scroll method on unload.
import { composerField, fieldText } from "./composer-field";
import { CHAT_SCROLL, nearestUnique } from "./chat-agent";

function follow(chat: HTMLElement) {
  const original = chat.scrollTo;
  const own = Object.getOwnPropertyDescriptor(chat, "scrollTo");
  const end = () => chat.scrollHeight - chat.clientHeight;
  const distance = () => end() - chat.scrollTop;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, previous = -1, pendingUntil = 0, held = false;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = -1;
  }
  function release() {
    held = false;
    pendingUntil = 0;
  }
  function step() {
    const remaining = distance();
    if (chat.scrollTop < previous - 2) return stop();
    if (remaining <= 1 || remaining > chat.clientHeight || reduced.matches) {
      chat.scrollTop = end();
      return stop();
    }
    chat.scrollTop += Math.max(1, remaining * 0.2);
    previous = chat.scrollTop;
    frame = requestAnimationFrame(step);
  }
  const scrollTo: HTMLElement["scrollTo"] = (...args: [ScrollToOptions?] | [number, number]) => {
    const request = args[0];
    if (typeof request === "object" && request && typeof request.top === "number" && request.top >= end() - 1) {
      if (held || Date.now() <= pendingUntil) {
        held = true;
        return stop();
      }
      if ((!request.behavior || request.behavior === "auto") && !reduced.matches &&
          distance() > 2 && distance() <= chat.clientHeight && chat.getClientRects().length) {
        if (!frame) frame = requestAnimationFrame(step);
        return;
      }
    }
    stop();
    Reflect.apply(original, chat, args);
  };
  chat.scrollTo = scrollTo;
  const interrupt = ["pointerdown", "wheel", "touchstart", "keydown"];
  const onScroll = () => { if (distance() <= 32) release(); };
  for (const event of interrupt) chat.addEventListener(event, stop, { passive: true });
  chat.addEventListener("scroll", onScroll);
  return {
    enter(hasText: boolean) {
      if (distance() <= 32) return release();
      if (held) {
        release();
        chat.scrollTo({ top: end() });
      } else if (hasText) {
        // Only the host's bottom request right after sending confirms the hold.
        pendingUntil = Date.now() + 3000;
      }
    },
    release,
    dispose() {
      stop();
      for (const event of interrupt) chat.removeEventListener(event, stop);
      chat.removeEventListener("scroll", onScroll);
      if (chat.scrollTo !== scrollTo) return;
      if (own) Object.defineProperty(chat, "scrollTo", own);
      else Reflect.deleteProperty(chat, "scrollTo");
    },
  };
}

export function startSmoothScroll() {
  const chats = new Map<HTMLElement, ReturnType<typeof follow>>();
  function scan() {
    for (const [chat, entry] of chats) {
      if (chat.isConnected && chat.matches(CHAT_SCROLL)) continue;
      entry.dispose();
      chats.delete(chat);
    }
    for (const chat of document.querySelectorAll<HTMLElement>(CHAT_SCROLL)) {
      if (!chats.has(chat)) chats.set(chat, follow(chat));
    }
  }
  function onEnter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.repeat || event.isComposing || event.keyCode === 229 ||
        event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    const field = composerField(event.target);
    if (!field) return;
    const chat = nearestUnique(event.target as Element, CHAT_SCROLL);
    if (chat instanceof HTMLElement) chats.get(chat)?.enter(!!fieldText(field).trim());
  }
  function onJump(event: Event) {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('[data-testid="scroll-to-bottom-button"]');
    if (!button) return;
    const chat = button.closest(CHAT_SCROLL) ?? nearestUnique(button, CHAT_SCROLL);
    if (chat instanceof HTMLElement) chats.get(chat)?.release();
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof HTMLElement &&
          (chats.has(record.target) || record.target.matches(CHAT_SCROLL))) return scan();
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (node instanceof Element && (node.matches(CHAT_SCROLL) || node.querySelector(CHAT_SCROLL))) return scan();
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["data-testid"] });
  document.addEventListener("keydown", onEnter, true);
  document.addEventListener("click", onJump, true);
  document.addEventListener("pointerdown", onJump, true);
  scan();
  return () => {
    observer.disconnect();
    document.removeEventListener("keydown", onEnter, true);
    document.removeEventListener("click", onJump, true);
    document.removeEventListener("pointerdown", onJump, true);
    for (const entry of chats.values()) entry.dispose();
    chats.clear();
  };
}
