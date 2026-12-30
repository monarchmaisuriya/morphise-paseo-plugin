import type { DomElement } from "./dom";

// Paseo's message box on web and desktop. Since 0.23 the field is a rich-text editor, not a <textarea>: an editable
// element (packages/app/src/rich-text/engine/prompt-session.web.ts) whose files, commands and skills are pills, each one
// element with its text in data-token-source. Everything here that styles or reads the field goes through this file.

export const COMPOSER_ROOT = '[data-testid="message-input-root"]';
export const COMPOSER_FIELD = "[data-prompt-editor]";

interface FieldNode { nodeType: number; nodeName: string; data?: string; childNodes: ArrayLike<FieldNode>; getAttribute?(name: string): string | null }
interface Caret { node: unknown; offset: number }

/** The message box's field that `target` is or is in; null for any other element. */
export function composerField(target: unknown): DomElement | null {
  const field = (target as DomElement | null)?.closest?.(COMPOSER_FIELD) ?? null;
  return field?.closest(COMPOSER_ROOT) ? field : null;
}

/** The composer's bordered box around `field`: its nearest ancestor whose last child is the toolbar. */
export function composerBox(field: DomElement): DomElement | undefined {
  for (let child = field, box = field.parentElement; box && !box.matches(COMPOSER_ROOT); child = box, box = box.parentElement) {
    if (box.lastElementChild !== child && box.lastElementChild?.querySelector("button")) return box;
  }
}

export const isLocked = (field: DomElement) => field.getAttribute("contenteditable") !== "true" || field.getAttribute("aria-readonly") === "true";

/** The prompt as Paseo sends it: pills as their source, one line per paragraph. With `caret`, only what is before it. */
export function fieldText(field: unknown, caret?: Caret): string {
  let text = "", done = false;
  const read = (node: FieldNode) => {
    if (node.nodeType === 3) {
      const at = caret?.node === node;
      text += at ? (node.data ?? "").slice(0, caret!.offset) : node.data ?? "";
      done ||= at;
      return;
    }
    const pill = node.getAttribute?.("data-token-source");
    if (pill != null) { text += pill; return; }
    if (node.nodeName === "BR") { if (node.getAttribute?.("class") !== "ProseMirror-trailingBreak") text += "\n"; return; }
    for (let index = 0; index <= node.childNodes.length && !done; index++) {
      if (caret?.node === node && caret.offset === index) { done = true; return; }
      const child = node.childNodes[index];
      if (!child) return;
      if (index > 0 && child.nodeName === "P") text += "\n";
      read(child);
    }
  };
  read(field as FieldNode);
  return text;
}
