import { expect, it } from "vitest";
import { prStages, type PrStatus } from "./pr-stages";

const status = (extra: Partial<PrStatus>): PrStatus => ({ state: "open", checks: "none", review: null, fetchedAt: "2026-12-25T09:00:00Z", ...extra });
const read = (extra: Partial<PrStatus>) => prStages(status(extra)).map((stage) => `${stage.label}:${stage.state}`);

it("leaves out CI without checks and Review when none is asked for", () => expect(read({})).toEqual(["Open:done", "Not merged:next"]));
it("marks running checks as the current stage", () => expect(read({ checks: "pending", review: "pending" })).toEqual(["Open:done", "CI running:current", "Needs review:current", "Not merged:next"]));
it("marks failed checks and requested changes", () => expect(read({ checks: "failure", review: "changes_requested" })).toEqual(["Open:done", "CI failed:failed", "Changes requested:failed", "Not merged:next"]));
it("shows a draft as not open yet", () => expect(read({ state: "draft", checks: "success" })).toEqual(["Draft:current", "CI passed:done", "Not merged:next"]));
it("ends at Merged, and never calls an unreviewed merge reviewed", () => {
  expect(read({ state: "merged", checks: "success", review: "approved" })).toEqual(["Open:done", "CI passed:done", "Approved:done", "Merged:done"]);
  expect(read({ state: "merged", review: "pending" })).toEqual(["Open:done", "Not reviewed:next", "Merged:done"]);
});
it("shows only Closed for one closed without a merge", () => expect(read({ state: "closed", checks: "success" })).toEqual(["Closed:failed"]));
