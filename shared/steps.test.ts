import { describe, expect, it } from "vitest";
import { cardMode, footerPlanHeading, footerSteps, isLiveUpdate, planFacts, planFactsText, planSpan, stepTimes, stepTimeText, tasksPillCss, latestPlan, latestSteps, listedSteps, stepsPlace, stepsRowsInChat, planHeadline, readSteps, stepCounts, stepsOptions, timeOf } from "./steps";

const todo = (items: unknown[]) => ({ type: "todo", items });

describe("steps", () => {
  it("reads a to-do item, with the doing wording for the step in progress", () => {
    expect(
      readSteps(
        todo([
          { text: "Write tests", status: "completed", completed: true },
          { text: "Fix bug", status: "in_progress", completed: false, activeForm: "Fixing the bug" },
          { text: "Ship", completed: false },
          { text: "Old style", completed: true },
          { nope: 1 },
        ]),
      ),
    ).toEqual([
      { text: "Write tests", status: "completed" },
      { text: "Fixing the bug", status: "in_progress" },
      { text: "Ship", status: "pending" },
      { text: "Old style", status: "completed" },
    ]);
    expect(readSteps({ type: "assistant_message", text: "hi" })).toBeNull();
  });

  it("finds the latest plan in a page of timeline entries", () => {
    const entries = [{ item: todo([{ text: "a", completed: false }]) }, { item: { type: "assistant_message" } }, { item: todo([{ text: "b", completed: true }]) }, { item: { type: "reasoning" } }];
    expect(latestSteps(entries)).toEqual([{ text: "b", status: "completed" }]);
    expect(latestSteps([{ item: { type: "user_message" } }])).toBeNull();
  });

  it("counts and decides when the card shows", () => {
    const plan = [
      { text: "a", status: "completed" as const },
      { text: "b", status: "pending" as const },
    ];
    expect(stepCounts(plan)).toEqual({ done: 1, total: 2 });
    expect(cardMode(plan, false)).toBe("plan");
    const finished = plan.map((step) => ({ ...step, status: "completed" as const }));
    expect(cardMode(finished, true)).toBe("done");
    expect(cardMode(finished, false)).toBe("hidden");
    expect(cardMode([], true)).toBe("hidden");
    expect(cardMode(null, true)).toBe("hidden");
  });
});

describe("steps card options", () => {
  const step = (text: string, status: "pending" | "in_progress" | "completed") => ({ text, status });
  const finished = [step("a", "completed")];

  it("keeps a finished plan when shown always", () => {
    expect(cardMode(finished, false, "always")).toBe("done");
    expect(cardMode(finished, false, "unfinished")).toBe("hidden");
  });

  it("shows the card where chosen (the end of the chat by default), whenever the chat has a plan, folded to the current step", () => {
    expect(stepsOptions(undefined)).toEqual({ show: "always", doneSeconds: 8, position: "footer", scope: "open", startFolded: true, hideCompleted: false, maxSteps: null, progress: true });
    expect(stepsOptions({ doneSeconds: 0, position: "top" })).toEqual({ ...stepsOptions(undefined), position: "top" });
  });

  it("draws the card at the end of the chat only where Paseo has a chat footer, else in the chat", () => {
    expect(stepsPlace("footer", true)).toBe("footer");
    expect(stepsPlace("footer", false)).toBe("chat");
    expect(stepsPlace("top", false)).toBe("top");
    expect([stepsRowsInChat("footer"), stepsRowsInChat("chat"), stepsRowsInChat("bottom")]).toEqual([true, true, false]);
  });

  it("makes the newest in-chat update the live card, except while the card is at the end of the chat", () => {
    const steps = [step("a", "in_progress")];
    const plan = { status: "ready", steps, latestAt: 1000 };
    expect(isLiveUpdate("chat", plan, steps, 1000)).toBe(true);
    expect(isLiveUpdate("chat", plan, steps, 900)).toBe(false);
    expect(isLiveUpdate("footer", plan, steps, 1000)).toBe(false);
    expect(isLiveUpdate("chat", { ...plan, latestAt: null }, steps, 5)).toBe(true);
    expect(isLiveUpdate("chat", { ...plan, status: "loading" }, steps, 1000)).toBe(false);
  });

  it("shows a finished plan only until the next prompt", () => {
    const options = { show: "always" as const, doneSeconds: 8 };
    const done = [step("a", "completed"), step("b", "completed")];
    expect(footerSteps({ steps: done, finishedAt: null, promptedSince: false }, options, 0, false)).toHaveLength(2);
    expect(footerSteps({ steps: done, finishedAt: null, promptedSince: true }, options, 0, false)).toBeNull();
    // An unfinished plan still shows after a prompt: its work is not done.
    const open = [step("a", "completed"), step("b", "pending")];
    expect(footerSteps({ steps: open, finishedAt: null, promptedSince: true }, options, 0, false)).toHaveLength(2);
  });

  it("notes when a prompt came after the latest plan", () => {
    const todoItem = { type: "todo", items: [{ text: "a", completed: true }] };
    expect(latestPlan([{ item: todoItem }])?.promptedSince).toBe(false);
    expect(latestPlan([{ item: todoItem }, { item: { type: "user_message", text: "next" } }])?.promptedSince).toBe(true);
    expect(latestPlan([{ item: { type: "user_message", text: "go" } }, { item: todoItem }])?.promptedSince).toBe(false);
  });

  it("shows the plan during a turn only while one of its tasks is in progress", () => {
    const options = { show: "always" as const, doneSeconds: 8 };
    const working = [step("a", "completed"), step("b", "in_progress")];
    const done = [step("a", "completed"), step("b", "completed")];
    const planned = [step("a", "pending"), step("b", "pending")];
    expect(footerSteps({ steps: working, finishedAt: null }, options, 0, true)).toHaveLength(2);
    expect(footerSteps({ steps: done, finishedAt: null }, options, 0, true)).toBeNull();
    expect(footerSteps({ steps: planned, finishedAt: null }, options, 0, true)).toBeNull();
    // Once the turn ends the plan shows by its own options again.
    expect(footerSteps({ steps: done, finishedAt: null }, options, 0, false)).toHaveLength(2);
  });

  it("lists every task at the end of the chat while the plan shows, and nothing once it should not", () => {
    const plan = ["1", "2", "3", "4", "5", "6"].map((text, index) => step(text, index < 4 ? "completed" : index === 4 ? "in_progress" : "pending"));
    const options = { show: "unfinished" as const, doneSeconds: 8 };
    expect(footerSteps({ steps: plan, finishedAt: null }, options, 0)?.map((item) => item.text)).toEqual(["1", "2", "3", "4", "5", "6"]);
    const done = plan.map((item) => ({ ...item, status: "completed" as const }));
    expect(footerSteps({ steps: done, finishedAt: 1_000 }, options, 5_000)).toHaveLength(6);
    expect(footerSteps({ steps: done, finishedAt: 1_000 }, options, 10_000)).toBeNull();
    expect(footerSteps({ steps: done, finishedAt: null }, { show: "always", doneSeconds: 8 }, 10_000)).toHaveLength(6);
    expect(footerSteps({ steps: null, finishedAt: null }, options, 0)).toBeNull();
  });

  it("words the plan box like the chat's review cards: what it is, then muted facts", () => {
    expect(footerPlanHeading([step("Read", "completed"), step("Fix", "in_progress"), step("Test", "pending"), step("Ship", "pending")])).toEqual({ lead: "4 tasks", rest: " · 1 done · Fix" });
    expect(footerPlanHeading([step("Read", "completed"), step("Fix", "pending")])).toEqual({ lead: "2 tasks", rest: " · 1 done · Fix" });
    expect(footerPlanHeading([step("Read", "completed"), step("Fix", "completed")])).toEqual({ lead: "Plan done", rest: " · all 2 tasks" });
    expect(footerPlanHeading([step("Only", "pending")])).toEqual({ lead: "1 task", rest: " · 0 done · Only" });
  });

  it("hides Paseo's tasks pill only while the plan is the card at the end of the chat", () => {
    expect(tasksPillCss("footer", true)).toBe('[data-testid="agent-task-list-header"] { display: none !important; }');
    expect(tasksPillCss("footer", false)).toBe("");
    expect(tasksPillCss("chat", true)).toBe("");
    expect(tasksPillCss("bottom", true)).toBe("");
  });

  it("hides finished steps and keeps the current step in view past the limit", () => {
    const plan = ["1", "2", "3", "4", "5", "6"].map((text, index) => step(text, index < 4 ? "completed" : index === 4 ? "in_progress" : "pending"));
    expect(listedSteps(plan, { hideCompleted: true, maxSteps: null }).rows.map((item) => item.text)).toEqual(["5", "6"]);
    const capped = listedSteps(plan, { hideCompleted: false, maxSteps: 3 });
    expect(capped.rows.map((item) => item.text)).toEqual(["4", "5", "6"]);
    expect(capped.more).toBe(3);
    expect(listedSteps(plan, { hideCompleted: false, maxSteps: null }).more).toBe(0);
  });
});

describe("latestPlan", () => {
  // Shaped like Paseo's fetched timeline entries: item, timestamp, seqStart, seqEnd.
  const entry = (item: unknown, timestamp: string) => ({ item, timestamp, seqStart: 1, seqEnd: 1 });
  const todo = (text: string) => ({ type: "todo", items: [{ text, completed: false }] });

  it("finds the newest plan and when it was posted", () => {
    const plan = latestPlan([entry(todo("old"), "2026-11-12T10:00:00.000Z"), entry({ type: "assistant_message", text: "hi" }, "2026-11-12T10:01:00.000Z"), entry(todo("new"), "2026-11-12T10:02:00.000Z")]);
    expect(plan?.steps[0].text).toBe("new");
    expect(plan?.at).toBe(Date.parse("2026-11-12T10:02:00.000Z"));
  });

  it("is null without a plan, and has no time for a bad timestamp", () => {
    expect(latestPlan([entry({ type: "assistant_message", text: "hi" }, "2026-11-12T10:00:00.000Z")])).toBeNull();
    expect(latestPlan([{ item: todo("x"), timestamp: "soon" }])?.at).toBeNull();
    expect(timeOf(undefined)).toBeNull();
  });
});

describe("plan headline", () => {
  const step = (text: string, status: "pending" | "in_progress" | "completed") => ({ text, status });
  it("reads successive updates as progress, as in M's chat", () => {
    expect(planHeadline([step("Diagnose the missed store", "pending"), step("Write the plan", "pending"), step("Fix", "pending")])).toEqual({ verb: "Planned", target: "3 steps" });
    expect(planHeadline([step("Diagnosing the missed store", "in_progress"), step("Write the plan", "pending")])).toEqual({ verb: "Working on", target: "Diagnosing the missed store" });
    expect(planHeadline([step("Diagnose", "completed"), step("Write the plan", "completed"), step("Fix", "pending")])).toEqual({ verb: "Finished", target: "Write the plan" });
    expect(planHeadline([step("Diagnose", "completed"), step("Fix", "completed")])).toEqual({ verb: "Plan done", target: null });
  });
});

describe("when each task ran", () => {
  const update = (at: number | null, ...items: { text: string; status: "pending" | "in_progress" | "completed"; id?: string }[]) => ({ item: todo(items), at });
  const step = (text: string, status: "pending" | "in_progress" | "completed") => ({ text, status });
  const clock = (at: number) => `t${at}`;
  const duration = (ms: number) => `${ms}ms`;

  it("reads each task's start and finish from the updates that first show it running and done", () => {
    const times = stepTimes([
      update(100, { text: "a", status: "in_progress" }, { text: "b", status: "pending" }),
      update(300, { text: "a", status: "completed" }, { text: "b", status: "in_progress" }),
      update(450, { text: "a", status: "completed" }, { text: "b", status: "in_progress" }),
    ]);
    expect(times).toEqual([{ startedAt: 100, endedAt: 300, doneAt: 300 }, { startedAt: 300, endedAt: null, doneAt: null }]);
  });

  it("matches tasks by id across renames, and forgets a finish when a task is reopened", () => {
    const times = stepTimes([
      update(100, { id: "1", text: "draft", status: "in_progress" }),
      update(200, { id: "1", text: "draft", status: "completed" }),
      update(250, { id: "1", text: "final wording", status: "in_progress" }),
    ]);
    expect(times).toEqual([{ startedAt: 100, endedAt: null, doneAt: null }]);
  });

  it("gives a task first seen already done its finish time but no duration", () => {
    // The chat behind the screenshot: four tasks ticked within 12 ms after one long first task, none seen starting but the first.
    const times = stepTimes([
      update(Date.parse("2026-12-09T07:15:35.616Z"), { text: "Translator", status: "pending" }, { text: "Backend", status: "pending" }, { text: "Dashboard", status: "pending" }, { text: "Commit", status: "pending" }),
      update(Date.parse("2026-12-09T07:15:37.551Z"), { text: "Translator", status: "in_progress" }, { text: "Backend", status: "pending" }, { text: "Dashboard", status: "pending" }, { text: "Commit", status: "pending" }),
      update(Date.parse("2026-12-09T08:43:51.848Z"), { text: "Translator", status: "completed" }, { text: "Backend", status: "pending" }, { text: "Dashboard", status: "pending" }, { text: "Commit", status: "pending" }),
      update(Date.parse("2026-12-09T08:43:51.850Z"), { text: "Translator", status: "completed" }, { text: "Backend", status: "completed" }, { text: "Dashboard", status: "pending" }, { text: "Commit", status: "pending" }),
      update(Date.parse("2026-12-09T08:43:52.301Z"), { text: "Translator", status: "completed" }, { text: "Backend", status: "completed" }, { text: "Dashboard", status: "completed" }, { text: "Commit", status: "completed" }),
    ])!;
    const done = ["Translator", "Backend", "Dashboard", "Commit"].map((text) => step(text, "completed"));
    expect(done.map((item, index) => stepTimeText(item, times[index], clock, duration))).toEqual([
      `${Date.parse("2026-12-09T08:43:51.848Z") - Date.parse("2026-12-09T07:15:37.551Z")}ms \u00b7 t${Date.parse("2026-12-09T08:43:51.848Z")}`,
      `t${Date.parse("2026-12-09T08:43:51.850Z")}`,
      `t${Date.parse("2026-12-09T08:43:52.301Z")}`,
      `t${Date.parse("2026-12-09T08:43:52.301Z")}`,
    ]);
  });

  it("shows no duration for a task ticked off within a second of starting, only when it finished", () => {
    expect(stepTimeText(step("a", "completed"), { startedAt: 100, endedAt: 400, doneAt: 400 }, clock, duration)).toBe("t400");
    expect(stepTimeText(step("a", "completed"), { startedAt: 100, endedAt: 400, doneAt: null }, clock, duration)).toBeNull();
  });

  it("keeps the first time a task was shown done, and forgets it when the task is reopened", () => {
    const times = stepTimes([
      update(100, { text: "a", status: "completed" }),
      update(200, { text: "a", status: "completed" }),
    ]);
    expect(times).toEqual([{ startedAt: null, endedAt: null, doneAt: 100 }]);
    const reopened = stepTimes([
      update(100, { text: "a", status: "completed" }),
      update(200, { text: "a", status: "in_progress" }),
      update(900, { text: "a", status: "completed" }),
    ]);
    expect(reopened).toEqual([{ startedAt: 200, endedAt: 900, doneAt: 900 }]);
  });

  it("skips updates without a time and gives nothing when no update had a plan", () => {
    expect(stepTimes([update(null, { text: "a", status: "completed" })])).toEqual([{ startedAt: null, endedAt: null, doneAt: null }]);
    expect(stepTimes([{ item: { type: "assistant_message", text: "hi" }, at: 1 }])).toBeNull();
  });

  it("says how long a finished task took or when one in progress started, and nothing it did not see", () => {
    expect(stepTimeText(step("a", "completed"), { startedAt: 1_000, endedAt: 4_000, doneAt: 4_000 }, clock, duration)).toBe("3000ms \u00b7 t4000");
    expect(stepTimeText(step("a", "completed"), { startedAt: null, endedAt: null, doneAt: 400 }, clock, duration)).toBe("t400");
    expect(stepTimeText(step("a", "completed"), { startedAt: null, endedAt: null, doneAt: null }, clock, duration)).toBeNull();
    expect(stepTimeText(step("a", "in_progress"), { startedAt: 100, endedAt: null, doneAt: null }, clock, duration)).toBe("since t100");
    expect(stepTimeText(step("a", "pending"), { startedAt: null, endedAt: null, doneAt: null }, clock, duration)).toBeNull();
    expect(stepTimeText(step("a", "completed"), undefined, clock, duration)).toBeNull();
  });

  it("gives the whole plan's span once every task is done, and puts it in the done heading", () => {
    const done = [step("a", "completed"), step("b", "completed")];
    expect(planSpan(done, [{ startedAt: 100, endedAt: 300, doneAt: 300 }, { startedAt: 300, endedAt: 900, doneAt: 900 }])).toBe(800);
    expect(planSpan([step("a", "completed"), step("b", "in_progress")], [{ startedAt: 100, endedAt: 300, doneAt: 300 }, { startedAt: 300, endedAt: null, doneAt: null }])).toBeNull();
    expect(planSpan(done, null)).toBeNull();
    expect(footerPlanHeading(done, "12m 05s")).toEqual({ lead: "Plan done", rest: " · all 2 tasks · 12m 05s" });
  });

  it("gives the plan's own facts: when it was planned and how often it was revised", () => {
    const updates = [update(1_000, { text: "a", status: "pending" }), { item: { type: "assistant_message", text: "hi" }, at: 1_500 }, update(2_000, { text: "a", status: "in_progress" }), update(9_000, { text: "a", status: "completed" })];
    const facts = planFacts(updates);
    expect(facts).toEqual({ postedAt: 1_000, changedAt: 9_000, updates: 3 });
    expect(planFactsText(facts, 10_000, clock, duration)).toEqual(["planned t1000", "2 revisions"]);
    expect(planFactsText({ postedAt: 0, changedAt: 0, updates: 1 }, 13 * 3_600_000, clock, duration)).toEqual([`planned ${13 * 3_600_000}ms ago`]);
    expect(planFactsText(null, 0, clock, duration)).toEqual([]);
    expect(footerPlanHeading([step("a", "completed")], null, ["planned 07:15", "6 revisions"])).toEqual({ lead: "Plan done", rest: " · all 1 task · planned 07:15 · 6 revisions" });
    expect(footerPlanHeading([step("a", "in_progress")], null, ["planned 07:15"])).toEqual({ lead: "1 task", rest: " · 0 done · a · planned 07:15" });
  });
});
