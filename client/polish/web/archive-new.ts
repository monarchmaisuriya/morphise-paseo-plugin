import type { PluginComposer } from "@getpaseo/plugin/client";
import { COMPOSER_ROOT, composerField, fieldText, isLocked } from "./composer-field";
import type { DomElement, WebDocument } from "./dom";

declare const document: WebDocument & { activeElement: DomElement | null };
declare function requestAnimationFrame(callback: () => void): number;

const ATTACHMENTS = '[data-testid="composer-attachment-tray"], [data-testid^="composer-"][data-testid$="-attachment-pill"], [data-testid="composer-pending-file-attachment"]';
const SEND = '[role="button"][aria-label="Send message"],button[aria-label="Send message"]';

/** Stage only the host's /clear, in the already selected and empty composer. Never send through the agent API. */
export async function archiveAndNew(composer: PluginComposer, stillSelected: () => boolean) {
  const refuse = () => new Error("Archive & new needs the selected idle chat and an empty composer without attachments.");
  if (!stillSelected() || composer.prompt || composer.attachments.length) throw refuse();
  await composer.focus();
  const input = composerField(document.activeElement);
  const root = input?.closest(COMPOSER_ROOT);
  if (!stillSelected() || !input || !root || fieldText(input).trim() || isLocked(input) || root.querySelector(ATTACHMENTS)) throw refuse();
  composer.setPrompt("/clear");
  let clicked = false;
  try {
    for (let frame = 0; frame < 30; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(resolve));
      if (!stillSelected() || !input.isConnected || document.activeElement !== input || root.querySelector(ATTACHMENTS)) throw refuse();
      const text = fieldText(input).trim();
      if (text && text !== "/clear") throw refuse();
      const buttons = Array.from(root.querySelectorAll(SEND)).filter((button) => button.getBoundingClientRect().width > 0 && !button.matches('[disabled],[aria-disabled="true"]'));
      if (text === "/clear" && buttons.length === 1) {
        clicked = true;
        buttons[0]!.click();
        return;
      }
    }
    throw new Error("Paseo did not expose a send control for /clear. Use the native command in the chat.");
  } finally {
    if (!clicked && input.isConnected && fieldText(input).trim() === "/clear") composer.setPrompt("");
  }
}
