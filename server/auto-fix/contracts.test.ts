import { expect, it } from "vitest";
import { AutofixSettingsSchema, DEFAULT_SETTINGS } from "../../shared/auto-fix/settings";
import { enableRpc } from "../../shared/auto-fix/rpc";
import { detectEvents } from "./diff";
import { type PrSnapshot } from "../../shared/auto-fix/types";
const snap = (patch: Partial<PrSnapshot> = {}): PrSnapshot => ({ state: "OPEN", isDraft: false, headSha: "sha", mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: null, checks: [], reviews: [], threads: [], issueComments: [], fetchedAt: "now", ...patch });
const context = { selfLogin: "owner", settings: DEFAULT_SETTINGS, handledKeys: [], baseRef: "main" };

it("defaults are opt-in and bounded settings reject zero, negatives and over-limit values", () => {
  expect(DEFAULT_SETTINGS.autoEnableOnPrDetected).toBe(false); expect(DEFAULT_SETTINGS.triggers.issueComments).toBe(false);
  expect(AutofixSettingsSchema.safeParse({ pollIntervalSeconds: 0 }).success).toBe(false);
  expect(AutofixSettingsSchema.safeParse({ pollIntervalSeconds: 3601 }).success).toBe(false);
  expect(AutofixSettingsSchema.safeParse({ maxAttemptsPerSignature: -1 }).success).toBe(false);
  expect(AutofixSettingsSchema.safeParse({ maxAttemptsPerSignature: 11 }).success).toBe(false);
  expect(AutofixSettingsSchema.safeParse({ customInstructions: "x".repeat(8001) }).success).toBe(false);
});
it("explicit PR binding rejects non-GitHub URLs, CLI flags and caller-selected folders", () => {
  expect(enableRpc.input.safeParse({ agentId: "owner", prUrl: "--help" }).success).toBe(false);
  expect(enableRpc.input.safeParse({ agentId: "owner", prUrl: "https://evil.test/a/b/pull/1" }).success).toBe(false);
  expect(enableRpc.input.safeParse({ agentId: "owner", prUrl: "https://github.com/a/b/pull/1", cwd: "/other" }).success).toBe(false);
});
it("CI waits for all checks then emits a deduplicated failure", () => {
  const failure = { id: "lint", name: "lint", status: "completed" as const, conclusion: "failure" as const, detailsUrl: null };
  expect(detectEvents(null, snap({ checks: [failure, { ...failure, id: "test", name: "test", status: "in_progress", conclusion: null }] }), context)).toEqual([]);
  const events = detectEvents(null, snap({ checks: [failure] }), context);
  expect(events.map((e) => e.key)).toEqual(["ci_failed:sha:lint"]);
  expect(detectEvents(null, snap({ checks: [failure] }), { ...context, handledKeys: ["ci_failed:sha:lint"] })).toEqual([]);
});
it("latest reviewer verdict supersedes a change request and own activity is ignored", () => {
  const review = { id: "request", author: "reviewer", authorIsBot: false, state: "CHANGES_REQUESTED", body: "fix", submittedAt: "now" };
  expect(detectEvents(null, snap({ reviews: [review, { ...review, id: "approval", state: "APPROVED" }, { ...review, author: "owner" }] }), context)).toEqual([]);
});
it("resolved, outdated, own-replied and ignored-bot review threads do not trigger", () => {
  const thread = { id: "t", isResolved: false, isOutdated: false, path: "a.ts", line: 1, comments: [{ id: "c", author: "reviewer", authorIsBot: false, body: "fix", createdAt: "now" }] };
  expect(detectEvents(null, snap({ threads: [{ ...thread, isResolved: true }, { ...thread, isOutdated: true }, { ...thread, comments: [{ ...thread.comments[0], author: "owner" }] }, { ...thread, comments: [{ ...thread.comments[0], authorIsBot: true }] }] }), { ...context, settings: { ...DEFAULT_SETTINGS, ignoreBotComments: true } })).toEqual([]);
  expect(detectEvents(null, snap({ threads: [thread] }), context).map((e) => e.kind)).toEqual(["review_threads"]);
});
it("issue comments need an existing baseline and explicit trigger", () => {
  const next = snap({ issueComments: [{ id: "comment", author: "reviewer", authorIsBot: false, body: "fix", createdAt: "now" }] });
  expect(detectEvents(null, next, context)).toEqual([]);
  expect(detectEvents(snap(), next, { ...context, settings: { ...DEFAULT_SETTINGS, triggers: { ...DEFAULT_SETTINGS.triggers, issueComments: true } } }).map((e) => e.kind)).toEqual(["issue_comments"]);
});
it("merge conflicts trigger but closed PRs suppress all other actions", () => {
  expect(detectEvents(null, snap({ mergeable: "CONFLICTING" }), context).map((e) => e.kind)).toEqual(["merge_conflict"]);
  expect(detectEvents(null, snap({ state: "CLOSED", mergeable: "CONFLICTING" }), context).map((e) => e.kind)).toEqual(["closed"]);
});
