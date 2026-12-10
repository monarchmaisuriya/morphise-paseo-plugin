import { formatDue } from "./time-text";
import { followUpTask } from "./task-ops";
import type { TaskDocument } from "./tasks";

// The chat's open follow-up task as the footer card shows it: its title, when it is due or reminds, and how much of its
// checklist is done. Null when the chat has no open follow-up task.
export interface FooterTask {
  id: string;
  title: string;
  when: string | null;
  checklist: string | null;
}

export function footerTask(document: TaskDocument, agentId: string, now: Date): FooterTask | null {
  const task = followUpTask(document, agentId);
  if (!task) return null;
  const when = task.reminder ? formatDue(task.reminder, now) : task.due ? `due ${task.due}` : null;
  const done = task.checklist.filter((item) => item.done).length;
  return { id: task.id, title: task.title, when, checklist: task.checklist.length ? `${done}/${task.checklist.length}` : null };
}

// Only the plan stays at the end of a chat while its turn runs; the follow-up task waits until the turn has finished,
// so nothing else sits inside a live reply.
export function turnInProgress(status: string | null | undefined): boolean {
  return status === undefined || status === null || status === "running" || status === "initializing";
}

// Paseo draws each chat row 8 px in from the chat column and leaves 16 px between items (getGapBetweenStreamItems), but
// gives a chat footer neither: it is a bare canvas at the column's full width, and the last row above it has no gap
// below. Morphise's rows also pull the next item up by their own negative bottom margin (polish/rows/row.tsx), so the
// footer adds that back too, and sits as far below the last row as a review card sits below the row before it.
export const PASEO_ITEM_GAP = 16;
export function footerInset(lastRowMarginBottom: number | null | undefined): { marginTop: number; paddingHorizontal: number } {
  return { marginTop: PASEO_ITEM_GAP - Math.min(0, lastRowMarginBottom ?? 0), paddingHorizontal: 8 };
}
