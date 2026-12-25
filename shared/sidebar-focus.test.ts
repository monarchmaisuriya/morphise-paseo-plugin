import { expect, it } from "vitest";
import { viewStateSettings } from "./view-state";
import { FOCUS_TAB_SETUP, focusSelection, focusSelections, focusStatuses, toggleFocus, sidebarTime, sidebarTimestamp, sidebarSummary, semanticLine, rowLine } from "./sidebar-focus";

it("retains the actual timestamp source for details when state time is invalid", () => {
  const now = new Date("2026-11-25T12:00:00Z");
  expect(sidebarTimestamp("invalid", [{ at: "future", label: "Last activity" }, { at: "2026-11-25T11:00:00Z", label: "Last prompt" }], now, true)).toEqual({ at: "2026-11-25T11:00:00Z", elapsed: "1h", label: "Last prompt" });
  expect(sidebarTimestamp("2026-11-25T11:30:00Z", [], now, true)?.label).toBe("Current state began");
  expect(sidebarTimestamp(null, [{ at: "2026-11-25T10:00:00Z", label: "Workspace created" }], now, false)?.label).toBe("Workspace created");
  expect(sidebarTimestamp(null, [], now, true)).toBeNull();
});
import { performance } from "node:perf_hooks";

it("replaces legacy status filters with the fixed focus tabs: All, Active (running), Asking (waiting on you, failed, unread)", () => {
  const state = viewStateSettings.schema.parse({ statusFilter: ["done"], hideDone: true });
  expect(focusStatuses(state)).toEqual([]);
  expect(focusStatuses({ ...state, focusTab: "active" })).toEqual(["running"]);
  expect(focusStatuses({ ...state, focusTab: "asking" })).toEqual(["needs_input", "failed", "attention"]);
  expect([FOCUS_TAB_SETUP.all.label, FOCUS_TAB_SETUP.active.label, FOCUS_TAB_SETUP.asking.label]).toEqual(["All", "Active", "Asking"]);
});

it("toggles groups independently and resets All after the last group is cleared", () => {
  const state = viewStateSettings.schema.parse({});
  const active = { ...state, ...toggleFocus(state, "active") };
  expect(active.focusSelected).toEqual(["active"]);
  const both = { ...active, ...toggleFocus(active, "asking") };
  expect(focusSelections(both)).toEqual(["active", "asking"]);
  const asking = { ...both, ...toggleFocus(both, "active") };
  expect(asking.focusSelected).toEqual(["asking"]);
  expect(toggleFocus(asking, "asking")).toEqual({ focusTab: "all", focusSelected: [] });
  expect(toggleFocus(both, "all")).toEqual({ focusTab: "all", focusSelected: [] });
});

it("retains an explicit All choice and combines selected groups without repeating a state", () => {
  const state = viewStateSettings.schema.parse({ focusTab: "active", focusSelected: [] });
  expect(focusStatuses(state)).toEqual([]);
  expect(focusStatuses({ ...state, focusSelected: ["active", "asking"] })).toEqual(["running", "needs_input", "failed", "attention"]);
});

it("rejects invalid or duplicate selected groups while retaining older records", () => {
  expect(viewStateSettings.schema.safeParse({ focusSelected: ["active", "active"] }).success).toBe(false);
  expect(viewStateSettings.schema.safeParse({ focusSelected: ["all"] }).success).toBe(false);
  expect(viewStateSettings.schema.safeParse({ focusSelected: ["unknown"] }).success).toBe(false);
  expect(viewStateSettings.schema.parse({ focusTab: "asking" }).focusSelected).toBeUndefined();
  expect(focusStatuses(viewStateSettings.schema.parse({ focusTab: "asking" }))).toEqual(["needs_input", "failed", "attention"]);
});

it("skips unusable enriched activity before a valid prompt without borrowing creation after a recorded prompt", () => {
  const now = new Date("2026-11-24T12:00:00Z");
  expect(sidebarTime("running", null, ["invalid", "2026-11-24T10:00:00Z"], now, true)).toBe("2h");
  expect(sidebarTime("running", null, ["2026-11-25T12:00:00Z", "2026-11-24T10:00:00Z"], now, true)).toBe("2h");
});

it("reads a device record that still holds the earlier tab options, ignoring them", () => {
  expect(viewStateSettings.schema.safeParse({ focusTabs: { active: { label: " " } }, focusTabsEnabled: false }).success).toBe(true);
});

it("counts states without merging unread results into requests for input", () => {
  expect(sidebarSummary(["running", "failed", "needs_input", "attention", "done"])).toEqual({ total: 5, running: 1, asking: 2, unread: 1 });
});

it("counts a 500-item scope without a network dependency within the local 50ms budget", () => {
  const states = Array<"running">(500).fill("running");
  const start = performance.now();
  expect(sidebarSummary(states)).toEqual({ total: 500, running: 500, asking: 0, unread: 0 });
  expect(performance.now() - start).toBeLessThan(50);
});

it("uses meaningful reasons and labelled checkpoint results instead of repeated titles", () => {
  expect(semanticLine("needs_input", "Allow tests")).toEqual({ text: "Permission needed · Allow tests", tone: "warning" });
  expect(semanticLine("running", null)).toBeNull();
  expect(semanticLine("done", null)).toBeNull();
  expect(semanticLine("attention", null)).toEqual({ text: "New result to review", tone: "muted" });
});

it("labels genuine status time separately from activity and refuses invalid or future times", () => {
  const now = new Date("2026-11-24T12:00:00Z");
  expect(sidebarTime("needs_input", "2026-11-24T11:48:00Z", "2026-11-24T10:00:00Z", now, true)).toBe("12m");
  expect(sidebarTime("running", null, "2026-11-24T10:00:00Z", now, true)).toBe("2h");
  expect(sidebarTime("done", null, "2026-11-24T10:00:00Z", now, false)).toBe("2h");
  expect(sidebarTime("done", null, "invalid", now, false)).toBeNull();
  expect(sidebarTime("done", null, "2026-11-25T10:00:00Z", now, false)).toBeNull();
  expect(sidebarTime("running", "invalid", "2026-11-24T10:00:00Z", now, true)).toBe("2h");
});

it("gives a row's second line to what needs the person, then to its latest message", () => {
  const preview = "Latest message";
  const question = { agentId: "a", kind: "question" as const, text: "Merge it?" }, paste = { agentId: "a", kind: "paste" as const, text: "Slack reply" };
  expect(rowLine("needs_input", "Run npm test", question, preview)).toEqual({ text: "Permission needed · Run npm test", tone: "warning" });
  expect(rowLine("needs_input", null, question, preview)).toEqual({ text: "Waiting on you · Merge it?", tone: "warning" });
  expect(rowLine("needs_input", null, null, preview)).toEqual({ text: "Permission needed", tone: "warning" });
  expect(rowLine("failed", null, question, preview)).toEqual({ text: "Failed", tone: "danger" });
  expect(rowLine("attention", null, question, preview)).toEqual({ text: "Waiting on you · Merge it?", tone: "warning" });
  expect(rowLine("done", null, question, preview)?.text).toBe("Waiting on you · Merge it?");
  expect(rowLine("running", null, question, preview)).toEqual({ text: preview, tone: "muted" });
  expect(rowLine("attention", null, paste, preview)).toEqual({ text: "Ready to paste · Slack reply", tone: "muted" });
  expect(rowLine("done", null, paste, preview)?.text).toBe(preview);
  expect(rowLine("attention", null, null, preview)?.text).toBe(preview);
  expect(rowLine("done", null, null, null)).toBeNull();
});
