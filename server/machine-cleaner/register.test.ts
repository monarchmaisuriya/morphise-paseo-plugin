import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { afterEach, beforeEach, expect, it } from "vitest";
import { DEFAULT_CLEANER_SETTINGS } from "../../shared/machine-cleaner/settings";
import type { CleanItemResult, ScanResult } from "../../shared/machine-cleaner/cleanup";
import { registerMachineCleanerServer } from "./register";
import { asCall } from "../test-scoped-paseo";

// The daemon side as Morphise registers it: a scan and a cleanup through its RPC handlers, in a throwaway Paseo home.
const KEYS = ["PASEO_HOME", "HOME", "USERPROFILE", "XDG_DATA_HOME"] as const;
const saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {};
let base = "", home = "", stop: () => void = () => {};
const handlers = new Map<string, (input: unknown, context: unknown) => Promise<unknown>>();
const paseo = {
  workspaces: { list: async () => ({ entries: [] }), ref: () => ({ archive: async () => ({ error: null }) }) },
  agents: { list: async () => ({ entries: [] }) },
};
const call = <T>(name: string, input: unknown) => asCall(paseo, (context) => handlers.get(name)!(input, context)) as Promise<T>;

beforeEach(async () => {
  for (const key of KEYS) saved[key] = process.env[key];
  base = await mkdtemp(join(tmpdir(), "morphise-cleaner-"));
  home = join(base, "paseo");
  await mkdir(join(home, "worktrees"), { recursive: true });
  await mkdir(join(base, "home"));
  process.env.PASEO_HOME = home;
  process.env.HOME = join(base, "home");
  process.env.USERPROFILE = join(base, "home");
  process.env.XDG_DATA_HOME = join(base, "home", ".local", "share");
  handlers.clear();
  stop = registerMachineCleanerServer({
    paseo,
    registerSettings: () => ({ read: async () => ({ status: "ready", values: { ...DEFAULT_CLEANER_SETTINGS, largeFileRoots: "", scanCaches: false } }), subscribe: () => () => {} }),
    handle: (contract: { name: string }, handler: (input: unknown, context: unknown) => Promise<unknown>) => { handlers.set(contract.name, handler); },
  } as unknown as PluginServerContext) as () => void;
});

afterEach(async () => {
  stop();
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  await rm(base, { recursive: true, force: true });
});

it("registers its RPCs under Morphise's machine-cleaner names", () => {
  expect([...handlers.keys()].sort()).toEqual(["machine-cleaner.caches", "machine-cleaner.cancel", "machine-cleaner.cleanitem", "machine-cleaner.disk", "machine-cleaner.inspect", "machine-cleaner.largefiles", "machine-cleaner.measure", "machine-cleaner.scan", "machine-cleaner.schedule.run", "machine-cleaner.schedule.status"]);
});

it("finds an orphaned worktree folder and an old rotated log, and removes only the item asked for", async () => {
  const orphan = join(home, "worktrees", "repo", "gone-branch");
  await mkdir(orphan, { recursive: true });
  await writeFile(join(orphan, "file.txt"), "left behind\n");
  const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await utimes(orphan, old, old);
  const log = join(home, "20261101-1200-00-daemon.log");
  await writeFile(log, "old log\n");
  await utimes(log, old, old);

  const scan = await call<ScanResult>("machine-cleaner.scan", { token: "t1" });
  const items = scan.groups.flatMap((group) => group.items);
  const logItem = items.find((item) => item.path === log);
  expect(logItem, JSON.stringify(items.map((item) => item.path))).toBeTruthy();
  expect(items.some((item) => item.path === orphan)).toBe(true);

  const result = await call<CleanItemResult>("machine-cleaner.cleanitem", { token: "t1", id: logItem!.id, expectedRisk: logItem!.risk });
  expect(result.ok).toBe(true);
  expect(existsSync(log)).toBe(false);
  expect(existsSync(join(orphan, "file.txt"))).toBe(true);
});

it("refuses a cleanup from a scan it does not know", async () => {
  const result = await call<CleanItemResult>("machine-cleaner.cleanitem", { token: "never-scanned", id: "x", expectedRisk: "safe" });
  expect(result).toMatchObject({ ok: false, message: "Scan expired; rescan before cleaning." });
});

it("a scheduled run removes an old log on its own, through the same checked cleanup, once allowed", async () => {
  stop();
  handlers.clear();
  const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const log = join(home, "20261101-1200-00-daemon.log");
  await writeFile(log, "old log\n");
  await utimes(log, old, old);
  const keep = join(home, "worktrees", "repo", "kept");
  await mkdir(keep, { recursive: true });
  await writeFile(join(keep, "work.txt"), "work\n");
  await utimes(keep, old, old);
  stop = registerMachineCleanerServer({
    paseo,
    registerSettings: () => ({ read: async () => ({ status: "ready", values: { ...DEFAULT_CLEANER_SETTINGS, largeFileRoots: "", scanCaches: false, scheduleCadence: "daily", scheduleKinds: ["logs", "empty-worktrees"] } }), subscribe: () => () => {} }),
    handle: (contract: { name: string }, handler: (input: unknown, context: unknown) => Promise<unknown>) => { handlers.set(contract.name, handler); },
  } as unknown as PluginServerContext) as () => void;
  const run = await call<{ removed: number; error: string | null }>("machine-cleaner.schedule.run", {});
  expect(run.error).toBeNull();
  expect(existsSync(log)).toBe(false);
  expect(existsSync(join(keep, "work.txt"))).toBe(true);
  const status = await call<{ last: { removed: number } | null; nextAt: number | null }>("machine-cleaner.schedule.status", {});
  expect(status.last?.removed).toBe(run.removed);
  expect(status.nextAt).toBeGreaterThan(Date.now());
});
