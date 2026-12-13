import type { Indicator } from "./profile";

// One mini spinner per chat or workspace, everywhere a status shows (sidebar rows, agent tabs): working blue and turning fast;
// waiting on you yellow, failed red, and a finished chat not yet looked at green, all turning slowly. A finished chat already
// seen has nothing to report and shows no spinner, whatever its pull request (the row's pull request badge shows that).
export const STATUS_DOTS = ["waiting_on_you", "running", "failed", "done_unread"] as const;
export type StatusDot = (typeof STATUS_DOTS)[number];

export const STATUS_DOT_LABELS: Record<StatusDot, string> = {
  waiting_on_you: "Waiting on you",
  running: "Running",
  failed: "Failed",
  done_unread: "Done, unread",
};

export type PullRequestState = "open" | "draft" | "merged" | "closed";

/** How fast a status spinner turns: fast while working, slow for everything else. */
export type StatusSpin = "fast" | "slow";

/** The spinner for a Paseo status; null when there is nothing to report (finished and seen). */
export function statusDot(indicator: Indicator): { dot: StatusDot; spin: StatusSpin } | null {
  if (indicator === "needs_input") return { dot: "waiting_on_you", spin: "slow" };
  if (indicator === "running" || indicator === "waiting") return { dot: "running", spin: "fast" };
  if (indicator === "failed") return { dot: "failed", spin: "slow" };
  // "attention" is a finished turn not yet looked at.
  return indicator === "attention" ? { dot: "done_unread", spin: "slow" } : null;
}

/** One turn of the arc loader at its normal speed, as the composer's background-task pill draws it. */
export const ARC_LOADER_TURN_MS = 900;

/** How long one turn takes: working matches the arc loader, everything else is slower. */
export const STATUS_SPIN_MS: Record<StatusSpin, number> = { fast: ARC_LOADER_TURN_MS, slow: 2400 };

// How many of a workspace's latest chats show their provider under its source tile.
export const PROVIDER_STACK_CHATS = 3;
