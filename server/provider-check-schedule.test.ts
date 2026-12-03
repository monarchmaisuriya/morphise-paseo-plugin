import { expect, it } from "vitest";
import { createProviderCheckSchedule, type ProviderCheckRecord } from "./provider-check-schedule";

it("does nothing while off and admits only one persisted attempt per day including restart", async () => {
  let enabled = false, now = 1000, calls = 0, saved: ProviderCheckRecord | null = null;
  const deps = { enabled: async () => enabled, now: () => now, read: async () => saved, write: async (record: ProviderCheckRecord) => { saved = record; }, check: async () => { calls++; return { providers: [] }; } };
  const schedule = createProviderCheckSchedule(deps);
  await schedule.tick(); expect(calls).toBe(0); expect(saved).toBeNull();
  enabled = true;
  await Promise.all([schedule.tick(), schedule.tick()]); expect(calls).toBe(1);
  await createProviderCheckSchedule(deps).tick(); expect(calls).toBe(1);
  now += 86400000;
  await schedule.tick(); expect(calls).toBe(2);
});

it("does not send if admission persistence fails", async () => {
  let calls = 0;
  const schedule = createProviderCheckSchedule({ enabled: async () => true, now: () => 1000, read: async () => null, write: async () => { throw Error("disk unavailable"); }, check: async () => { calls++; } });
  await expect(schedule.tick()).rejects.toThrow("disk unavailable");
  expect(calls).toBe(0);
});

it("rechecks consent after admission and consumes failed attempts instead of retrying", async () => {
  let enabled = true, calls = 0, saved: ProviderCheckRecord | null = null;
  const schedule = createProviderCheckSchedule({ enabled: async () => enabled, now: () => 1000, read: async () => saved, write: async (record) => { saved = record; enabled = false; }, check: async () => { calls++; } });
  await schedule.tick();
  expect(calls).toBe(0);
  expect(saved).toEqual({ attemptedAt: 1000 });
  const failed = createProviderCheckSchedule({ enabled: async () => true, now: () => 2000, read: async () => saved, write: async (record) => { saved = record; }, check: async () => { calls++; throw Error("offline"); } });
  await failed.tick();
  expect(calls).toBe(0);
});

it("does not repeat an admitted failed network attempt on the next tick", async () => {
  let saved: ProviderCheckRecord | null = null, calls = 0;
  const schedule = createProviderCheckSchedule({ enabled: async () => true, now: () => 1000, read: async () => saved, write: async (record) => { saved = record; }, check: async () => { calls++; throw Error("offline"); } });
  await expect(schedule.tick()).rejects.toThrow("offline");
  await schedule.tick();
  expect(calls).toBe(1);
});
