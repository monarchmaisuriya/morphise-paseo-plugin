import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerDailyProviderChecks } from "./provider-updates";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

it("makes no default-off request and releases both timer and settings observation on shutdown", async () => {
  vi.useFakeTimers();
  const check = vi.fn(async () => ({ providers: [] })), unsubscribe = vi.fn();
  let enabled = false, changed: (() => void) | undefined;
  const server = { registerSettings: () => ({ read: async () => ({ status: "ready", values: { daily: enabled } }), subscribe: (listener: () => void) => { changed = listener; return unsubscribe; } }), handle: () => {} } as unknown as PluginServerContext;
  try {
    const stop = registerDailyProviderChecks(server, check);
    await vi.advanceTimersByTimeAsync(3600000);
    expect(check).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    stop();
    enabled = true;
    changed?.();
    await vi.advanceTimersByTimeAsync(86400000);
    expect(check).not.toHaveBeenCalled();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});

it("persists scheduled admission and result in a real local cache and reads it without a new check", async () => {
  const home = process.env.PASEO_HOME;
  process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-provider-daily-"));
  const check = vi.fn(async () => ({ checkedAt: "synthetic", providers: [] }));
  let read!: () => Promise<{ attemptedAt: number | null; result: string | null }>;
  const server = { registerSettings: () => ({ read: async () => ({ status: "ready", values: { daily: true } }), subscribe: () => () => {} }), handle: (_contract: unknown, handler: typeof read) => { read = handler; } } as unknown as PluginServerContext;
  const stop = registerDailyProviderChecks(server, check);
  try {
    await vi.waitFor(async () => expect((await read()).result).toBe('{"checkedAt":"synthetic","providers":[]}'));
    const saved = JSON.parse(await readFile(join(process.env.PASEO_HOME, "plugin-cache", "morphise", "provider-checks.json"), "utf8"));
    expect(saved.attemptedAt).toBeGreaterThan(0);
    expect(saved.result).toEqual({ checkedAt: "synthetic", providers: [] });
    await read();
    expect(check).toHaveBeenCalledOnce();
  } finally { stop(); if (home === undefined) delete process.env.PASEO_HOME; else process.env.PASEO_HOME = home; }
});
