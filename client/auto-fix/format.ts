// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PrSnapshot, WatchState } from "../../shared/auto-fix/types";
export const statusHint = (state: WatchState | null) => !state?.enabled ? "off" : state.status === "idle" ? "watching" : state.status;
export function checkSummary(snapshot: PrSnapshot | null): string {
  if (!snapshot) return "Not checked yet";
  if (!snapshot.checks.length) return "No checks on this commit";
  let failed = 0, pending = 0, passed = 0;
  for (const c of snapshot.checks) {
    if (c.status !== "completed") pending++;
    else if (["failure", "timed_out", "cancelled", "action_required"].includes(c.conclusion ?? "")) failed++;
    else passed++;
  }
  return [`${failed} failed`, `${pending} pending`, `${passed} passed`].join(", ");
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return "never";
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (Number.isNaN(seconds)) return "unknown";
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
