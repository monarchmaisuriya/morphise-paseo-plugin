import { Platform } from "react-native";
import type { DomElement, WebDocument } from "./dom";

declare const document: WebDocument;
declare function requestAnimationFrame(callback: () => void): number;
declare function setTimeout(callback: () => void, ms: number): number;

const CHAT = '[data-testid="agent-chat-scroll"]';
const ROW = "[data-history-row-id][data-message-id]";

/** Needs you questions come from the latest reply. If it is virtualized, look at the tail of the target pane. */
export async function revealQuestionSource(messageId: string, readPaneId: () => string | null): Promise<boolean> {
  if (Platform.OS !== "web") return false;
  const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(resolve));
  let moved: DomElement | undefined;
  for (let frame = 0; frame < 45; frame++) {
    await nextFrame();
    const paneId = readPaneId();
    if (paneId === null) continue;
    const chats = Array.from(document.querySelectorAll(CHAT)).filter((chat) => chat.getBoundingClientRect().height > 0);
    const pane = Array.from(document.querySelectorAll('[data-testid^="workspace-pane-"]'))
      .find((element) => element.getAttribute("data-testid") === `workspace-pane-${paneId}` && element.getBoundingClientRect().height > 0);
    const candidates = pane ? chats.filter((chat) => chat.closest('[data-testid^="workspace-pane-"]') === pane) : chats;
    const matches = candidates.flatMap((chat) => Array.from(chat.querySelectorAll(ROW))
      .filter((row) => {
        const id = row.getAttribute("data-message-id");
        // Paseo renders subsequent chunks of the same assistant message under segment IDs.
        return (id === messageId || id?.startsWith(`${messageId}:segment:`)) && row.getBoundingClientRect().height > 0;
      })
      .map((row) => ({ chat, row })));
    // An unscoped ID may occur in multiple split panes. Never guess which one to move.
    if (matches.length && matches.every(({ chat }) => chat === matches[0]!.chat)) {
      const { chat, row } = matches.at(-1)!;
      const bounds = row.getBoundingClientRect();
      const viewport = chat.getBoundingClientRect();
      // A long reply can contain its question at the end of the same rendered row.
      chat.scrollTop += bounds.height > viewport.height - 32 ? bounds.bottom - viewport.bottom + 16 : bounds.top - viewport.top - 16;
      row.setAttribute("data-morphise-question-source", "");
      setTimeout(() => row.removeAttribute("data-morphise-question-source"), 1200);
      return true;
    }
    const tail = pane && candidates.length === 1 ? candidates[0] : undefined;
    if (tail && moved !== tail) {
      moved = tail;
      tail.scrollTop = tail.scrollHeight;
    }
  }
  return false;
}
