// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { useSyncExternalStore } from "react";
import type { WatchState } from "../../shared/auto-fix/types";

// Installation-scoped, not module-global: connected hosts must never share an agent state cache.
export function createAutoFixState() {
  const states = new Map<string, WatchState>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const store = {
    get: (id: string) => states.get(id) ?? null,
    put(state: WatchState | null) { if (state) { states.set(state.agentId, state); emit(); } },
    replace(next: WatchState[]) { states.clear(); next.forEach((state) => states.set(state.agentId, state)); emit(); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    clear() { states.clear(); emit(); listeners.clear(); },
    use(id: string) { return useSyncExternalStore(store.subscribe, () => store.get(id)); },
  };
  return store;
}
export type AutoFixState = ReturnType<typeof createAutoFixState>;
