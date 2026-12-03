import { createValueStore } from "./profile-store";

export function createBlockHistory<Item, State = never>(keyOf: (item: Item) => string, limit = 50) {
  const store = createValueStore<{ entries: Item[]; index: number }>({ entries: [], index: -1 });
  const states = new Map<string, State>();
  return {
    ...store,
    readState(item: Item) { return states.get(keyOf(item)); },
    saveState(item: Item, state: State) { const key = keyOf(item); if (store.get().entries.some((entry) => keyOf(entry) === key)) states.set(key, state); },
    open(item: Item) {
      const before = store.get(), key = keyOf(item);
      const found = before.entries.findIndex((entry) => keyOf(entry) === key);
      if (found >= 0) { const entries = [...before.entries]; entries[found] = item; store.set({ entries, index: found }); return; }
      const entries = [...before.entries, item].slice(-limit);
      const retained = new Set(entries.map(keyOf));
      for (const key of states.keys()) if (!retained.has(key)) states.delete(key);
      store.set({ entries, index: entries.length - 1 });
    },
    move(by: number) {
      const before = store.get(), index = Math.max(0, Math.min(before.entries.length - 1, before.index + by));
      if (before.entries.length) store.set({ ...before, index });
    },
    clear() { states.clear(); store.set({ entries: [], index: -1 }); },
  };
}
