// Adapted from Machine Cleaner by dutchakdev (MIT, v1.2.0, commit 62f34eded9088a0869cd40b2e1889606605e3329); see NOTICE.md.
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { SCHEDULE_CADENCES, SCHEDULE_KINDS } from "./schedule";

/**
 * Scoped to the host: thresholds describe the machine being cleaned, not the app that happens to
 * be open. Any client on the host sees the same values.
 */
export const cleanerSettingsSchema = z.object({
  /** Rotated daemon logs older than this are offered for removal. */
  logDays: z.number().int().min(1).max(90).default(3),
  /** `config.json.bak*` copies older than this are offered for removal. */
  backupDays: z.number().int().min(1).max(365).default(7),
  /** Worktrees touched more recently than this are left alone even when unreferenced. */
  worktreeGraceMinutes: z.number().int().min(0).max(1440).default(15),
  /** Read `plugins/` and compare it with the registered plugin list. */
  scanPluginLeftovers: z.boolean().default(true),
  /** Deep scans measure package-manager and build caches. */
  scanCaches: z.boolean().default(true),
  scanInstallers: z.boolean().default(false),
  /** Deep scans look for individual files at least this large. */
  largeFileThresholdMB: z.number().int().min(50).max(102_400).default(500),
  /** Comma- or newline-separated roots for the large-file walk. `~` is expanded. */
  largeFileRoots: z.string().default("~/Downloads, ~/Desktop"),
  /** Comma- or newline-separated paths that no scan or cleanup may touch. */
  excludedPaths: z.string().default(""),
  /** Scheduled cleanup: how often the daemon removes the allowed kinds on its own. Off by default. */
  scheduleCadence: z.enum(SCHEDULE_CADENCES).default("off"),
  /** What a scheduled cleanup may remove. Nothing until chosen. */
  scheduleKinds: z.array(z.enum(SCHEDULE_KINDS)).default([]),
});

export const cleanerSettings = defineSettings({
  id: "machine-cleaner",
  scope: "host",
  version: 1,
  schema: cleanerSettingsSchema,
});

export type CleanerSettings = z.output<typeof cleanerSettingsSchema>;
export const DEFAULT_CLEANER_SETTINGS: CleanerSettings = cleanerSettingsSchema.parse({});
