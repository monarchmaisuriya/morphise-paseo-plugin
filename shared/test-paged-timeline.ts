// Test only. A chat's timeline as Paseo 0.23 serves it: at most 200 rows a page, whatever is asked for.
export function pagedTimeline<Entry>(entries: Entry[]) {
  const reads: string[] = [];
  return {
    reads,
    async refetch(options: { direction?: string; cursor?: { epoch: string; seq: number }; limit?: number; wholeTurns?: boolean } = {}) {
      reads.push(options.direction ?? "tail");
      const end = options.direction === "before" ? options.cursor!.seq : entries.length;
      const turnOf = (index: number) => (entries[index] as { turnId?: string }).turnId;
      const oldest = Math.max(0, end - 200);
      let start = Math.max(oldest, end - (options.limit || 200));
      while (options.wholeTurns && start > oldest && turnOf(start - 1) === turnOf(start)) start--;
      return { epoch: "e", entries: entries.slice(start, end), hasOlder: start > 0, startCursor: { epoch: "e", seq: start }, endCursor: { epoch: "e", seq: end } };
    },
  };
}
