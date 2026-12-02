// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { z } from "zod";

export const PrUrlSchema = z.string().max(2048).regex(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9][0-9]*\/?$/, "Expected an https://github.com/owner/repo/pull/number URL");
export const PrRefSchema = z.object({ owner: z.string().min(1), repo: z.string().min(1), number: z.number().int().positive(), url: PrUrlSchema, headRef: z.string(), baseRef: z.string() });
export type PrRef = z.infer<typeof PrRefSchema>;
export const CheckSchema = z.object({
  id: z.string(), name: z.string(), status: z.enum(["queued", "in_progress", "completed", "pending"]),
  conclusion: z.enum(["success", "failure", "cancelled", "timed_out", "action_required", "neutral", "skipped"]).nullable(),
  detailsUrl: z.string().nullable(), workflowRunId: z.string().regex(/^[0-9]+$/).optional(),
});
export type Check = z.infer<typeof CheckSchema>;
export const CommentSchema = z.object({ id: z.string(), author: z.string(), authorIsBot: z.boolean(), body: z.string(), createdAt: z.string() });
export type Comment = z.infer<typeof CommentSchema>;
export const ReviewSchema = z.object({ id: z.string(), author: z.string(), authorIsBot: z.boolean(), state: z.string(), body: z.string(), submittedAt: z.string() });
export type Review = z.infer<typeof ReviewSchema>;
export const ReviewThreadSchema = z.object({ id: z.string(), isResolved: z.boolean(), isOutdated: z.boolean(), path: z.string(), line: z.number().int().nullable(), comments: z.array(CommentSchema) });
export type ReviewThread = z.infer<typeof ReviewThreadSchema>;
export const PrSnapshotSchema = z.object({
  state: z.enum(["OPEN", "MERGED", "CLOSED"]), isDraft: z.boolean(), headSha: z.string(),
  mergeable: z.enum(["MERGEABLE", "CONFLICTING", "UNKNOWN"]), mergeStateStatus: z.string(),
  reviewDecision: z.enum(["APPROVED", "CHANGES_REQUESTED", "REVIEW_REQUIRED"]).nullable(),
  checks: z.array(CheckSchema), reviews: z.array(ReviewSchema), threads: z.array(ReviewThreadSchema), issueComments: z.array(CommentSchema), fetchedAt: z.string(),
});
export type PrSnapshot = z.infer<typeof PrSnapshotSchema>;
const eventBase = { key: z.string(), detectedAt: z.string() };
export const AutofixEventSchema = z.discriminatedUnion("kind", [
  z.object({ ...eventBase, kind: z.literal("ci_failed"), headSha: z.string(), checks: z.array(CheckSchema) }),
  z.object({ ...eventBase, kind: z.literal("changes_requested"), reviewId: z.string(), reviewer: z.string(), body: z.string() }),
  z.object({ ...eventBase, kind: z.literal("review_threads"), threadIds: z.array(z.string()) }),
  z.object({ ...eventBase, kind: z.literal("issue_comments"), commentIds: z.array(z.string()) }),
  z.object({ ...eventBase, kind: z.literal("merge_conflict"), baseRef: z.string(), headSha: z.string() }),
  z.object({ ...eventBase, kind: z.literal("checks_passed"), headSha: z.string() }),
  z.object({ ...eventBase, kind: z.literal("merged") }),
  z.object({ ...eventBase, kind: z.literal("closed") }),
]);
export type AutofixEvent = z.infer<typeof AutofixEventSchema>;
export const HistoryActionSchema = z.enum(["prompted", "skipped", "paused", "resumed"]);
export type HistoryAction = z.infer<typeof HistoryActionSchema>;
export const HISTORY_LIMIT = 50;
export const WATCH_STATE_METADATA_KEY = "morphise.auto-fix.state";
export const CONSENT_METADATA_KEY = "morphise.auto-fix.consent";
export const WatchStateSchema = z.object({
  agentId: z.string().min(1), workspaceId: z.string().nullable(), cwd: z.string().min(1), pr: PrRefSchema.nullable(), enabled: z.boolean(),
  status: z.enum(["idle", "watching", "queued", "fixing", "paused", "done", "error"]), statusDetail: z.string(),
  pendingEvents: z.array(AutofixEventSchema), handledKeys: z.array(z.string()).max(500),
  attempts: z.record(z.string(), z.number().int().nonnegative()), lastSnapshot: PrSnapshotSchema.nullable(),
  lastPolledAt: z.string().nullable(), lastError: z.string().nullable(),
  history: z.array(z.object({ event: AutofixEventSchema, action: HistoryActionSchema, at: z.string() })).max(HISTORY_LIMIT),
});
export type WatchState = z.infer<typeof WatchStateSchema>;
