import { describe, expect, it } from "vitest";
import { createFailureMemory } from "./failure-memory";

describe("remembered failures", () => {
  it("holds a failure for its window, then lets the key be asked again", () => {
    let clock = 0;
    const failures = createFailureMemory(() => clock, 100);
    failures.note("a.example");
    clock = 99;
    expect(failures.recent("a.example")).toBe(true);
    clock = 100;
    expect(failures.recent("a.example")).toBe(false);
  });

  it("drops expired failures when a new one is noted, so failing keys do not pile up", () => {
    let clock = 0;
    const failures = createFailureMemory(() => clock, 100);
    for (let index = 0; index < 50; index++) failures.note(`host-${index}.example`);
    clock = 150;
    failures.note("late.example");
    expect(failures.size).toBe(1);
  });

  it("forgets a key that later succeeds", () => {
    const failures = createFailureMemory(() => 0, 100);
    failures.note("a.example");
    failures.clear("a.example");
    expect(failures.recent("a.example")).toBe(false);
  });
});
