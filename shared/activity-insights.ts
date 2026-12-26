import type { Brief } from "./chat-brief";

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
