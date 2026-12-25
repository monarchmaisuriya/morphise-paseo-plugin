// What Activities works out from a chat's brief: the one thing to do next, the questions that were answered, and where the time went.
import { type Brief, needsYou } from "./chat-brief";
import { plainLine } from "./markdown-text";

/** `you`: the chat waits on the person. `failed`: something broke. `calm`: nothing presses. */
export interface NextAction { tone: "you" | "failed" | "calm"; text: string }

const READY = "Nothing needed. Send the next request when ready.";

/** The one thing to do next, the most pressing first; null for a chat with no turns. */
export function nextAction(brief: Brief): NextAction | null {
  const latest = brief.activity[0];
  if (brief.permissions.length) return { tone: "you", text: `Answer the permission request: ${brief.permissions[0]!.title}` };
  if (brief.questions.length) return { tone: "you", text: brief.questions.length === 1 ? `Answer the question: ${plainLine(brief.questions[0]!.text)}` : `Answer ${needsYou(brief)} questions` };
  if (brief.state === "working") return { tone: "calm", text: "Nothing needed. The agent is working." };
  if (!latest) return null;
  if (brief.state === "failed" || latest.outcome === "failed") return { tone: "failed", text: "The last turn failed. Read the error, then retry or redirect." };
  const command = brief.failed.find((failed) => failed.turnId !== null && failed.turnId === latest.turnId);
  if (command) return { tone: "failed", text: `Check the failed command: ${command.title}` };
  if (brief.tests?.outcome === "failed") return { tone: "failed", text: `Tests failed. Ask for a fix: ${brief.tests.command}` };
  const pr = brief.prs.findLast((known) => known.status?.state === "open" || known.status?.state === "draft");
  if (pr?.status) {
    const { state, checks, review } = pr.status;
    if (checks === "failure") return { tone: "failed", text: `Fix the failing checks on #${pr.number}` };
    if (review === "changes_requested") return { tone: "you", text: `Address the review on #${pr.number}` };
    if (checks === "pending") return { tone: "calm", text: `Wait for the checks on #${pr.number}` };
    if (state === "draft") return { tone: "you", text: `Mark #${pr.number} ready for review` };
    return { tone: "you", text: review === "pending" ? `Get a review on #${pr.number}` : `Merge #${pr.number}` };
  }
  if (latest.asked) return { tone: "you", text: `Answer: ${latest.asked}` };
  if (brief.paste.length) return { tone: "you", text: `Copy the text that is ready to paste: ${brief.paste[0]!.label}` };
  if (brief.changed.length && !brief.prs.length) return { tone: "calm", text: brief.changed.length === 1 ? `Review the changed file: ${brief.changed[0]!.name}` : `Review the ${brief.changed.length} changed files` };
  return { tone: "calm", text: READY };
}

export interface Decision { at: string | null; asked: string; answer: string | null }

/** The questions replies ended on, newest first, each with the message that came next; null while none has. */
export function decisions(brief: Pick<Brief, "activity">): Decision[] {
  return brief.activity.flatMap((turn, index) => (turn.asked ? [{ at: turn.at, asked: turn.asked, answer: brief.activity[index - 1]?.request || null }] : []));
}

export type SpanKind = "working" | "waiting" | "idle" | "failed";
export interface Span { kind: SpanKind; ms: number }
export interface Timeline { spans: Span[]; totals: Record<SpanKind, number> }

/**
 * Where the chat's time went, oldest first: a turn is working time (failed when it failed), and the time after it is
 * waiting on the person when its reply ended on a question, else idle. It runs to `now` only while the chat works or
 * waits on the person. Only the newest turns whose end is known are covered; null when there is none.
 */
export function timeline(brief: Pick<Brief, "activity" | "state" | "stateSince">, now: number): Timeline | null {
  const known = brief.activity.findIndex((turn) => turn.at === null || turn.endedAt === null);
  const turns = (known < 0 ? brief.activity : brief.activity.slice(0, known)).toReversed();
  const spans: Span[] = [];
  const add = (kind: SpanKind, ms: number) => {
    if (!(ms > 0)) return;
    if (spans.at(-1)?.kind === kind) spans.at(-1)!.ms += ms; else spans.push({ kind, ms });
  };
  turns.forEach((turn, index) => {
    const start = Date.parse(turn.at!), next = turns[index + 1];
    let end = Date.parse(turn.endedAt!);
    if (!next && brief.state === "working") end = now;
    if (!next && brief.state === "waiting") end = Date.parse(brief.stateSince ?? "") || end;
    add(turn.outcome === "failed" ? "failed" : "working", end - start);
    if (next) add(turn.asked ? "waiting" : "idle", Date.parse(next.at!) - end);
    else if (brief.state === "waiting" || (turn.asked && brief.state !== "working")) add("waiting", now - end);
  });
  if (!spans.length) return null;
  const totals: Record<SpanKind, number> = { working: 0, waiting: 0, idle: 0, failed: 0 };
  for (const span of spans) totals[span.kind] += span.ms;
  return { spans, totals };
}
