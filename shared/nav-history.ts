// Back and Forward across the chats and workspaces opened in the sidebar. Paseo's plugin API gives no navigation history, so
// Morphise keeps its own: each place the sidebar sees become active is recorded, and Back or Forward opens the place before or
// after it. A step taken with Back or Forward moves the position instead of recording a new place.

export type NavPlace<Ref> = { key: string; kind: "agent" | "workspace"; ref: Ref };
export type NavHistory<Ref> = { places: readonly NavPlace<Ref>[]; index: number; pending: string | null };

const LIMIT = 50;

export const emptyNavHistory = <Ref>(): NavHistory<Ref> => ({ places: [], index: -1, pending: null });

/** Records the place now active: nothing when it is already the current one, the position only when Back or Forward led there. */
export function visitPlace<Ref>(history: NavHistory<Ref>, place: NavPlace<Ref>): NavHistory<Ref> {
  if (history.places[history.index]?.key === place.key) return history.pending ? { ...history, pending: null } : history;
  if (history.pending === place.key) {
    const at = history.places.findIndex((item) => item.key === place.key);
    if (at >= 0) return { ...history, index: at, pending: null };
  }
  const places = [...history.places.slice(0, history.index + 1), place].slice(-LIMIT);
  return { places, index: places.length - 1, pending: null };
}

/** The place one step back (-1) or forward (+1), and the history waiting for it to become active; null at either end. */
export function stepPlace<Ref>(history: NavHistory<Ref>, by: -1 | 1): { place: NavPlace<Ref>; history: NavHistory<Ref> } | null {
  const place = history.places[history.index + by];
  if (!place) return null;
  return { place, history: { ...history, index: history.index + by, pending: place.key } };
}
