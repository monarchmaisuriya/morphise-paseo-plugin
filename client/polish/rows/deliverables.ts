import type { AgentTimelineItem } from "../agent-types";
import type { HtmlData } from "../pages/html-rows";
import { htmlRowData } from "../pages/html-rows";
import { isHtmlTool } from "../../../shared/polish/html";
import { isTurnTrigger } from "../../../shared/chat-view";

export interface DeliverableEntry { item: AgentTimelineItem; turnId?: string; contiguous?: boolean }
export interface Deliverables { pages: HtmlData[]; images: { alt: string; url: string }[]; sources: string[] }

export function deliverableKey(item: AgentTimelineItem): string | undefined {
  if (item.type === "tool_call") return `tool:${item.callId}`;
  if (item.type === "assistant_message") return item.messageId ? `message:${item.messageId}` : `text:${item.text}`;
  return undefined;
}

export function outputImages(text: string): { alt: string; url: string }[] | undefined {
  const pattern = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
  if (text.replace(pattern, "").trim()) return undefined;
  const images = [...text.matchAll(pattern)].map((match) => ({ alt: match[1] || "Image", url: match[2]! }));
  return images.length ? images : undefined;
}

export function isPreviewCall(item: AgentTimelineItem | undefined): boolean {
  return item?.type === "tool_call" && isHtmlTool(item.name.replace(/html_preview/gi, "html_render")) && /html_preview/i.test(item.name);
}

export function finalDeliverables(entries: readonly DeliverableEntry[], answer: AgentTimelineItem, state: { activeTurn?: string | null; running?: boolean } = {}): Deliverables | undefined {
  if (answer.type !== "assistant_message") return undefined;
  const key = deliverableKey(answer);
  const matches = entries.flatMap((entry, index) => deliverableKey(entry.item) === key ? [index] : []);
  if (matches.length !== 1) return undefined;
  const at = matches[0]!;
  if (entries[at]!.item.type !== "assistant_message" || (entries[at]!.item as typeof answer).text !== answer.text) return undefined;
  if (state.activeTurn && entries[at]!.turnId === state.activeTurn) return undefined;
  let start = at;
  while (start >= 0 && entries[start]!.item.type !== "user_message") {
    if (entries[start]!.contiguous === false) return undefined;
    if (isTurnTrigger(entries[start]!.item)) return undefined;
    if (start < at && entries[start]!.turnId && entries[at]!.turnId && entries[start]!.turnId !== entries[at]!.turnId) return undefined;
    start--;
  }
  if (start < 0) return undefined;
  let end = at + 1;
  while (end < entries.length && entries[end]!.contiguous !== false && entries[end]!.item.type !== "user_message" && !isTurnTrigger(entries[end]!.item) && !(entries[end]!.turnId && entries[at]!.turnId && entries[end]!.turnId !== entries[at]!.turnId)) end++;
  const closed = end < entries.length && entries[end]!.contiguous !== false;
  if (state.running && state.activeTurn !== null && (!state.activeTurn || !entries[at]!.turnId) && !closed) return undefined;
  const turn = entries.slice(start + 1, end);
  const last = turn.findLast((entry, index) => entry.item.type === "assistant_message" && entry.item.text.trim() && !(outputImages(entry.item.text) && isPreviewCall(turn[index - 1]?.item)));
  if (!last || deliverableKey(last.item) !== key) return undefined;
  const result: Deliverables = { pages: [], images: [], sources: [] };
  const uniqueSource = (item: AgentTimelineItem) => entries.filter((entry) => deliverableKey(entry.item) === deliverableKey(item)).length === 1;
  const replaced = new Set<string>();
  for (const { item } of turn) {
    if (item.type !== "tool_call") continue;
    const page = htmlRowData(item);
    if (!page) continue;
    if (page.replaces) replaced.add(page.replaces);
    result.pages.push({ ...page, sourceCallId: item.callId });
    if (uniqueSource(item)) result.sources.push(deliverableKey(item)!);
  }
  result.pages = result.pages.filter((page) => !page.id || !replaced.has(page.id));
  for (let index = 0; index < turn.length; index++) {
    const item = turn[index]!.item;
    if (item.type !== "assistant_message" || isPreviewCall(turn[index - 1]?.item)) continue;
    const images = outputImages(item.text);
    if (!images) continue;
    if (deliverableKey(item) === key || uniqueSource(item)) {
      result.images.push(...images);
      if (deliverableKey(item) !== key) result.sources.push(deliverableKey(item)!);
    }
  }
  if (!outputImages(answer.text)) {
    const embedded = new Set([...answer.text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1]));
    result.images = result.images.filter((image) => !embedded.has(image.url));
  }
  result.images = result.images.filter((image, index, images) => images.findIndex((other) => other.url === image.url) === index);
  return result.pages.length || result.images.length || result.sources.length ? result : undefined;
}
