import { expect, it } from "vitest";
import { recentActivity, recentRows } from "./recent-activity";

const now = Date.parse("2026-11-30T12:00:00Z");
it("uses the newest activity/update/use signal with an inclusive time boundary", () => {
  expect(recentActivity(["2026-11-29T12:00:00Z"], now, 24)).toBe(true);
  expect(recentActivity(["2026-11-29T11:59:59Z"], now, 24)).toBe(false);
  expect(recentActivity(["2026-11-20T12:00:00Z", "2026-11-30T11:00:00Z"], now, 24)).toBe(true);
  expect(recentActivity([null, "invalid"], now, 24)).toBe(false);
  expect(recentActivity(["2026-11-29T00:00:00Z"], now, 48)).toBe(true);
});
it("folds older rows until Show more while retaining protected rows and source order", () => {
  const refs = [{ key: "old" }, { key: "recent" }, { key: "running" }, { key: "selected" }];
  expect(recentRows(refs, new Set(["recent"]), new Set(["running", "selected"]), false)).toEqual({ rows: [{ key: "recent" }, { key: "running" }, { key: "selected" }], hidden: 1 });
  expect(recentRows(refs, new Set(["recent"]), new Set(), true)).toEqual({ rows: refs, hidden: 0 });
});
