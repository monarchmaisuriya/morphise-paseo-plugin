// An agent's steps (its to-do list), as the steps card shows them. Agents publish the whole list as
// one `todo` timeline item each time it changes; the latest one is the current plan.
import { readPublishedSteps } from "./step-publication";

export type StepStatus = "pending" | "in_progress" | "completed" | "cancelled";

export interface Step {
  text: string;
  status: StepStatus;
}

export const stepIsTerminal = (step: Step) => step.status === "completed" || step.status === "cancelled";

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

// The steps of a `todo` timeline item; null for any other item. A step in progress shows the
// agent's "doing" wording when it gave one.
export function readSteps(item: unknown): Step[] | null {
  const published = readPublishedSteps(item);
  if (published) return published.steps;
  const todo = record(item);
  if (todo?.type === "tool_call" && todo.name === "todowrite" && todo.status === "completed") {
    const input = record(record(todo.detail)?.input);
    if (!Array.isArray(input?.todos)) return null;
    const tasks: Step[] = [];
    for (const value of input.todos) {
      const task = record(value);
      if (typeof task?.content !== "string" || !task.content.trim() || !["pending", "in_progress", "completed", "cancelled"].includes(String(task.status))) return null;
      tasks.push({ text: task.content, status: task.status as StepStatus });
    }
    return tasks;
  }
  if (todo?.type !== "todo" || !Array.isArray(todo.items)) return null;
  return todo.items.flatMap((value) => {
    const step = record(value);
    if (!step || typeof step.text !== "string") return [];
    const status: StepStatus = step.status === "pending" || step.status === "in_progress" || step.status === "completed" || step.status === "cancelled" ? step.status : step.completed === true ? "completed" : "pending";
    const doing = status === "in_progress" && typeof step.activeForm === "string" && step.activeForm ? step.activeForm : null;
    return [{ text: doing ?? step.text, status }];
  });
}

function taskItems(item: unknown): { key: string; text: string; status: StepStatus }[] | null {
  const todo = record(item);
  const published = readPublishedSteps(item);
  if (published) return published.steps.map(task => ({ ...task, key: `text:${task.text}` }));
  if (todo?.type === "tool_call") return readSteps(item)?.map(task => ({ ...task, key: `text:${task.text}` })) ?? null;
  if (todo?.type !== "todo" || !Array.isArray(todo.items)) return null;
  return todo.items.flatMap((value) => {
    const task = record(value);
    if (!task || typeof task.text !== "string") return [];
    const status: StepStatus = task.status === "pending" || task.status === "in_progress" || task.status === "completed" || task.status === "cancelled" ? task.status : task.completed === true ? "completed" : "pending";
    return [{ key: typeof task.id === "string" && task.id ? `id:${task.id}` : `text:${task.text}`, text: task.text, status }];
  });
}

/** The one task a plan update has in progress; null when there is none, or more than one. */
export function runningTask(item: unknown): { key: string; text: string } | null {
  const running = taskItems(item)?.filter((task) => task.status === "in_progress") ?? [];
  return running.length === 1 ? { key: running[0]!.key, text: running[0]!.text } : null;
}

/** Where a task is in a plan, as an index into `readSteps`. Needs the same id and the same text, because some agents use the
 *  list position as the id, so a new plan reuses it for other work. Null when it is not there exactly once. */
export function taskIndex(item: unknown, task: { key: string; text: string }): number | null {
  const found = (taskItems(item) ?? []).flatMap((entry, index) => (entry.key === task.key && entry.text === task.text ? [index] : []));
  return found.length === 1 ? found[0]! : null;
}

// The latest plan in a page of timeline entries, oldest first; null when the page has none.
export function latestSteps(entries: readonly unknown[]): Step[] | null {
  for (let index = entries.length - 1; index >= 0; index--) {
    const steps = readSteps(record(entries[index])?.item);
    if (steps) return steps;
  }
  return null;
}

// The latest plan in a page of timeline entries, with when it was posted (the entry's timestamp in
// milliseconds, or null when it has none); null when the page has no plan.
export function latestPlan(entries: readonly unknown[]): { steps: Step[]; at: number | null } | null {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = record(entries[index]);
    const steps = readSteps(entry?.item);
    if (steps) return { steps, at: timeOf(entry?.timestamp) };
  }
  return null;
}

// Milliseconds from an ISO timestamp; null when it is missing or not a time.
export function timeOf(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : at;
}

export function stepCounts(steps: readonly Step[]): { done: number; total: number } {
  return { done: steps.filter((step) => step.status === "completed").length, total: steps.length };
}

// What the card shows: the plan while it has unfinished steps; once finished, "all done" for a
// moment (`finishedRecently`), or for as long as the chat has the plan when `show` is "always".
// Nothing for no plan or an empty plan.
export function cardMode(steps: readonly Step[] | null, finishedRecently: boolean, show: StepsShow = "unfinished"): "plan" | "done" | "hidden" {
  if (!steps || steps.length === 0) return "hidden";
  if (steps.some((step) => !stepIsTerminal(step))) return "plan";
  return finishedRecently || show === "always" ? "done" : "hidden";
}

// ---------- Options ----------

export type StepsShow = "unfinished" | "always";
export type StepsPosition = "footer" | "bottom" | "top" | "chat";

// The card's options as saved (every key optional, so older versions still read the profile).
export interface StepsSettings {
  show?: StepsShow;
  doneSeconds?: number;
  position?: StepsPosition;
  scope?: "open" | "workspace";
  startFolded?: boolean;
  hideCompleted?: boolean;
  maxSteps?: number;
  progress?: boolean;
}

export interface StepsOptions {
  show: StepsShow;
  // How long "All done" stays before the card hides itself (when show is "unfinished").
  doneSeconds: number;
  // In Activities beside the chat ("footer", the name earlier versions saved it under), in Morphise's sidebar, or in the chat:
  // each plan update the agent posts drawn as the card.
  position: StepsPosition;
  // The open chat's plan, or every chat in the open workspace that has an unfinished plan.
  scope: "open" | "workspace";
  startFolded: boolean;
  hideCompleted: boolean;
  // At most this many steps listed; null lists them all.
  maxSteps: number | null;
  progress: boolean;
}

export const DEFAULT_DONE_SECONDS = 8;

// Where the card shows is a choice (in Activities unless set); how it shows is fixed: for as long as the chat has a
// plan, folded to the current step, the open chat's plan only.
export function stepsOptions(saved?: StepsSettings): StepsOptions {
  return {
    show: "always",
    doneSeconds: DEFAULT_DONE_SECONDS,
    position: saved?.position ?? "footer",
    scope: "open",
    startFolded: true,
    hideCompleted: false,
    maxSteps: null,
    progress: true,
  };
}

// Whether each plan update the agent posts is drawn by Morphise in the chat: as the live card ("chat"), or as a folded
// progress row while the plan is in Activities ("footer").
export function stepsRowsInChat(place: StepsPosition): boolean {
  return place === "chat" || place === "footer";
}

// Whether a plan update drawn in the chat is the live card: never while the plan is in Activities; otherwise the
// update the chat's plan was read from, matched by when it was posted (by content only when Paseo gave no time).
export function isLiveUpdate(position: StepsPosition, plan: { status: string; steps: readonly Step[] | null; latestAt: number | null }, own: readonly Step[], postedAt: number): boolean {
  if (position === "footer" || plan.status !== "ready" || plan.steps === null) return false;
  return plan.latestAt !== null ? plan.latestAt === postedAt : JSON.stringify(plan.steps) === JSON.stringify(own);
}

// Paseo's own "N/M tasks" pill above the composer (testID agent-task-list-header, packages/app/src/composer/task-list in
// Paseo) shows the same plan as Activities, so it is hidden while the plan is there. Web and desktop
// only: phones have no style sheet, and an older or newer Paseo that renames the pill leaves it showing, never broken.
export const PASEO_TASKS_PILL = '[data-testid="agent-task-list-header"]';
export function tasksPillCss(place: StepsPosition, cardOn: boolean): string {
  return cardOn && place === "footer" ? `${PASEO_TASKS_PILL} { display: none !important; }` : "";
}

// The steps the list draws, and how many it leaves out. Hidden finished steps are not counted as
// left out; the current step is always drawn, even past the limit.
export function listedSteps(steps: readonly Step[], options: Pick<StepsOptions, "hideCompleted" | "maxSteps">): { rows: Step[]; more: number } {
  const open = options.hideCompleted ? steps.filter((step) => step.status !== "completed") : [...steps];
  if (options.maxSteps === null || open.length <= options.maxSteps) return { rows: open, more: 0 };
  const current = open.findIndex((step) => step.status === "in_progress");
  const start = current < 0 ? 0 : Math.min(Math.max(0, current - 1), open.length - options.maxSteps);
  const rows = open.slice(start, start + options.maxSteps);
  return { rows, more: open.length - rows.length };
}

/**
 * What one plan update says in the chat, so successive updates read as progress: "Planned · 4 steps" before any
 * work, "Working on · <step>" while a step runs, "Finished · <last finished step>" between steps, "Plan done" at the end.
 */
export function planHeadline(steps: readonly Step[]): { verb: string; target: string | null } {
  const { done, total } = stepCounts(steps);
  if (total > 0 && done === total) return { verb: "Plan done", target: null };
  const running = steps.find((step) => step.status === "in_progress");
  if (running) return { verb: "Working on", target: running.text };
  const finished = [...steps].reverse().find((step) => step.status === "completed");
  if (finished) return { verb: "Finished", target: finished.text };
  return { verb: "Planned", target: `${total} ${total === 1 ? "step" : "steps"}` };
}
