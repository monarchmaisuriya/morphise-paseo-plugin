import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import type { Artifact } from "./cleanup";

// Scheduled cleanup: on a cadence, the daemon scans and removes only the kinds of item the person allowed. It runs with
// no one watching, so it only ever touches items that cannot hold work: rotated daemon logs, old config backups,
// abandoned plugin install folders, empty worktree folders, and developer caches the tool can rebuild. Worktrees with
// files, broken workspaces, branches, plugin copies and large files are never scheduled; they keep needing a person.

export const SCHEDULE_KINDS = ["logs", "caches", "empty-worktrees"] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

export const SCHEDULE_KIND_LABEL: Record<ScheduleKind, { title: string; detail: string }> = {
  logs: { title: "Old logs and backups", detail: "Rotated daemon logs, old config backups and abandoned plugin installs" },
  caches: { title: "Developer caches", detail: "Package-manager and build caches each tool rebuilds on demand" },
  "empty-worktrees": { title: "Empty worktree folders", detail: "Worktree folders with nothing in them that no workspace uses" },
};

export const SCHEDULE_CADENCES = ["off", "daily", "weekly"] as const;
export type ScheduleCadence = (typeof SCHEDULE_CADENCES)[number];
export const CADENCE_MS: Record<Exclude<ScheduleCadence, "off">, number> = { daily: 86_400_000, weekly: 7 * 86_400_000 };

/**
 * The scheduled kind an item belongs to, or null when no schedule may remove it. Only items the scan rated safe are
 * scheduled, so anything with uncommitted work, unmerged commits or unknown state stays out, and each cache must be one
 * the scan rated safe to rebuild (Xcode archives, Maven and NuGet are rated review and stay out).
 */
export function scheduledKind(item: Pick<Artifact, "kind" | "risk">): ScheduleKind | null {
  if (item.risk !== "safe") return null;
  if (item.kind === "log" || item.kind === "backup" || item.kind === "staging") return "logs";
  if (item.kind === "cache") return "caches";
  if (item.kind === "directory") return "empty-worktrees";
  return null;
}

/** Whether a run is due: never when off or nothing is allowed; otherwise once the cadence has passed since the last attempt. */
export function scheduleDue(input: { cadence: ScheduleCadence; kinds: readonly ScheduleKind[]; lastAttemptAt: number | null; now: number }): boolean {
  if (input.cadence === "off" || input.kinds.length === 0) return false;
  return input.lastAttemptAt === null || input.now - input.lastAttemptAt >= CADENCE_MS[input.cadence];
}

export const ScheduleRunSchema = z.object({
  attemptedAt: z.number(),
  finishedAt: z.number().nullable(),
  removed: z.number(),
  skipped: z.number(),
  freedBytes: z.number(),
  error: z.string().nullable(),
  /** Each skipped item's title and reason, at most 20. */
  notes: z.array(z.string()).max(20),
});
export type ScheduleRun = z.infer<typeof ScheduleRunSchema>;

export const scheduleStatusRpc = defineRpc({
  name: "machine-cleaner.schedule.status",
  input: z.object({}),
  output: z.object({ last: ScheduleRunSchema.nullable(), nextAt: z.number().nullable(), running: z.boolean() }),
});

export const scheduleRunNowRpc = defineRpc({
  name: "machine-cleaner.schedule.run",
  input: z.object({}),
  output: ScheduleRunSchema,
});
