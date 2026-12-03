import { Platform } from "react-native";

interface Element {
  parentElement: Element | null;
  isConnected: boolean;
  textContent: string | null;
  style: { cssText: string };
  hidden: boolean;
  value: string;
  closest(selector: string): Element | null;
  matches(selector: string): boolean;
  contains(node: unknown): boolean;
  querySelectorAll(selector: string): ArrayLike<Element>;
  getClientRects(): ArrayLike<unknown>;
  getBoundingClientRect(): { top: number; right: number };
  setAttribute(key: string, value: string): void;
  append(...elements: Element[]): void;
  addEventListener(type: string, listener: (event: Key) => void): void;
  remove(): void;
  focus(): void;
  select(): void;
  scrollIntoView(options: { block: string }): void;
}
interface Key { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; target: unknown; preventDefault(): void; stopPropagation(): void; stopImmediatePropagation(): void }
interface TextNode { data: string; parentElement: Element | null }
interface Range { startContainer: TextNode; startOffset: number; setStart(node: TextNode, offset: number): void; setEnd(node: TextNode, offset: number): void }
declare const document: { activeElement: Element | null; body: Element; head: Element; createElement(tag: string): Element; querySelectorAll(selector: string): ArrayLike<Element>; createTreeWalker(root: Element, what: number): { nextNode(): TextNode | null }; createRange(): Range };
declare const window: { innerWidth: number; addEventListener(type: string, listener: (event: Key) => void, capture?: boolean): void; removeEventListener(type: string, listener: (event: Key) => void, capture?: boolean): void };
declare const CSS: { highlights?: Map<string, unknown> };
declare const Highlight: new (...ranges: Range[]) => unknown;

const CHAT = '[data-testid="agent-chat-scroll"]';
const visible = (el: Element) => el.getClientRects().length > 0;
function chatOf(target: unknown): Element | null {
  let el = target as Element | null;
  if (!el || typeof el.closest !== "function") return null;
  for (; el; el = el.parentElement) {
    if (el.matches(CHAT)) return visible(el) ? el : null;
    const chats = Array.from(el.querySelectorAll(CHAT)).filter(visible);
    if (chats.length === 1) return chats[0]!;
    if (chats.length > 1) return null;
  }
  return null;
}

/** Searches loaded rendered text only, without reading history or changing row content. */
export function installTimelineFind() {
  if (Platform.OS !== "web" || typeof document === "undefined" || typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return () => {};
  const highlights = CSS.highlights;
  const style = document.createElement("style");
  style.textContent = '::highlight(morphise-find){background:Highlight;color:HighlightText}::highlight(morphise-find-current){background:Mark;color:MarkText}[data-morphise-find]{position:fixed;z-index:2147483000;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px;border:1px solid var(--colors-border,#888);border-radius:8px;background:var(--colors-surface1,Canvas);color:var(--colors-foreground,CanvasText);font:13px system-ui;max-width:calc(100vw - 16px)}[data-morphise-find][hidden]{display:none}[data-morphise-find] input{min-width:80px;max-width:180px;color:inherit;background:transparent;border:1px solid var(--colors-border,#888)}[data-morphise-find] button{min-height:28px;color:inherit;background:transparent;border:1px solid var(--colors-border,#888);border-radius:4px}';
  document.head.append(style);
  const bar = document.createElement("div"), input = document.createElement("input"), count = document.createElement("span");
  bar.setAttribute("data-morphise-find", ""); bar.setAttribute("role", "search"); bar.setAttribute("aria-label", "Find loaded conversation text"); bar.hidden = true;
  input.setAttribute("aria-label", "Find loaded text"); input.setAttribute("placeholder", "Find loaded text"); count.setAttribute("aria-live", "polite");
  let chat: Element | null = null, lastTarget: unknown = null, previousFocus: Element | null = null, ranges: Range[] = [], index = -1;
  const matches = () => {
    if (!chat?.isConnected || !input.value.trim()) return [];
    const escaped = input.value.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const pattern = new RegExp(escaped, "giu"), groups = new Map<Element, TextNode[]>();
    const walker = document.createTreeWalker(chat, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !node.data.trim() || !visible(parent) || parent.closest('button,input,textarea,script,style,svg,[aria-hidden="true"]')) continue;
      const block = parent.closest("p,li,td,th,pre,h1,h2,h3,h4,h5,h6,div") ?? chat;
      groups.set(block, [...(groups.get(block) ?? []), node]);
    }
    const found: Range[] = [];
    for (const nodes of groups.values()) {
      let text = "";
      const points = nodes.map((node) => { const start = text.length; text += node.data; return { node, start, end: text.length }; });
      for (const match of text.matchAll(pattern)) {
        const endOffset = match.index + match[0].length;
        const start = points.find((p) => p.start <= match.index && p.end > match.index), end = points.find((p) => p.start < endOffset && p.end >= endOffset);
        if (!start || !end) continue;
        const range = document.createRange(); range.setStart(start.node, match.index - start.start); range.setEnd(end.node, endOffset - end.start); found.push(range);
      }
    }
    return found;
  };
  const show = () => {
    highlights.set("morphise-find", new Highlight(...ranges));
    if (ranges[index]) { highlights.set("morphise-find-current", new Highlight(ranges[index]!)); ranges[index]!.startContainer.parentElement?.scrollIntoView({ block: "nearest" }); }
    else highlights.delete("morphise-find-current");
    count.textContent = `${ranges.length ? `${index + 1} / ${ranges.length}` : "No matches"} · Loaded text only`;
  };
  const search = () => { ranges = matches(); index = ranges.length ? 0 : -1; show(); };
  const step = (by: number) => { ranges = matches(); index = ranges.length ? (index + by + ranges.length) % ranges.length : -1; show(); };
  const close = () => { bar.hidden = true; highlights.delete("morphise-find"); highlights.delete("morphise-find-current"); ranges = []; index = -1; chat = null; if (previousFocus?.isConnected) previousFocus.focus(); };
  const button = (label: string, run: () => void) => { const el = document.createElement("button"); el.setAttribute("aria-label", label); el.textContent = label; el.addEventListener("click", run); return el; };
  bar.append(input, count, button("Previous", () => step(-1)), button("Next", () => step(1)), button("Close find", close)); document.body.append(bar);
  input.addEventListener("input", search);
  input.addEventListener("keydown", (event) => { if (event.key === "Enter") step(event.shiftKey ? -1 : 1); else if (event.key === "Escape") close(); else return; event.preventDefault(); event.stopPropagation(); });
  const pointer = (event: Key) => { if (!bar.contains(event.target)) lastTarget = event.target; };
  const key = (event: Key) => {
    // Keep native Cmd/Ctrl+F untouched. This explicit shortcut adds plugin-row search.
    if (event.key.toLowerCase() !== "f" || !(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return;
    const visibleChats = Array.from(document.querySelectorAll(CHAT)).filter(visible);
    const target = bar.contains(document.activeElement) ? chat : chatOf(document.activeElement) ?? chatOf(lastTarget) ?? (visibleChats.length === 1 ? visibleChats[0]! : null);
    if (!target) return;
    event.preventDefault(); event.stopImmediatePropagation(); chat = target; previousFocus = document.activeElement;
    const rect = target.getBoundingClientRect(); bar.style.cssText = `top:${Math.max(8, rect.top + 8)}px;right:${Math.max(8, window.innerWidth - rect.right + 8)}px`;
    bar.hidden = false; input.focus(); input.select(); search();
  };
  window.addEventListener("keydown", key, true); window.addEventListener("pointerdown", pointer, true);
  return () => { close(); window.removeEventListener("keydown", key, true); window.removeEventListener("pointerdown", pointer, true); bar.remove(); style.remove(); };
}
