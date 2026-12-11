// Paseo's Add project entry points, as client/add-project-takeover.ts recognises them. Kept free of React Native so tests can run them.
const TRIGGERS = '[data-testid="sidebar-add-project"], [data-testid="new-workspace-project-picker-add-project"]';

type Target = { closest?(selector: string): unknown } | null;

/** Whether a click target is (inside) one of Paseo's Add project buttons. */
export function isAddProjectTrigger(target: unknown): boolean {
  const element = target as Target;
  return typeof element?.closest === "function" && element.closest(TRIGGERS) !== null;
}

/** Paseo's Open project shortcut, with no other modifier. */
export function isAddProjectShortcut(event: { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }, mac: boolean): boolean {
  return event.key.toLowerCase() === "o" && !event.shiftKey && !event.altKey && (mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
}

