import { describe, expect, it } from "vitest";
import { decisions, nextAction, timeline } from "./activity-insights";
import { briefSchema, type Brief, type Turn } from "./chat-brief";

const at = (minute: number) => `2026-12-25T09:${String(minute).padStart(2, "0")}:00Z`;
const MINUTE = 60_000;
const turn = (given: Partial<Turn>): Turn => ({ turnId: "t", at: at(0), endedAt: at(1), asked: null, outcome: "completed", text: "", reply: null, request: "", edits: 0, finished: [], replyKept: false, ...given });
const brief = (given: Partial<Brief>): Brief => briefSchema.parse({ version: 1, agentId: "chat", parentAgentId: null, title: null, state: "done", stateSince: null, goal: null, labels: [], questions: [], permissions: [], steps: [], prs: [], failed: [], paste: [], source: null, activity: [], updatedAt: at(0), ...given });
const pr = (status: Partial<NonNullable<Brief["prs"][number]["status"]>> | null) => ({ url: "https://github.com/acme/web/pull/42", number: 42, repo: "acme/web", at: at(3), status: status && { state: "open" as const, checks: "success" as const, review: null, fetchedAt: at(3), ...status } });

describe("next action", () => {
  it("puts what waits on the person first", () => {
    expect(nextAction(brief({ state: "waiting", permissions: [{ id: "p", title: "Run npm install" }], activity: [turn({ outcome: "failed" })] }))).toEqual({ tone: "you", text: "Answer the permission request: Run npm install" });
    expect(nextAction(brief({ questions: [{ id: "q", messageId: null, turnId: null, text: "Which id?", answers: [] }] }))).toEqual({ tone: "you", text: "Answer the question: Which id?" });
    expect(nextAction(brief({ questions: [1, 2].map((n) => ({ id: `q${n}`, messageId: null, turnId: null, text: "Which?", answers: [] })) }))?.text).toBe("Answer 2 questions");
  });
  it("asks for nothing while the chat works", () => {
    expect(nextAction(brief({ state: "working", activity: [turn({}), turn({ outcome: "failed" })] }))).toEqual({ tone: "calm", text: "Nothing needed. The agent is working." });
  });
  it("names a failure of the latest turn before anything later in the flow", () => {
    expect(nextAction(brief({ state: "failed", activity: [turn({ outcome: "failed" })], prs: [pr({})] }))).toEqual({ tone: "failed", text: "The last turn failed. Read the error, then retry or redirect." });
    expect(nextAction(brief({ activity: [turn({ turnId: "t2" })], failed: [{ id: "f", messageId: null, turnId: "t2", command: "npm run lint", title: "npm run lint", exitCode: 2, stepIndex: null, at: null, note: null }] }))?.text).toBe("Check the failed command: npm run lint");
    expect(nextAction(brief({ activity: [turn({ turnId: "t2" })], failed: [{ id: "f", messageId: null, turnId: "t1", command: "npm run lint", title: "npm run lint", exitCode: 2, stepIndex: null, at: null, note: null }] }))?.tone).toBe("calm");
    expect(nextAction(brief({ activity: [turn({})], tests: { outcome: "failed", command: "npm test", at: null } }))).toEqual({ tone: "failed", text: "Tests failed. Ask for a fix: npm test" });
  });
  it("follows a pull request to its next stage", () => {
    const next = (status: Parameters<typeof pr>[0]) => nextAction(brief({ activity: [turn({})], prs: [pr(status)] }))?.text;
    expect(next({ checks: "failure" })).toBe("Fix the failing checks on #42");
    expect(next({ review: "changes_requested" })).toBe("Address the review on #42");
    expect(next({ checks: "pending" })).toBe("Wait for the checks on #42");
    expect(next({ state: "draft" })).toBe("Mark #42 ready for review");
    expect(next({ review: "pending" })).toBe("Get a review on #42");
    expect(next({ review: "approved" })).toBe("Merge #42");
    expect(next({ state: "merged" })).toBe("Nothing needed. Send the next request when ready.");
  });
  it("ends on the reply's question, the text to paste, the changes to review, then nothing", () => {
    expect(nextAction(brief({ activity: [turn({ asked: "Should I release it?" })] }))).toEqual({ tone: "you", text: "Answer: Should I release it?" });
    expect(nextAction(brief({ activity: [turn({})], paste: [{ id: "p", messageId: null, turnId: null, label: "Commit message", text: "Fix" }] }))?.text).toBe("Copy the text that is ready to paste: Commit message");
    expect(nextAction(brief({ activity: [turn({})], changed: [{ path: "src/a.ts", name: "a.ts", created: false, at: null }, { path: "src/b.ts", name: "b.ts", created: true, at: null }] }))?.text).toBe("Review the 2 changed files");
    expect(nextAction(brief({ activity: [turn({})] }))).toEqual({ tone: "calm", text: "Nothing needed. Send the next request when ready." });
    expect(nextAction(brief({ state: "idle" }))).toBeNull();
  });
});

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
