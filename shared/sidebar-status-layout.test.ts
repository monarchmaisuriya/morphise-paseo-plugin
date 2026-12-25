import { expect, it } from "vitest";
import type { Indicator } from "./profile";
import { nestedSections, STATUS_SECTION_STATES, statusLayoutGroups, statusLayoutKey, statusLayoutSummary, statusSectionDetail } from "./sidebar-status-layout";

it("combines status groups without duplicating references and follows the selected group order", () => {
  expect(statusLayoutGroups([
    { key: "status:needs_input", items: [{ key: "local:a" }] },
    { key: "status:failed", items: [{ key: "remote:a" }] },
    { key: "status:running", items: [{ key: "local:b" }] },
    { key: "status:attention", items: [{ key: "local:c" }] },
    { key: "status:done", items: [{ key: "local:c" }, { key: "local:d" }] },
  ], ["ongoing", "awaiting", "completed"])).toEqual([
    { key: "status-layout:ongoing", title: "Ongoing", items: [{ key: "local:b" }] },
    { key: "status-layout:awaiting", title: "Awaiting", items: [{ key: "local:a" }, { key: "remote:a" }, { key: "local:c" }] },
    { key: "status-layout:completed", title: "Completed", items: [{ key: "local:c" }, { key: "local:d" }] },
  ]);
});

it("keeps query-owned order in combined groups so pin and name ordering span statuses", () => {
  expect(statusLayoutKey("attention")).toBe("status-layout:awaiting");
  expect(statusLayoutKey("done")).toBe("status-layout:completed");
  expect(statusLayoutKey("failed")).toBe("status-layout:awaiting");
  expect(statusLayoutGroups([{ key: "status-layout:completed", items: [{ key: "pinned-done" }, { key: "unread" }, { key: "done" }] }], ["awaiting", "ongoing", "completed"])).toEqual([{ key: "status-layout:completed", title: "Completed", items: [{ key: "pinned-done" }, { key: "unread" }, { key: "done" }] }]);
});

it("lists each section's states where that state's rows go", () => {
  for (const [id, states] of Object.entries(STATUS_SECTION_STATES)) for (const state of states) expect(statusLayoutKey(state)).toBe(`status-layout:${id}`);
  expect(Object.values(STATUS_SECTION_STATES).flat()).toHaveLength(6);
});

it("counts awaiting, running and settled states honestly including empty input", () => {
  expect(statusLayoutSummary(["needs_input", "failed", "running", "attention", "done"])).toEqual({ awaiting: 3, ongoing: 1, completed: 1, total: 5 });
  expect(statusLayoutSummary([])).toEqual({ awaiting: 0, ongoing: 0, completed: 0, total: 0 });
  expect(statusLayoutGroups([], ["awaiting", "ongoing", "completed"])).toEqual([]);
});

it("summarises each section for its header: why items wait, the longest run, the latest finish", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  expect(statusSectionDetail("awaiting", [{ indicator: "needs_input", since: null }, { indicator: "needs_input", since: null }, { indicator: "failed", since: null }, { indicator: "attention", since: null }], now)).toBe("2 waiting on you \u00b7 1 failed \u00b7 1 unread");
  expect(statusSectionDetail("awaiting", [{ indicator: "attention", since: null }], now)).toBe("1 unread");
  expect(statusSectionDetail("ongoing", [{ indicator: "running", since: "2026-12-11T11:50:00Z" }, { indicator: "running", since: "2026-12-11T10:05:00Z" }, { indicator: "running", since: null }], now)).toBe("longest 1h 55m");
  expect(statusSectionDetail("completed", [{ indicator: "done", since: "2026-12-10T12:00:00Z" }, { indicator: "done", since: "2026-12-11T11:57:00Z" }], now)).toBe("latest 3m");
  expect(statusSectionDetail("ongoing", [{ indicator: "running", since: null }], now)).toBeNull();
  expect(statusSectionDetail("awaiting", [], now)).toBeNull();
  expect(statusSectionDetail("completed", [], now)).toBeNull();
});

it("lists a workspace waiting on its background work under Ongoing, beside running ones", () => {
  expect(statusLayoutKey("waiting")).toBe("status-layout:ongoing");
  expect(statusLayoutSummary(["running", "waiting", "done"])).toMatchObject({ awaiting: 0, ongoing: 2, completed: 1 });
  expect(statusLayoutGroups([{ key: "status:waiting", items: [{ key: "local:w" }] }], ["ongoing"])).toEqual([{ key: "status-layout:ongoing", title: "Ongoing", items: [{ key: "local:w" }] }]);
});

it("puts each chat and sub-agent in the section of its own state", () => {
  const agent = (id: string, indicator: Indicator, parentId: string | null = null, background = false) => ({ key: `local:${id}`, id, parentId, workspaceKey: "local:w", indicator, background });
  const of = nestedSections([
    agent("running", "running"),
    agent("helper-done", "done", "running"),
    agent("helper-unread", "attention", "running"),
    agent("done", "done"),
    agent("unread", "attention"),
    agent("failed", "failed"),
    agent("left-a-shell", "done", null, true),
    agent("waits", "done"),
    agent("between", "done", "waits"),
    agent("deep", "running", "between"),
    agent("loop-a", "running", "loop-b"),
    agent("loop-b", "done", "loop-a"),
  ]);
  expect(Object.fromEntries([...of].map(([key, section]) => [key.slice(6), section]))).toEqual({
    running: "ongoing", "helper-done": "completed", "helper-unread": "completed", done: "completed", unread: "awaiting", failed: "awaiting",
    "left-a-shell": "ongoing", waits: "ongoing", between: "ongoing", deep: "ongoing", "loop-a": "ongoing", "loop-b": "ongoing",
  });
});
