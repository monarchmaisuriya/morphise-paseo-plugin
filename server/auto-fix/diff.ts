// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { AutofixSettings } from "../../shared/auto-fix/settings";
import type { AutofixEvent, Check, Comment, PrSnapshot } from "../../shared/auto-fix/types";

export interface DetectContext { selfLogin: string; settings: AutofixSettings; handledKeys: readonly string[]; baseRef: string }
export const FAILED = new Set<Check["conclusion"]>(["failure", "timed_out", "cancelled", "action_required"]);
const settled = (s: PrSnapshot) => s.checks.length > 0 && s.checks.every((c) => c.status === "completed");
const failing = (s: PrSnapshot) => s.checks.filter((c) => FAILED.has(c.conclusion));
const allPassed = (s: PrSnapshot) => settled(s) && failing(s).length === 0;

export function detectEvents(prev: PrSnapshot | null, next: PrSnapshot, ctx: DetectContext): AutofixEvent[] {
  const detectedAt = next.fetchedAt;
  const handled = new Set(ctx.handledKeys);
  const { triggers, ignoreBotComments } = ctx.settings;
  const fromOther = (c: { author: string; authorIsBot: boolean }) => c.author !== ctx.selfLogin && !(ignoreBotComments && c.authorIsBot);
  const events: AutofixEvent[] = [];
  if (next.state === "MERGED") events.push({ kind: "merged", key: "merged", detectedAt });
  if (next.state === "CLOSED") events.push({ kind: "closed", key: "closed", detectedAt });
  if (next.state !== "OPEN") return events.filter((e) => !handled.has(e.key));
  if (triggers.ci && settled(next)) {
    const failed = failing(next);
    if (failed.length) events.push({ kind: "ci_failed", key: `ci_failed:${next.headSha}:${failed.map((c) => c.name).sort().join(",")}`, detectedAt, headSha: next.headSha, checks: failed });
    else if (!(prev && prev.headSha === next.headSha && allPassed(prev))) events.push({ kind: "checks_passed", key: `checks_passed:${next.headSha}`, detectedAt, headSha: next.headSha });
  }
  if (triggers.changesRequested) {
    const verdicts = new Map<string, PrSnapshot["reviews"][number]>();
    for (const review of next.reviews) if (review.state !== "COMMENTED" && fromOther(review)) verdicts.set(review.author, review);
    for (const review of verdicts.values()) if (review.state === "CHANGES_REQUESTED") events.push({ kind: "changes_requested", key: `changes_requested:${review.id}`, detectedAt, reviewId: review.id, reviewer: review.author, body: review.body });
  }
  if (triggers.reviewComments) for (const thread of next.threads) {
    if (thread.isResolved || thread.isOutdated) continue;
    const latest = lastRelevant(thread.comments, ctx.selfLogin, ignoreBotComments);
    if (!latest || latest.author === ctx.selfLogin) continue;
    events.push({ kind: "review_threads", key: `review_thread:${thread.id}:${latest.id}`, detectedAt, threadIds: [thread.id] });
  }
  if (triggers.issueComments && prev) {
    const seen = new Set(prev.issueComments.map((c) => c.id));
    for (const comment of next.issueComments) if (!seen.has(comment.id) && fromOther(comment)) events.push({ kind: "issue_comments", key: `issue_comment:${comment.id}`, detectedAt, commentIds: [comment.id] });
  }
  if (triggers.mergeConflicts && next.mergeable === "CONFLICTING") events.push({ kind: "merge_conflict", key: `merge_conflict:${next.headSha}:${ctx.baseRef}`, detectedAt, baseRef: ctx.baseRef, headSha: next.headSha });
  return events.filter((e) => !handled.has(e.key));
}

function lastRelevant(comments: Comment[], selfLogin: string, ignoreBots: boolean): Comment | undefined {
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    if (c.author === selfLogin || !(ignoreBots && c.authorIsBot)) return c;
  }
  return undefined;
}

export function signatureOf(event: AutofixEvent): string {
  switch (event.kind) {
    case "ci_failed": return `ci_failed:${event.checks.map((c) => c.name).sort().join(",")}`;
    case "changes_requested": return `changes_requested:${event.reviewer}`;
    case "review_threads": return `review_threads:${[...event.threadIds].sort().join(",")}`;
    case "issue_comments": return `issue_comments:${[...event.commentIds].sort().join(",")}`;
    case "merge_conflict": return `merge_conflict:${event.baseRef}`;
    default: return event.kind;
  }
}
