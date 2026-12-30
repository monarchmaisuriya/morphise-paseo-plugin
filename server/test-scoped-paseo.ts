// Test only. The Paseo API a call receives, as Paseo 0.23 scopes it: usable until the handler
// returns, and refusing every use after that.
export function callScoped<T extends object>(api: T): { api: T; end(): void } {
  let ended = false;
  const wrap = (value: unknown, owner?: unknown): unknown => {
    if (typeof value === "function") {
      return (...args: unknown[]) => {
        if (ended) throw new Error("Caller-scoped context.paseo cannot be used after its handler returned");
        return wrap(Reflect.apply(value, owner, args));
      };
    }
    if (value === null || typeof value !== "object" || value instanceof Promise || Array.isArray(value)) return value;
    return new Proxy(value, { get: (target, key) => wrap(Reflect.get(target, key), target) });
  };
  return { api: wrap(api) as T, end: () => void (ended = true) };
}

/** Runs one call the way Paseo 0.23 does: the API it receives stops working as soon as it returns. */
export async function asCall<T>(api: object, run: (context: { paseo: any }) => T | Promise<T>): Promise<Awaited<T>> {
  const scoped = callScoped(api);
  try { return await run({ paseo: scoped.api }); } finally { scoped.end(); }
}
