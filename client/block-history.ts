import { createValueStore } from "./profile-store";

export function createBlockHistory<Item>(keyOf: (item: Item) => string, limit = 50) {
  const store = createValueStore<{ entries: Item[]; index: number }>({ entries: [], index: -1 });
  return {
    ...store,
    open(item: Item) {
      const before = store.get(), key = keyOf(item);
      const found = before.entries.findIndex((entry) => keyOf(entry) === key);
      if (found >= 0) { const entries = [...before.entries]; entries[found] = item; store.set({ entries, index: found }); return; }
      const entries = [...before.entries, item].slice(-limit);
      store.set({ entries, index: entries.length - 1 });
    },
    move(by: number) {
      const before = store.get(), index = Math.max(0, Math.min(before.entries.length - 1, before.index + by));
      if (before.entries.length) store.set({ ...before, index });
    },
    clear() { store.set({ entries: [], index: -1 }); },
  };
}
