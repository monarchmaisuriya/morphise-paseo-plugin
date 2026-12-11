import { Platform } from "react-native";
import { isAddProjectTrigger } from "../shared/add-project-triggers";
import { watchDom, type DomElement, type WebDocument } from "./polish/web/dom";

declare const document: WebDocument & {
  addEventListener(type: "click", listener: (event: ClickEvent) => void, capture?: boolean): void;
  removeEventListener(type: "click", listener: (event: ClickEvent) => void, capture?: boolean): void;
};
type ClickEvent = { target: unknown; preventDefault(): void; stopPropagation(): void; stopImmediatePropagation(): void };

// The plugin API cannot add to Paseo's Add project dialog, so while the switch is on Morphise's opens in its place:
// - A click on Paseo's Add project button, its overflow menu item, or New workspace's Add project row is taken (React Native Web
//   runs onPress from the click event) before Paseo's handler sees it.
// - Paseo's shortcut (Cmd+O, Ctrl+O; CORE_BINDINGS for paseo/project.open) and anything else that opens Paseo's dialog: its
//   shortcut listener sits on window in the capture phase ahead of any plugin's, so instead Morphise watches for Paseo's dialog
//   (testID add-project-flow), presses its close button the moment it appears, and opens its own.
// With the switch off nothing is intercepted.
const PASEO_DIALOG = '[data-testid="add-project-flow"]';

function closePaseoDialog(dialog: DomElement): boolean {
  // The sheet's header close button is the last button of the header row (its AdaptiveModalSheet); the title is found by testID.
  const header = dialog.querySelector('[data-testid="add-project-flow-title"]')?.parentElement?.parentElement ?? null;
  const buttons = header ? Array.from(header.querySelectorAll('[role="button"], button')) : [];
  const close = buttons[buttons.length - 1];
  if (!close) return false;
  close.click();
  return true;
}

export function installAddProjectTakeover(open: () => void): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const onClick = (event: ClickEvent) => {
    if (!isAddProjectTrigger(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    open();
  };
  const replace = () => {
    const dialog = document.querySelector(PASEO_DIALOG);
    if (dialog && closePaseoDialog(dialog)) open();
  };
  document.addEventListener("click", onClick, true);
  const stop = watchDom({ added: replace, settled: replace }, () => {});
  return () => {
    document.removeEventListener("click", onClick, true);
    stop();
  };
}
