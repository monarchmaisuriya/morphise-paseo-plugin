// Adapts filename insertion from hooweiwei/tweaks (MIT; see NOTICE.md).
import { currentPrefs } from "../prefs";

type Field = { value: string; selectionStart: number | null; selectionEnd: number | null; readOnly: boolean; disabled: boolean; matches(selector: string): boolean };
type Paste = { isTrusted: boolean; target: Field | null; clipboardData?: { files: ArrayLike<{ type: string; name: string }> } };
type Root = { addEventListener(type: "paste", handler: (event: Paste) => void, capture: boolean): void; removeEventListener(type: "paste", handler: (event: Paste) => void, capture: boolean): void };
type Marker = { closest(selector: string): Root | null };

const bound = new WeakSet<Root>();

export function bindImageNames(marker: unknown, insert: (text: string) => void) {
  const root = (marker as Marker | null)?.closest?.('[data-testid="message-input-root"]');
  if (!root || bound.has(root)) return;
  bound.add(root);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function onPaste(event: Paste) {
    const field = event.target;
    if (!currentPrefs().tweaks?.pasteImageNames || !event.isTrusted || !event.clipboardData || !field?.matches?.("textarea") || field.disabled || field.readOnly) return;
    const names = Array.from(event.clipboardData.files).filter((file) => /^image\/(?:png|jpeg|gif|webp)$/i.test(file.type))
      .map((file) => file.name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f\[\]]/g, " ").trim().slice(0, 160))
      .filter(Boolean).slice(0, 20);
    if (!names.length) return;
    const { value, selectionStart, selectionEnd } = field;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!currentPrefs().tweaks?.pasteImageNames || !field.matches(":focus") || field.disabled || field.readOnly || field.value !== value || field.selectionStart !== selectionStart || field.selectionEnd !== selectionEnd) return;
      const left = selectionStart && /\S/.test(value[selectionStart - 1] ?? "") ? " " : "";
      insert(`${left}${names.map((name) => `[${name}]`).join(" ")} `);
    }, 0);
  }
  root.addEventListener("paste", onPaste, true);
  return () => { clearTimeout(timer); root.removeEventListener("paste", onPaste, true); bound.delete(root); };
}
