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
