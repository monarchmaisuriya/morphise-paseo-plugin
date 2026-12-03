import { createContext, useContext, useSyncExternalStore } from "react";
import { type Prefs, polishPrefs } from "../../shared/polish/prefs";

// Morphise's chat preferences store (ported code, credits in NOTICE.md), fed from
// Morphise's profile instead of a settings document of its own. Transformers read
// `currentPrefs()` when they run; components subscribe with `usePrefs()`.

let prefs: Prefs = polishPrefs(undefined);
const listeners = new Set<() => void>();

export const currentPrefs = () => prefs;

export function setPrefs(next: Prefs) {
  prefs = next;
  listeners.forEach((listener) => listener());
}

export const subscribePrefs = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

// Lets a settings preview draw with prefs that are not saved yet.
export const PrefsOverride = createContext<Prefs | undefined>(undefined);

export function usePrefs() {
  const override = useContext(PrefsOverride);
  const live = useSyncExternalStore(subscribePrefs, currentPrefs);
  return override ?? live;
}
