import type { Brief } from "./chat-brief";

export interface Decision { at: string | null; asked: string; answer: string | null }

/** The questions replies ended on, newest first, each with the message that came next; null while none has. */
export function decisions(brief: Pick<Brief, "activity">): Decision[] {
  return brief.activity.flatMap((turn, index) => (turn.asked ? [{ at: turn.at, asked: turn.asked, answer: brief.activity[index - 1]?.request || null }] : []));
}

export const TIMELINE_HOURS = [1, 6, 12, 24] as const;
export type TimelineHours = typeof TIMELINE_HOURS[number];
export const timelineWindowMs = (hours: TimelineHours) => hours * 60 * 60 * 1000;
export const TIMELINE_WINDOW_MS = timelineWindowMs(24);
export type SpanKind = "working" | "waiting" | "idle" | "failed" | "unrecorded";
export interface Span { kind: SpanKind; start: number; end: number; ms: number }
export interface Timeline { spans: Span[]; totals: Record<SpanKind, number> }

/**
 * Where the chat's time went, oldest first: a turn is working time (failed when it failed), and the time after it is
 * waiting on the person when its reply ended on a question, else idle. It runs to `now` only while the chat works or
 * waits on the person. Time outside the known run of turns is shown as unrecorded.
 */
export function timeline(brief: Pick<Brief, "activity" | "state" | "stateSince">, now: number, hours: TimelineHours = 24): Timeline {
  const windowStart = now - timelineWindowMs(hours);
  const known = brief.activity.findIndex((turn, index) => {
    if (!Number.isFinite(Date.parse(turn.at ?? ""))) return true;
    return !(index === 0 && brief.state === "working") && !Number.isFinite(Date.parse(turn.endedAt ?? ""));
  });
  const turns = (known < 0 ? brief.activity : brief.activity.slice(0, known)).toReversed();
  const spans: Span[] = [];
  const append = (kind: SpanKind, start: number, end: number) => {
    const previous = spans.at(-1);
    if (previous?.kind === kind && previous.end === start) {
      previous.end = end;
      previous.ms = end - previous.start;
    } else spans.push({ kind, start, end, ms: end - start });
  };
  const add = (kind: SpanKind, from: number, to: number) => {
    const cursor = spans.at(-1)?.end ?? windowStart;
    const start = Math.max(from, cursor), end = Math.min(to, now);
    if (!(end > start)) return;
    if (start > cursor) append("unrecorded", cursor, start);
    append(kind, start, end);
  };
  turns.forEach((turn, index) => {
    const start = Date.parse(turn.at!), next = turns[index + 1];
    const nextStart = next ? Date.parse(next.at!) : now;
    let end = Math.min(Date.parse(turn.endedAt!), nextStart);
    if (!next && brief.state === "working") end = now;
    if (!next && brief.state === "waiting") end = Date.parse(brief.stateSince ?? "") || end;
    add(turn.outcome === "failed" ? "failed" : "working", start, end);
    if (next) add(turn.asked ? "waiting" : "idle", Math.max(start, end), nextStart);
    else if (brief.state === "waiting" || (turn.asked && brief.state !== "working")) add("waiting", Math.max(start, end), now);
  });
  add("unrecorded", spans.at(-1)?.end ?? windowStart, now);
  const totals: Record<SpanKind, number> = { working: 0, waiting: 0, idle: 0, failed: 0, unrecorded: 0 };
  for (const span of spans) totals[span.kind] += span.ms;
  return { spans, totals };
}
