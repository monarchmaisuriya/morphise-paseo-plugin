// Adapts filename insertion from hooweiwei/tweaks (MIT; see NOTICE.md).
import { currentPrefs } from "../prefs";
import { COMPOSER_ROOT, composerField, fieldText, isLocked } from "./composer-field";

declare function getSelection(): { focusNode: unknown; focusOffset: number; isCollapsed: boolean } | null;
type Paste = { isTrusted: boolean; target: unknown; clipboardData?: { files: ArrayLike<{ type: string; name: string }> } };
type Root = { addEventListener(type: "paste", handler: (event: Paste) => void, capture: boolean): void; removeEventListener(type: "paste", handler: (event: Paste) => void, capture: boolean): void };
type Marker = { closest(selector: string): Root | null };

const bound = new WeakSet<Root>();

export function bindImageNames(marker: unknown, insert: (text: string) => void) {
  const root = (marker as Marker | null)?.closest?.(COMPOSER_ROOT);
  if (!root || bound.has(root)) return;
  bound.add(root);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function onPaste(event: Paste) {
    const field = composerField(event.target);
    if (!currentPrefs().tweaks?.pasteImageNames || !event.isTrusted || !event.clipboardData || !field || isLocked(field)) return;
    const names = Array.from(event.clipboardData.files).filter((file) => /^image\/(?:png|jpeg|gif|webp)$/i.test(file.type))
      .map((file) => file.name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f\[\]]/g, " ").trim().slice(0, 160))
      .filter(Boolean).slice(0, 20);
    if (!names.length) return;
    // The draft and where its caret is; null with text selected, which the paste may replace.
    const place = () => { const at = getSelection(); return at?.isCollapsed ? JSON.stringify([fieldText(field, { node: at.focusNode, offset: at.focusOffset }), fieldText(field)]) : null; };
    const before = place();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!currentPrefs().tweaks?.pasteImageNames || !field.matches(":focus") || isLocked(field) || !before || place() !== before) return;
      const left = /\S$/.test((JSON.parse(before) as string[])[0]!) ? " " : "";
      insert(`${left}${names.map((name) => `[${name}]`).join(" ")} `);
    }, 0);
  }
  root.addEventListener("paste", onPaste, true);
  return () => { clearTimeout(timer); root.removeEventListener("paste", onPaste, true); bound.delete(root); };
}
