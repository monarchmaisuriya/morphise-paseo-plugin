import { expect, it } from "vitest";
import { STATUS_DEFAULTS, STATUS_LOOK, changesText, compactTokens, finishedToday, localDay, statusBarSchema } from "./status-bar";

it("defaults on, with a fixed look and items: unsupported readings hidden, the bar spread across both ends", () => {
  expect(STATUS_DEFAULTS.enabled).toBe(true);
  expect(statusBarSchema.parse({ enabled: false, height: 32, items: [] })).toEqual({ enabled: false });
  expect([STATUS_LOOK.height, STATUS_LOOK.textSize, STATUS_LOOK.iconSize, STATUS_LOOK.gap, STATUS_LOOK.padding, STATUS_LOOK.display, STATUS_LOOK.separator, STATUS_LOOK.border, STATUS_LOOK.muted, STATUS_LOOK.precision, STATUS_LOOK.refreshSeconds, STATUS_LOOK.unavailable]).toEqual([24, 11, 12, 8, 8, "both", "none", true, false, 0, 60, "hide"]);
  expect(STATUS_LOOK.items.map((item) => item.id)).toEqual(["usage", "focus", "branch", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"]);
  expect(STATUS_LOOK.items.filter((item) => item.visible && item.group === "left").map((item) => item.id)).toEqual(["usage", "focus", "branch", "changes", "tokensToday"]);
  expect(STATUS_LOOK.items.filter((item) => item.visible && item.group === "right").map((item) => item.id)).toEqual(["ports", "connection"]);
  expect(STATUS_LOOK.items.every((item) => item.action === "details")).toBe(true);
});
it("counts a workspace done today only when it finished after a prompt sent since local midnight", () => {
  const now = new Date(2026, 11, 12, 15, 0).getTime();
  const at = (hour: number, day = 12) => new Date(2026, 11, day, hour, 0).toISOString();
  expect(finishedToday({ status: "attention", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(true);
  expect(finishedToday({ status: "done", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(true);
  expect(finishedToday({ status: "done", statusEnteredAt: at(9), lastPromptAt: at(20, 11) }, now)).toBe(false);
  expect(finishedToday({ status: "running", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(false);
  expect(finishedToday({ status: "done", statusEnteredAt: at(14), lastPromptAt: null }, now)).toBe(false);
  expect(finishedToday({ status: "done", statusEnteredAt: at(13), lastPromptAt: at(14) }, now)).toBe(false);
  expect(localDay(now)).toEqual({ from: new Date(2026, 11, 12).getTime(), to: new Date(2026, 11, 13).getTime() });
});
it("writes token counts short", () => {
  expect([0, 950, 1234, 24_600, 240_000_000, 1_500_000_000].map(compactTokens)).toEqual(["0", "950", "1.2k", "24k", "240M", "1.5B"]);
});
it("writes uncommitted changes short", () => {
  expect([null, { additions: 0, deletions: 0 }, { additions: 6, deletions: 4 }, { additions: 2140, deletions: 110 }, { additions: 12000, deletions: 3 }].map(changesText)).toEqual(["No changes", "No changes", "+6 \u22124", "+2.1k \u2212110", "+12k \u22123"]);
});
