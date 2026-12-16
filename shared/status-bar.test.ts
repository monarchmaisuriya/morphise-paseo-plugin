import { expect, it } from "vitest";
import { STATUS_DEFAULTS, STATUS_LOOK, branchText, changesText, compactTokens, finishedToday, localDay, pullRequestReading, statusBarSchema } from "./status-bar";

it("defaults on, with a fixed look and items: unsupported readings hidden, the bar spread across both ends", () => {
  expect(STATUS_DEFAULTS.enabled).toBe(true);
  expect(statusBarSchema.parse({ enabled: false, height: 32, items: [] })).toEqual({ enabled: false });
  expect([STATUS_LOOK.height, STATUS_LOOK.textSize, STATUS_LOOK.iconSize, STATUS_LOOK.gap, STATUS_LOOK.padding, STATUS_LOOK.display, STATUS_LOOK.separator, STATUS_LOOK.border, STATUS_LOOK.muted, STATUS_LOOK.precision, STATUS_LOOK.refreshSeconds, STATUS_LOOK.unavailable]).toEqual([24, 11, 12, 8, 8, "both", "none", true, false, 0, 60, "hide"]);
  expect(STATUS_LOOK.items.map((item) => item.id)).toEqual(["usage", "focus", "awake", "branch", "pullRequest", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"]);
  expect(STATUS_LOOK.items.filter((item) => item.visible && item.group === "left").map((item) => item.id)).toEqual(["usage", "focus", "awake", "branch", "pullRequest", "changes", "tokensToday"]);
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
it("writes the branch with commits to push and pull", () => {
  expect(branchText("main", null, null)).toBe("main");
  expect(branchText("main", 0, 0)).toBe("main");
  expect(branchText("fix", 2, 0)).toBe("fix \u21912");
  expect(branchText("fix", 2, 3)).toBe("fix \u21912 \u21933");
});
it("reads a pull request as its number, state, merge and CI status", () => {
  const pr = { number: 1017, url: "https://github.com/a/b/pull/1017", title: "Launch", state: "open" as const, checks: "success" as const, review: "approved" as const, mergeable: "mergeable" as const, checkRuns: [{ name: "lint", status: "success" as const }, { name: "unit", status: "success" as const }] };
  expect(pullRequestReading(pr)).toEqual({ text: "#1017 open \u00b7 CI passed", detail: "Launch: open, approved, merges cleanly. CI: 2 of 2 checks passed." });
  expect(pullRequestReading({ ...pr, state: "merged", mergeable: "unknown", review: null }).text).toBe("#1017 merged");
  expect(pullRequestReading({ ...pr, state: "merged", checks: "pending" }).text).toBe("#1017 merged");
  expect(pullRequestReading({ ...pr, state: "merged", checks: "failure" }).text).toBe("#1017 merged \u00b7 CI failed");
  expect(pullRequestReading({ ...pr, mergeable: "conflicting", checks: "failure", checkRuns: [{ name: "lint", status: "failure" }, { name: "unit", status: "success" }] })).toEqual({ text: "#1017 open \u00b7 conflicts \u00b7 CI failed", detail: "Launch: open, approved, has merge conflicts. CI: 1 of 2 checks failed (lint)." });
  expect(pullRequestReading({ ...pr, state: "draft", checks: "pending", review: "changes_requested", checkRuns: [{ name: "unit", status: "pending" }] }).text).toBe("#1017 draft \u00b7 CI running");
  expect(pullRequestReading({ ...pr, checks: "none", checkRuns: [] }).detail).toBe("Launch: open, approved, merges cleanly. CI: no checks.");
});
