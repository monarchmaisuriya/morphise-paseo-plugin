import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Artifact, CleanItemResult } from "../../shared/machine-cleaner/cleanup";
import { scheduleDue, scheduledKind, ScheduleRunSchema, type ScheduleCadence, type ScheduleKind, type ScheduleRun } from "../../shared/machine-cleaner/schedule";
import type { CleanerPaseo, ScanOptions } from "./options";

// The daemon side of scheduled cleanup. A run scans, keeps only the items whose kind the person allowed and that the
// scan rated safe (`scheduledKind`), and removes them through the same one-at-a-time cleanup the screen uses, which
// re-checks each item first. Its attempt is written before any work starts, so a crash costs one run, never repeats it.

export interface ScheduleDeps {
  /** The cadence and allowed kinds, or null while settings cannot be read (nothing runs then). */
  read(): Promise<{ cadence: ScheduleCadence; kinds: ScheduleKind[]; options: ScanOptions } | null>;
  /** Paseo's API, or null before any app has connected; scans and cleanup need it to see which folders are in use. */
  paseo(): CleanerPaseo | null;
  scan(paseo: CleanerPaseo, options: ScanOptions): Promise<Artifact[]>;
  clean(item: Artifact, paseo: CleanerPaseo): Promise<CleanItemResult>;
  file: string;
  now(): number;
}

export async function readLastRun(file: string): Promise<ScheduleRun | null> {
  try {
    return ScheduleRunSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return null;
  }
}

async function writeRun(file: string, run: ScheduleRun) {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  await writeFile(temporary, JSON.stringify(run));
  await rename(temporary, file);
}

export function createCleanupSchedule(deps: ScheduleDeps) {
  let active: Promise<ScheduleRun | null> | null = null;

  const run = async (force: boolean): Promise<ScheduleRun | null> => {
    const config = await deps.read();
    if (!config || config.kinds.length === 0) return null;
    const last = await readLastRun(deps.file);
    if (!force && !scheduleDue({ cadence: config.cadence, kinds: config.kinds, lastAttemptAt: last?.attemptedAt ?? null, now: deps.now() })) return null;
    const paseo = deps.paseo();
    // Without Paseo the scan cannot tell which folders are in use; wait for an app to connect instead of guessing.
    if (!paseo) return null;
    const record: ScheduleRun = { attemptedAt: deps.now(), finishedAt: null, removed: 0, skipped: 0, freedBytes: 0, error: null, notes: [] };
    await writeRun(deps.file, record);
    try {
      const allowed = new Set(config.kinds);
      const items = (await deps.scan(paseo, config.options)).filter((item) => {
        const kind = scheduledKind(item);
        return kind !== null && allowed.has(kind);
      });
      for (const item of items) {
        // Settings can change mid-run; a kind taken away stops being removed at once.
        const current = await deps.read();
        const kind = scheduledKind(item);
        if (!current || !kind || !current.kinds.includes(kind)) break;
        const result = await deps.clean(item, paseo);
        if (result.ok) {
          record.removed += 1;
          record.freedBytes += result.bytes;
        } else {
          record.skipped += 1;
          if (record.notes.length < 20) record.notes.push(`${item.title}: ${result.message ?? "skipped"}`);
        }
      }
    } catch (error) {
      record.error = error instanceof Error ? error.message : String(error);
    }
    record.finishedAt = deps.now();
    await writeRun(deps.file, record);
    return record;
  };

  return {
    /** Runs when due. One run at a time; a second call while one runs waits for it. */
    tick: () => (active ??= run(false).finally(() => { active = null; })),
    /** Runs now, whatever the cadence, still only for the allowed kinds. */
    runNow: () => (active ??= run(true).finally(() => { active = null; })),
    running: () => active !== null,
  };
}

export const scheduleFile = (home: string) => join(home, "plugin-data", "morphise", "machine-cleaner", "schedule.json");
