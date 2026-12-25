// An agent's steps (its to-do list), as the steps card shows them. Agents publish the whole list as
// one `todo` timeline item each time it changes; the latest one is the current plan.

export type StepStatus = "pending" | "in_progress" | "completed";

export interface Step {
  text: string;
  status: StepStatus;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

// The steps of a `todo` timeline item; null for any other item. A step in progress shows the
// agent's "doing" wording when it gave one.
export function readSteps(item: unknown): Step[] | null {
  const todo = record(item);
  if (todo?.type !== "todo" || !Array.isArray(todo.items)) return null;
  return todo.items.flatMap((value) => {
    const step = record(value);
    if (!step || typeof step.text !== "string") return [];
    const status: StepStatus = step.status === "pending" || step.status === "in_progress" || step.status === "completed" ? step.status : step.completed === true ? "completed" : "pending";
    const doing = status === "in_progress" && typeof step.activeForm === "string" && step.activeForm ? step.activeForm : null;
    return [{ text: doing ?? step.text, status }];
  });
}

// When each task of the latest plan started and finished, as far as the chat's plan updates show: a task started when an
// update first had it in progress, and finished when one first had it completed. Agents post no times of their own, so
// these are the times Paseo stored each update; an update with no time is skipped. In the latest plan's order (the
// order readSteps lists it in); null when no update has a plan. Tasks match by id, else by their text.
export interface StepTime {
  startedAt: number | null;
  endedAt: number | null;
  // When an update first showed the task done, whether or not its start was seen; null while it is not done.
  doneAt: number | null;
}

function taskItems(item: unknown): { key: string; text: string; status: StepStatus }[] | null {
  const todo = record(item);
  if (todo?.type !== "todo" || !Array.isArray(todo.items)) return null;
  return todo.items.flatMap((value) => {
    const task = record(value);
    if (!task || typeof task.text !== "string") return [];
    const status: StepStatus = task.status === "pending" || task.status === "in_progress" || task.status === "completed" ? task.status : task.completed === true ? "completed" : "pending";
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

export function stepTimes(updates: readonly { item: unknown; at: number | null }[]): StepTime[] | null {
  const seen = new Map<string, StepTime>();
  let latest: { key: string }[] | null = null;
  for (const update of updates) {
    const tasks = taskItems(update.item);
    if (!tasks) continue;
    latest = tasks;
    if (update.at === null) continue;
    for (const task of tasks) {
      const time = seen.get(task.key) ?? { startedAt: null, endedAt: null, doneAt: null };
      if (task.status === "in_progress" && time.startedAt === null) time.startedAt = update.at;
      // A finish counts only after a start was seen: a task first seen already done says nothing about when it ran.
      if (task.status === "completed" && time.endedAt === null && time.startedAt !== null) time.endedAt = update.at;
      // When it was ticked off is known even when its start was not: the first update that showed it done.
      if (task.status === "completed" && time.doneAt === null) time.doneAt = update.at;
      if (task.status !== "completed") { time.endedAt = null; time.doneAt = null; }
      seen.set(task.key, time);
    }
  }
  return latest?.map((task) => seen.get(task.key) ?? { startedAt: null, endedAt: null, doneAt: null }) ?? null;
}

// A task's muted facts in the plan's list. A finished task: how long it took, when its start was seen and it ran at least a
// second (agents often tick several at once), then the time it was ticked off ("9m 58s · 22:31", or "22:31" alone). The task in
// progress: when it started. Only what the chat's updates show; nothing for a time they do not.
export function stepTimeText(step: Step, time: StepTime | undefined, clock: (at: number) => string, duration: (ms: number) => string, finished: (at: number) => string = clock): string | null {
  if (!time) return null;
  if (step.status === "completed") {
    const took = time.startedAt !== null && time.endedAt !== null && time.endedAt - time.startedAt >= 1000 ? duration(time.endedAt - time.startedAt) : null;
    const at = time.doneAt !== null ? finished(time.doneAt) : null;
    return [took, at].filter((part): part is string => part !== null).join(" \u00b7 ") || null;
  }
  if (step.status === "in_progress" && time.startedAt !== null) return `since ${clock(time.startedAt)}`;
  return null;
}

// How long the whole plan took: from its first started task to its last finished one, once every task is done and both
// ends are known; null otherwise.
export function planSpan(steps: readonly Step[], times: readonly StepTime[] | null): number | null {
  if (!times || steps.length === 0 || steps.some((step) => step.status !== "completed")) return null;
  const starts = times.flatMap((time) => (time.startedAt === null ? [] : [time.startedAt]));
  const ends = times.flatMap((time) => (time.endedAt === null ? [] : [time.endedAt]));
  if (starts.length === 0 || ends.length === 0) return null;
  const span = Math.max(...ends) - Math.min(...starts);
  return span > 0 ? span : null;
}

// The plan's own facts, read from its updates rather than from any task: when it was first posted, when it last
// changed, and how many times the agent updated it. Null when no update had a time.
export interface PlanFacts {
  postedAt: number | null;
  changedAt: number | null;
  updates: number;
}
export function planFacts(updates: readonly { item: unknown; at: number | null }[]): PlanFacts {
  const plans = updates.filter((update) => taskItems(update.item) !== null);
  const times = plans.flatMap((update) => (update.at === null ? [] : [update.at]));
  return { postedAt: times.length ? Math.min(...times) : null, changedAt: times.length ? Math.max(...times) : null, updates: plans.length };
}

// The plan's muted facts after its counts: when it was posted (a clock time today, else how long ago), and how often the
// agent revised it when more than once. Nothing for facts the updates do not show.
export function planFactsText(facts: PlanFacts | null, now: number, clock: (at: number) => string, duration: (ms: number) => string): string[] {
  if (!facts) return [];
  const out: string[] = [];
  if (facts.postedAt !== null) out.push(now - facts.postedAt < 12 * 3_600_000 ? `planned ${clock(facts.postedAt)}` : `planned ${duration(now - facts.postedAt)} ago`);
  if (facts.updates > 1) out.push(`${facts.updates - 1} ${facts.updates === 2 ? "revision" : "revisions"}`);
  return out;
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
export function latestPlan(entries: readonly unknown[]): { steps: Step[]; at: number | null; promptedSince: boolean } | null {
  let promptedSince = false;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = record(entries[index]);
    const steps = readSteps(entry?.item);
    if (steps) return { steps, at: timeOf(entry?.timestamp), promptedSince };
    if (isPrompt(entry?.item)) promptedSince = true;
  }
  return null;
}

// A prompt sent to the chat: it starts a new turn.
export function isPrompt(item: unknown): boolean {
  return record(item)?.type === "user_message";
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
  if (steps.some((step) => step.status !== "completed")) return "plan";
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
  // At the end of the chat (Paseo's chat footer), in the sidebar, or in the chat: each plan update the agent posts drawn as the card.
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

// Where the card shows is a choice (at the end of the chat unless set); how it shows is fixed: for as long as the chat has a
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

// Where the card is drawn: the chat's footer needs Paseo 0.20.3 or later, so an older app draws it in the chat instead.
export function stepsPlace(position: StepsPosition, hasChatFooter: boolean): StepsPosition {
  return position === "footer" && !hasChatFooter ? "chat" : position;
}

// Whether each plan update the agent posts is drawn by Morphise in the chat: as the live card ("chat"), or as a folded
// progress row while the live card is at the end of the chat ("footer").
export function stepsRowsInChat(place: StepsPosition): boolean {
  return place === "chat" || place === "footer";
}

// Whether a plan update drawn in the chat is the live card: never while the card is at the end of the chat; otherwise the
// update the chat's plan was read from, matched by when it was posted (by content only when Paseo gave no time).
export function isLiveUpdate(position: StepsPosition, plan: { status: string; steps: readonly Step[] | null; latestAt: number | null }, own: readonly Step[], postedAt: number): boolean {
  if (position === "footer" || plan.status !== "ready" || plan.steps === null) return false;
  return plan.latestAt !== null ? plan.latestAt === postedAt : JSON.stringify(plan.steps) === JSON.stringify(own);
}

// Paseo's own "N/M tasks" pill above the composer (testID agent-task-list-header, packages/app/src/composer/task-list in
// Paseo) shows the same plan as the card at the end of the chat, so it is hidden while that card is on. Web and desktop
// only: phones have no style sheet, and an older or newer Paseo that renames the pill leaves it showing, never broken.
export const PASEO_TASKS_PILL = '[data-testid="agent-task-list-header"]';
export function tasksPillCss(place: StepsPosition, cardOn: boolean): string {
  return cardOn && place === "footer" ? `${PASEO_TASKS_PILL} { display: none !important; }` : "";
}

// The plan box's one line, as the chat's review cards word theirs: what it is ("4 tasks", "Plan done"), then muted
// facts ("2 done", the current step).
export function footerPlanHeading(steps: readonly Step[], took: string | null = null, extra: readonly string[] = []): { lead: string; rest: string } {
  const { done, total } = stepCounts(steps);
  const more = extra.map((fact) => ` · ${fact}`).join("");
  if (total > 0 && done === total) return { lead: "Plan done", rest: ` · all ${total} ${total === 1 ? "task" : "tasks"}${took ? ` · ${took}` : ""}${more}` };
  const current = steps.find((step) => step.status === "in_progress") ?? steps.find((step) => step.status === "pending");
  return { lead: `${total} ${total === 1 ? "task" : "tasks"}`, rest: ` · ${done} done${current ? ` · ${current.text}` : ""}${more}` };
}

// The steps the chat's footer lists: every one, whatever the sidebar's step limit and "hide finished" say, for as
// long as "When" and "After the last step" keep the plan showing; null when it should not show.
// While the chat's turn runs, only a plan with a task in progress shows: the agent is working through it. An older plan,
// finished or not yet started, waits until the turn ends, so it never sits at the end of a live reply about other work.
// A finished plan shows once, at the end of the turn that finished it: after the next prompt it is old work.
export function footerSteps(plan: { steps: readonly Step[] | null; finishedAt: number | null; promptedSince?: boolean }, options: Pick<StepsOptions, "show" | "doneSeconds">, now = Date.now(), turnRunning = false): Step[] | null {
  if (turnRunning && !plan.steps?.some((step) => step.status === "in_progress")) return null;
  if (plan.promptedSince && plan.steps?.length && plan.steps.every((step) => step.status === "completed")) return null;
  const finishedRecently = plan.finishedAt !== null && now - plan.finishedAt < options.doneSeconds * 1000;
  return cardMode(plan.steps, finishedRecently, options.show) === "hidden" ? null : [...(plan.steps ?? [])];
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
