import type { Indicator } from "./profile";

// One pulsing dot per chat or workspace, everywhere a status shows (sidebar rows, agent tabs):
// waiting on you amber, running blue, failed red, and a finished chat by what it shipped: an open (or draft) pull request
// green, a merged one purple, or white while not yet looked at. A finished chat already seen with no open or merged pull
// request has nothing to report and shows no dot. A finished chat not yet looked at keeps pulsing; one already seen holds still.
export const STATUS_DOTS = ["waiting_on_you", "running", "failed", "done_pr_open", "done_pr_merged", "done_unread"] as const;
export type StatusDot = (typeof STATUS_DOTS)[number];

export const STATUS_DOT_LABELS: Record<StatusDot, string> = {
  waiting_on_you: "Waiting on you",
  running: "Running",
  failed: "Failed",
  done_pr_open: "Done, PR open",
  done_pr_merged: "Done, PR merged",
  done_unread: "Done, unread",
};

export type PullRequestState = "open" | "draft" | "merged" | "closed";

/** The dot for a Paseo status and the chat's pull request (null with none), and whether it pulses; null when there is
 * nothing to report (finished, seen, and no open or merged pull request). */
export function statusDot(indicator: Indicator, pullRequest: PullRequestState | null): { dot: StatusDot; pulse: boolean } | null {
  if (indicator === "needs_input") return { dot: "waiting_on_you", pulse: true };
  if (indicator === "running" || indicator === "waiting") return { dot: "running", pulse: true };
  if (indicator === "failed") return { dot: "failed", pulse: true };
  // "attention" is a finished turn not yet looked at.
  const unread = indicator === "attention";
  const dot: StatusDot | null = pullRequest === "open" || pullRequest === "draft" ? "done_pr_open" : pullRequest === "merged" ? "done_pr_merged" : unread ? "done_unread" : null;
  return dot ? { dot, pulse: unread } : null;
}

/** How long one pulse takes: urgent states quicker. */
export const STATUS_DOT_PULSE_MS: Record<StatusDot, number> = {
  waiting_on_you: 1200,
  running: 1200,
  failed: 1200,
  done_pr_open: 2400,
  done_pr_merged: 2400,
  done_unread: 2400,
};

// How many of a workspace's latest chats show their provider under its source tile.
export const PROVIDER_STACK_CHATS = 3;
