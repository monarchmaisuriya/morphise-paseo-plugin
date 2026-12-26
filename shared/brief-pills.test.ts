import { describe, expect, it } from "vitest";
import { briefPills } from "./brief-pills";
import { buildBrief, type Brief } from "./chat-brief";

const base: Brief = { ...buildBrief({ id: "a", parentAgentId: null, title: null }, [], { running: false, outcome: "completed", since: null, permissions: [] }, new Map(), 0), activity: [{ turnId: "t2", at: null, outcome: "completed", text: "", reply: null, request: "", edits: 0, finished: [], endedAt: null, asked: null, replyKept: false }] };
const texts = (patch: Partial<Brief>) => briefPills({ ...base, ...patch }).map((pill) => `${pill.tone}: ${pill.text}`);
const failure = (turnId: string, command = "make") => ({ id: turnId, messageId: null, turnId, command, title: null, exitCode: 1, stepIndex: null, at: null, note: null });
const pr = (repo: string, state: "open" | "merged" | null) => ({ url: repo, number: 1, repo, at: null, status: state && { state, checks: "success" as const, review: null, fetchedAt: "" } });

describe("briefPills", () => {
  it("says what the last turn did to files, once it ended", () => {
    expect(texts({ edits: 1 })).toEqual(["muted: 1 file change"]);
    expect(texts({ edits: 0, readOnly: true })).toEqual(["muted: Read only"]);
    // Files changed through the shell are not counted, so no edit seen is not "no edits".
    expect(texts({ edits: 0 })).toEqual([]);
    expect(texts({ edits: 0, state: "working" })).toEqual([]);
  });
  it("counts failures of the latest turn only", () => {
    expect(texts({ failed: [failure("t2")] })).toEqual(["danger: 1 command failed"]);
    expect(texts({ failed: [failure("t1")] })).toEqual([]);
  });
  it("names a failed test run once", () => {
    const tests = { outcome: "failed" as const, command: "npm test", at: null };
    expect(texts({ tests, failed: [failure("t2", "npm test")] })).toEqual(["danger: Last tests failed"]);
    expect(texts({ tests, failed: [failure("t2", "npm test"), failure("t2")] })).toEqual(["danger: 2 commands failed", "danger: Last tests failed"]);
    expect(texts({ tests: { ...tests, outcome: "passed" } })).toEqual(["success: Last tests passed"]);
  });
  it("counts merged pull requests only when every status is known", () => {
    expect(texts({ prs: [pr("a/x", "merged")] })).toEqual(["success: 1 merged"]);
    expect(texts({ prs: [pr("a/x", "merged"), pr("a/y", "open")] })).toEqual(["warning: 1 of 2 merged", "muted: 2 repos"]);
    expect(texts({ prs: [pr("a/x", "merged"), pr("a/x", "merged")] })).toEqual(["success: 2 of 2 merged"]);
    expect(texts({ prs: [pr("a/x", "merged"), pr("a/x", null)] })).toEqual([]);
  });
  it("falls back to the labels of a host without these facts", () => {
    expect(texts({ edits: null, labels: ["2 file changes", "1 of 3 steps done"] })).toEqual(["muted: 2 file changes"]);
  });
});
