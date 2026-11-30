export function uniqueRemoteItems<Item>(pages: readonly { items: readonly Item[] }[], key: (item: Item) => string): Item[] {
  const items = new Map<string, Item>();
  for (const page of pages) for (const item of page.items) items.set(key(item), item);
  return [...items.values()];
}

export function checkedRemotePage<Page extends { ok: true; items: readonly unknown[]; next: string | null }>(page: Page | { ok: false; error: string }, requested: string | null, used: readonly (string | null)[]): Page {
  if (!page.ok) throw new Error(page.error);
  if (page.next !== null && (page.next === requested || used.includes(page.next))) throw new Error("The service repeated a pagination cursor. Refresh results before loading more.");
  return page;
}
