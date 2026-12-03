export const PROVIDER_CHECK_DAY_MS = 86400000;
export interface ProviderCheckRecord { attemptedAt: number; result?: unknown }

/** Persist admission before outbound work: a crash may consume a day, never silently replay it. */
export function createProviderCheckSchedule(deps: { enabled(): Promise<boolean>; read(): Promise<ProviderCheckRecord | null>; write(record: ProviderCheckRecord): Promise<void>; check(): Promise<unknown>; now(): number }) {
  let active: Promise<void> | null = null;
  return {
    tick(): Promise<void> {
      if (active) return active;
      const operation = (async () => {
        if (!await deps.enabled()) return;
        const before = await deps.read(), now = deps.now();
        if (before && now - before.attemptedAt < PROVIDER_CHECK_DAY_MS) return;
        await deps.write({ attemptedAt: now });
        if (!await deps.enabled()) return;
        const result = await deps.check();
        await deps.write({ attemptedAt: now, result });
      })();
      active = operation.finally(() => { active = null; });
      return active;
    },
  };
}
