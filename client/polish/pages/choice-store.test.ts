import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { choiceDigest, forgetChoices, loadChoices, saveChoices } from "./choice-store";

const records = new Map<string, string>();
const scope = "host/workspace/agent/secret-name";
beforeEach(() => {
  records.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("keeps only numeric choices under an opaque, isolated identifier and can forget them", () => {
  expect(loadChoices(scope)).toBeNull();
  expect(records.size).toBe(0);
  saveChoices(scope, [0, 2.5, 1]);
  expect(loadChoices(scope)).toEqual([0, 2.5, 1]);
  expect(JSON.stringify([...records])).not.toContain("secret-name");
  expect(choiceDigest("a")).not.toEqual(choiceDigest("b"));
  expect(loadChoices(scope + "2")).toBeNull();
  saveChoices(scope + "2", [4]);
  saveChoices(scope, [5]);
  forgetChoices(scope);
  expect(loadChoices(scope)).toBeNull();
  expect(loadChoices(scope + "2")).toEqual([4]);
});

it("bounds history and expires stale choices after 30 days without refreshing on read", () => {
  vi.useFakeTimers();
  const day = 86400000;
  for (let n = 0; n <= 100; n++) saveChoices(String(n), [n]);
  expect(loadChoices("0")).toBeNull();
  vi.advanceTimersByTime(29 * day);
  expect(loadChoices("100")).toEqual([100]);
  vi.advanceTimersByTime(day);
  expect(loadChoices("100")).toBeNull();
});

it("rejects invalid choices, handles stale formats and reports blocked storage", () => {
  for (const bad of [[], [Infinity], [NaN], ["private"], Array(35).fill(0)]) {
    expect(() => saveChoices(scope, bad as number[])).toThrow();
  }
  expect(() => saveChoices("", [1])).toThrow();
  saveChoices(scope, [5]);
  const key = [...records.keys()][0]!;
  records.set(key, "not json");
  expect(loadChoices(scope)).toBeNull();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw Error("full"); } });
  expect(() => saveChoices(scope, [1])).toThrow("full");
});
