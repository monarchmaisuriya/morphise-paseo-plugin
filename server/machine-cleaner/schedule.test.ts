import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Artifact, CleanItemResult } from "../../shared/machine-cleaner/cleanup";
import { scheduleDue, scheduledKind, type ScheduleKind } from "../../shared/machine-cleaner/schedule";
import { DEFAULT_SCAN_OPTIONS } from "./options";
import { createCleanupSchedule, readLastRun } from "./schedule";

const item = (id: string, kind: Artifact["kind"], risk: Artifact["risk"]): Artifact => ({
  id, kind, title: id, detail: "", path: `/tmp/${id}`, bytes: 10, bytesKnown: true, updatedAt: null, facts: [], risk, selected: false, meta: {},
});

describe("what a schedule may remove", () => {
  it("allows only safe logs, backups, install staging, caches and empty worktree folders", () => {
    expect(scheduledKind(item("a", "log", "safe"))).toBe("logs");
    expect(scheduledKind(item("b", "backup", "safe"))).toBe("logs");
    expect(scheduledKind(item("c", "staging", "safe"))).toBe("logs");
    expect(scheduledKind(item("d", "cache", "safe"))).toBe("caches");
    expect(scheduledKind(item("e", "directory", "safe"))).toBe("empty-worktrees");
  });

  it("never schedules worktrees, workspaces, branches, plugins, large files, or anything not rated safe", () => {
    for (const kind of ["worktree", "workspace", "branch", "plugin", "plugin-data", "large-file"] as const) {
      expect(scheduledKind(item(kind, kind, "safe"))).toBeNull();
    }
    expect(scheduledKind(item("cache", "cache", "review"))).toBeNull();
    expect(scheduledKind(item("folder", "directory", "review"))).toBeNull();
    expect(scheduledKind(item("log", "log", "destructive"))).toBeNull();
  });

  it("is due only when on, with kinds, and the cadence has passed", () => {
    const day = 86_400_000;
    expect(scheduleDue({ cadence: "off", kinds: ["logs"], lastAttemptAt: null, now: day })).toBe(false);
    expect(scheduleDue({ cadence: "daily", kinds: [], lastAttemptAt: null, now: day })).toBe(false);
    expect(scheduleDue({ cadence: "daily", kinds: ["logs"], lastAttemptAt: null, now: day })).toBe(true);
    expect(scheduleDue({ cadence: "daily", kinds: ["logs"], lastAttemptAt: 0, now: day - 1 })).toBe(false);
    expect(scheduleDue({ cadence: "weekly", kinds: ["logs"], lastAttemptAt: 0, now: 6 * day })).toBe(false);
    expect(scheduleDue({ cadence: "weekly", kinds: ["logs"], lastAttemptAt: 0, now: 7 * day })).toBe(true);
  });
});

describe("a scheduled run", () => {
  const folders: string[] = [];
  afterEach(async () => { await Promise.all(folders.splice(0).map((path) => rm(path, { recursive: true, force: true }))); });

  async function setup(options: { kinds: ScheduleKind[]; cadence?: "daily" | "weekly"; paseo?: boolean; found: Artifact[]; fail?: string[]; now?: () => number; changeKindsAfterFirst?: ScheduleKind[] }) {
    const folder = await mkdtemp(join(tmpdir(), "morphise-schedule-"));
    folders.push(folder);
    let kinds = options.kinds;
    const cleaned: string[] = [];
    const schedule = createCleanupSchedule({
      read: async () => ({ cadence: options.cadence ?? "daily", kinds, options: DEFAULT_SCAN_OPTIONS }),
      paseo: () => (options.paseo === false ? null : ({} as never)),
      scan: async () => options.found,
      clean: async (target): Promise<CleanItemResult> => {
        cleaned.push(target.id);
        if (options.changeKindsAfterFirst) kinds = options.changeKindsAfterFirst;
        return options.fail?.includes(target.id)
          ? { id: target.id, ok: false, bytes: 0, trashed: false, message: "changed since the scan" }
          : { id: target.id, ok: true, bytes: 10, trashed: false, message: null };
      },
      file: join(folder, "schedule.json"),
      now: options.now ?? (() => 1_000),
    });
    return { schedule, cleaned, file: join(folder, "schedule.json") };
  }

  const found = [item("old-log", "log", "safe"), item("npm", "cache", "safe"), item("xcode-archives", "cache", "review"), item("wt", "worktree", "safe"), item("big", "large-file", "destructive"), item("empty", "directory", "safe")];

  it("removes only the allowed kinds of safe item and records the run", async () => {
    const { schedule, cleaned, file } = await setup({ kinds: ["logs", "empty-worktrees"], found, fail: ["empty"] });
    const run = await schedule.tick();
    expect(cleaned).toEqual(["old-log", "empty"]);
    expect(run).toMatchObject({ removed: 1, skipped: 1, freedBytes: 10, error: null, notes: ["empty: changed since the scan"] });
    expect(await readLastRun(file)).toMatchObject({ removed: 1, skipped: 1 });
  });

  it("does nothing until it is due again, and waits for Paseo before its first scan", async () => {
    let now = 1_000;
    const { schedule, cleaned } = await setup({ kinds: ["caches"], found, now: () => now });
    await schedule.tick();
    expect(cleaned).toEqual(["npm"]);
    now += 86_400_000 - 1;
    expect(await schedule.tick()).toBeNull();
    expect(cleaned).toEqual(["npm"]);
    const waiting = await setup({ kinds: ["caches"], found, paseo: false });
    expect(await waiting.schedule.tick()).toBeNull();
    expect(waiting.cleaned).toEqual([]);
  });

  it("stops removing a kind the moment it is no longer allowed", async () => {
    const { schedule, cleaned } = await setup({ kinds: ["logs", "caches"], found, changeKindsAfterFirst: [] });
    await schedule.tick();
    expect(cleaned).toEqual(["old-log"]);
  });

  it("writes its attempt before removing anything, so a crash is not replayed", async () => {
    const folder = await mkdtemp(join(tmpdir(), "morphise-schedule-"));
    folders.push(folder);
    const file = join(folder, "schedule.json");
    let seenBeforeClean: string | null = null;
    const schedule = createCleanupSchedule({
      read: async () => ({ cadence: "daily", kinds: ["logs"], options: DEFAULT_SCAN_OPTIONS }),
      paseo: () => ({} as never),
      scan: async () => [item("old-log", "log", "safe")],
      clean: async (target) => { seenBeforeClean = await readFile(file, "utf8"); return { id: target.id, ok: true, bytes: 1, trashed: false, message: null }; },
      file,
      now: () => 5,
    });
    await schedule.tick();
    expect(JSON.parse(seenBeforeClean!)).toMatchObject({ attemptedAt: 5, finishedAt: null });
  });

  it("Run now ignores the cadence but still only removes allowed kinds", async () => {
    const { schedule, cleaned } = await setup({ kinds: ["caches"], found, now: () => 1_000 });
    await schedule.tick();
    await schedule.runNow();
    expect(cleaned).toEqual(["npm", "npm"]);
    const none = await setup({ kinds: [], found });
    expect(await none.schedule.runNow()).toBeNull();
    expect(none.cleaned).toEqual([]);
  });
});
