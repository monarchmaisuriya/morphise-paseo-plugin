import { expect, it } from "vitest";
import { statusLayoutGroups, statusLayoutKey, statusLayoutSummary } from "./sidebar-status-layout";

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

it("counts awaiting, running and settled states honestly including empty input", () => {
  expect(statusLayoutSummary(["needs_input", "failed", "running", "attention", "done"])).toEqual({ awaiting: 3, ongoing: 1, completed: 1, total: 5 });
  expect(statusLayoutSummary([])).toEqual({ awaiting: 0, ongoing: 0, completed: 0, total: 0 });
  expect(statusLayoutGroups([], ["awaiting", "ongoing", "completed"])).toEqual([]);
});
