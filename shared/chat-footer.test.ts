import { describe, expect, it } from "vitest";
import { footerInset, footerTask, turnInProgress } from "./chat-footer";
import { applyTaskOperation, type TaskOperation } from "./task-ops";
import { EMPTY_TASKS } from "./tasks";

const now = new Date("2026-11-11T14:30:00.000Z");
const apply = (...operations: TaskOperation[]) => operations.reduce((document, operation) => applyTaskOperation(document, operation, now), EMPTY_TASKS);

describe("the chat footer's task", () => {
  it("is the chat's open follow-up task, with its reminder and checklist progress", () => {
    const document = apply({
      kind: "addTask",
      task: { id: "t1", title: "Ship the fix", column: "todo", links: { agentId: "a1" }, reminder: { at: "2026-11-11T14:55:00.000Z", setAt: now.toISOString() }, checklist: [{ id: "c1", text: "tests", done: true }, { id: "c2", text: "docs", done: false }] },
    });
    expect(footerTask(document, "a1", now)).toEqual({ id: "t1", title: "Ship the fix", when: "in 25m", checklist: "1/2" });
  });

  it("shows a due date when the task has no reminder, and nothing for an empty checklist", () => {
    const document = apply({ kind: "addTask", task: { id: "t1", title: "Review", column: "todo", links: { agentId: "a1" }, due: "2026-11-20" } });
    expect(footerTask(document, "a1", now)).toMatchObject({ when: "due 2026-11-20", checklist: null });
  });

  it("is null for a chat with no open task", () => {
    const document = apply({ kind: "addTask", task: { id: "t1", title: "Other chat", column: "todo", links: { agentId: "a2" } } });
    expect(footerTask(document, "a1", now)).toBeNull();
  });
});

describe("while a turn runs", () => {
  it("counts running, starting and unknown as in progress, so only the plan shows then", () => {
    expect([turnInProgress("running"), turnInProgress("initializing"), turnInProgress(null), turnInProgress(undefined)]).toEqual([true, true, true, true]);
    expect([turnInProgress("idle"), turnInProgress("error"), turnInProgress("closed")]).toEqual([false, false, false]);
  });
});

describe("lining up with the chat", () => {
  it("adds Paseo's 8 px side inset and 16 px gap, plus what the last Morphise row takes back", () => {
    expect(footerInset(-8)).toEqual({ marginTop: 24, paddingHorizontal: 8 });
    expect(footerInset(-14)).toEqual({ marginTop: 30, paddingHorizontal: 8 });
    expect(footerInset(null)).toEqual({ marginTop: 16, paddingHorizontal: 8 });
    expect(footerInset(4)).toEqual({ marginTop: 16, paddingHorizontal: 8 });
  });
});
