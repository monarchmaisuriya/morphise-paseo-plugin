import { expect, it } from "vitest";
import { statusBarUsage } from "./status-bar-usage";

const now = Date.parse("2026-11-30T12:00:00Z");
const report = { fetchedAt: "2026-11-30T12:00:00Z", providers: [{ providerId: "test", displayName: "Test", status: "available", fetchedAt: "2026-11-30T12:00:00Z", windows: [{ label: "5 hours", usedPct: 42.5 }] }] };
it("preserves provider, window, precision and source freshness", () => {
  expect(statusBarUsage(report, now, 1).text).toBe("Test 5 hours 42.5% used");
  expect(statusBarUsage(report, now, 0).detail).toContain("Source timestamp 2026-11-30T12:00:00.000Z");
});
it("does not invent zero for stale, missing or malformed readings", () => {
  expect(statusBarUsage(report, now + 300001, 0).text).toBe("");
  expect(statusBarUsage({ providers: [null] }, now, 0).text).toBe("");
  expect(statusBarUsage(null, now, 0).text).toBe("");
  expect(statusBarUsage({ providers: [] }, now, 0).text).toBe("");
});
