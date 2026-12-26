import { describe, expect, it } from "vitest";
import { decisions, timeline } from "./activity-insights";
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
    expect(timeline(brief({ activity }), Date.parse(at(30)))).toEqual({
      spans: [{ kind: "working", ms: 5 * MINUTE }, { kind: "idle", ms: 5 * MINUTE }, { kind: "working", ms: 4 * MINUTE }, { kind: "waiting", ms: 6 * MINUTE }, { kind: "failed", ms: MINUTE }],
      totals: { working: 9 * MINUTE, waiting: 6 * MINUTE, idle: 5 * MINUTE, failed: MINUTE },
    });
  });
  it("runs to now while the chat works, waits on a permission or waits on an answer", () => {
    const now = Date.parse(at(30));
    expect(timeline(brief({ state: "working", activity: [turn({ at: at(20), endedAt: at(22) })] }), now)?.spans).toEqual([{ kind: "working", ms: 10 * MINUTE }]);
    expect(timeline(brief({ state: "waiting", stateSince: at(26), permissions: [{ id: "p", title: "Run" }], activity: [turn({ at: at(20), endedAt: at(25) })] }), now)?.spans).toEqual([{ kind: "working", ms: 6 * MINUTE }, { kind: "waiting", ms: 4 * MINUTE }]);
    expect(timeline(brief({ activity: [turn({ at: at(20), endedAt: at(22), asked: "Go?" })] }), now)?.spans).toEqual([{ kind: "working", ms: 2 * MINUTE }, { kind: "waiting", ms: 8 * MINUTE }]);
  });
  it("covers only the turns whose end is known, and is nothing without them", () => {
    const activity = [turn({ at: at(20), endedAt: at(21) }), turn({ at: at(10), endedAt: null }), turn({ at: at(0), endedAt: at(5) })];
    expect(timeline(brief({ activity }), Date.parse(at(30)))?.spans).toEqual([{ kind: "working", ms: MINUTE }]);
    expect(timeline(brief({ activity: [turn({ endedAt: null })] }), Date.parse(at(30)))).toBeNull();
    expect(timeline(brief({}), Date.parse(at(30)))).toBeNull();
  });
});
