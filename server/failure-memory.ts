/**
 * Which keys (hosts, owners) failed within the last `forMs`, so they are not asked again on every render. Expired
 * entries are dropped whenever a new failure is noted, so keys that keep failing never pile up past one window.
 */
export function createFailureMemory(now: () => number, forMs: number) {
  const failedAt = new Map<string, number>();
  return {
    recent(key: string): boolean {
      const at = failedAt.get(key);
      return at !== undefined && now() - at < forMs;
    },
    note(key: string): void {
      const at = now();
      for (const [other, when] of failedAt) if (at - when >= forMs) failedAt.delete(other);
      failedAt.set(key, at);
    },
    clear(key: string): void {
      failedAt.delete(key);
    },
    get size(): number {
      return failedAt.size;
    },
  };
}
