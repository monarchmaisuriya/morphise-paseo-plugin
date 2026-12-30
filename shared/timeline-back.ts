// Reads a chat's newest history further back than one page. Paseo answers at most 200 rows or 512 KiB at a time, also
// when whole turns are asked for, so a long turn arrives in parts.

interface Cursor { epoch: string; seq: number }
interface ReadOptions { direction: "tail" | "before"; cursor?: Cursor; limit: number; wholeTurns: boolean }
interface Page<Entry> { entries: readonly Entry[]; hasOlder?: boolean; startCursor?: Cursor | null; gap?: unknown; staleCursor?: boolean }
type Reader<P> = { refetch(options: ReadOptions): Promise<P> };
type EntryOf<P> = P extends { entries: readonly (infer Entry)[] } ? Entry : never;

export const PAGE_ROWS = 200;
const MOST_PAGES = 50;

/** The newest rows, oldest first, read page by page until `enough` says so or the chat starts. The other fields are the
 *  newest page's, except `hasOlder` and `startCursor`, which tell where the reading stopped. */
export async function readBack<P extends Page<unknown>>(timeline: Reader<P>, enough: (entries: readonly EntryOf<P>[]) => boolean, mostPages = MOST_PAGES): Promise<Omit<P, "entries"> & { entries: EntryOf<P>[] }> {
  const newest = await timeline.refetch({ direction: "tail", limit: PAGE_ROWS, wholeTurns: true });
  let page = newest;
  let entries = [...newest.entries] as EntryOf<P>[];
  for (let count = 1; count < mostPages && page.hasOlder && page.startCursor && !enough(entries); count++) {
    const cursor = page.startCursor;
    page = await timeline.refetch({ direction: "before", cursor, limit: PAGE_ROWS, wholeTurns: true });
    if (page.gap || page.staleCursor || (page.startCursor && page.startCursor.seq >= cursor.seq)) throw new Error("The chat's history changed while it was read");
    entries = [...(page.entries as EntryOf<P>[]), ...entries];
  }
  return { ...newest, entries, hasOlder: page.hasOlder, startCursor: page.startCursor };
}

type Row = { turnId?: string | null; item?: unknown };
// Imported history carries no turn ids. Plugins' own rows carry none either, also in the middle of a turn, so only these count.
const CHAT_ROWS = new Set(["user_message", "assistant_message", "tool_call"]);
const ofEarlierTurn = (row: Row) => !!row.turnId || CHAT_ROWS.has((row.item as { type?: string } | null)?.type ?? "");

/** Whether `rows` hold the turn from its start: a row from before it has been read too. */
const reachesBefore = (rows: readonly Row[], turnId: string) => rows.slice(0, Math.max(0, rows.findIndex((row) => row.turnId === turnId))).some(ofEarlierTurn);

/** Whether the newest turn among `rows` is there from its start, with a prompt to show it under. */
export function newestTurnWhole(rows: readonly Row[], isPrompt: (row: never) => boolean): boolean {
  if (!rows.some((row) => isPrompt(row as never))) return false;
  const turnId = rows.findLast((row) => row.turnId)?.turnId;
  return !turnId || reachesBefore(rows, turnId);
}

// How many rows may pass without one of the turn: newer turns can already follow it when it is read.
const ROWS_TO_FIND = 3 * PAGE_ROWS;

/** Whether reading further back can add nothing to one turn: it is there from its start, or not among the newest rows. */
export const turnRead = (rows: readonly Row[], turnId: string) => (rows.some((row) => row.turnId === turnId) ? reachesBefore(rows, turnId) : rows.length >= ROWS_TO_FIND);

/** Every row of one turn, or none when it is not among the newest rows. */
export async function readTurn<P extends Page<{ turnId?: string | null }>>(timeline: Reader<P>, turnId: string): Promise<EntryOf<P>[]> {
  const { entries } = await readBack(timeline, (rows) => turnRead(rows as readonly Row[], turnId));
  return entries.filter((entry) => (entry as Row).turnId === turnId);
}
