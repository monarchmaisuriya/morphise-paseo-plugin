import { describe, expect, it } from "vitest";
import { decisions, timeline, TIMELINE_WINDOW_MS } from "./activity-insights";
import { briefSchema, type Brief, type Turn } from "./chat-brief";

const at = (minute: number) => `2026-12-25T09:${String(minute).padStart(2, "0")}:00Z`;
const MINUTE = 60_000;
const turn = (given: Partial<Turn>): Turn => ({ turnId: "t", at: at(0), endedAt: at(1), asked: null, outcome: "completed", text: "", reply: null, request: "", edits: 0, finished: [], replyKept: false, ...given });
const brief = (given: Partial<Brief>): Brief => briefSchema.parse({ version: 1, agentId: "chat", parentAgentId: null, title: null, state: "done", stateSince: null, goal: null, labels: [], questions: [], permissions: [], steps: [], prs: [], failed: [], paste: [], source: null, activity: [], updatedAt: at(0), ...given });
describe("decisions", () => {
  it("pairs each question a reply ended on with the next message", () => {
    const activity = [turn({ at: at(9), asked: "Release now?" }), turn({ at: at(6), request: "Use the short id" }), turn({ at: at(3), asked: "Which id should it use?" }), turn({ at: at(0), request: "Add an export" })];
    expect(decisions(brief({ activity }))).toEqual([
      { at: at(9), asked: "Release now?", answer: null },
      { at: at(3), asked: "Which id should it use?", answer: "Use the short id" },
    ]);
  });
});

describe("timeline", () => {
  it("splits the chat into working, waiting on the person and idle time", () => {
    const activity = [turn({ at: at(20), endedAt: at(21), outcome: "failed" }), turn({ at: at(10), endedAt: at(14), asked: "Which id?" }), turn({ at: at(0), endedAt: at(5) })];
    const found = timeline(brief({ activity }), Date.parse(at(30)));
    expect(found.spans.map(({ kind }) => kind)).toEqual(["unrecorded", "working", "idle", "working", "waiting", "failed", "unrecorded"]);
    expect(found.totals).toEqual({ working: 9 * MINUTE, waiting: 6 * MINUTE, idle: 5 * MINUTE, failed: MINUTE, unrecorded: TIMELINE_WINDOW_MS - 21 * MINUTE });
  });
  it("runs to now while the chat works, waits on a permission or waits on an answer", () => {
    const now = Date.parse(at(30));
    expect(timeline(brief({ state: "working", activity: [turn({ at: at(20), endedAt: at(22) })] }), now).spans.at(-1)).toEqual({ kind: "working", start: Date.parse(at(20)), end: now, ms: 10 * MINUTE });
    expect(timeline(brief({ state: "working", activity: [turn({ at: at(20), endedAt: null })] }), now).totals.working).toBe(10 * MINUTE);
    expect(timeline(brief({ state: "waiting", stateSince: at(26), permissions: [{ id: "p", title: "Run" }], activity: [turn({ at: at(20), endedAt: at(25) })] }), now).totals).toMatchObject({ working: 6 * MINUTE, waiting: 4 * MINUTE });
    expect(timeline(brief({ activity: [turn({ at: at(20), endedAt: at(22), asked: "Go?" })] }), now).totals).toMatchObject({ working: 2 * MINUTE, waiting: 8 * MINUTE });
  });
  it("does not infer activity across missing timestamps", () => {
    const activity = [turn({ at: at(20), endedAt: at(21) }), turn({ at: at(10), endedAt: null }), turn({ at: at(0), endedAt: at(5) })];
    expect(timeline(brief({ activity }), Date.parse(at(30))).totals.working).toBe(MINUTE);
    expect(timeline(brief({ activity: [turn({ endedAt: null })] }), Date.parse(at(30))).totals.unrecorded).toBe(TIMELINE_WINDOW_MS);
    expect(timeline(brief({}), Date.parse(at(30))).totals.unrecorded).toBe(TIMELINE_WINDOW_MS);
  });
  it("clips crossing periods and keeps the total at exactly 24 hours", () => {
    const now = Date.parse(at(30)), start = now - TIMELINE_WINDOW_MS;
    const date = (ms: number) => new Date(ms).toISOString();
    const activity = [turn({ at: date(start - 10 * MINUTE), endedAt: date(start + 5 * MINUTE), asked: "Proceed?" })];
    const found = timeline(brief({ activity }), now);
    expect(found.spans).toEqual([
      { kind: "working", start, end: start + 5 * MINUTE, ms: 5 * MINUTE },
      { kind: "waiting", start: start + 5 * MINUTE, end: now, ms: TIMELINE_WINDOW_MS - 5 * MINUTE },
    ]);
    expect(timeline(brief({ activity }), now, 1).totals).toEqual({ working: 0, waiting: 60 * MINUTE, idle: 0, failed: 0, unrecorded: 0 });
  });
});
