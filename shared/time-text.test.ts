import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatDue, formatDuration, formatElapsed } from "./time-text";

const zone = process.env.TZ;
beforeAll(() => void (process.env.TZ = "Europe/London"));
afterAll(() => void (process.env.TZ = zone));

const now = new Date("2026-11-11T14:30:00Z"); // Wednesday 14:30 in London

describe("formatElapsed", () => {
  it("shows how long a workspace has been in its status, in the largest whole unit", () => {
    expect(formatElapsed("2026-11-11T14:29:40Z", now)).toBe("now");
    expect(formatElapsed("2026-11-11T14:05:00Z", now)).toBe("25m");
    expect(formatElapsed("2026-11-11T11:30:00Z", now)).toBe("3h");
    expect(formatElapsed("2026-11-08T14:30:00Z", now)).toBe("3d");
  });

  it("shows nothing without a start time", () => {
    expect(formatElapsed(null, now)).toBeNull();
  });
});

describe("formatDue", () => {
  const due = (at: string) => ({ at, setAt: "2026-11-11T14:00:00.000Z" });

  it("counts down to a reminder today, then names the day or date", () => {
    expect(formatDue(due("2026-11-11T14:55:00Z"), now)).toBe("in 25m");
    expect(formatDue(due("2026-11-11T17:05:00Z"), now)).toBe("in 2h 35m");
    expect(formatDue(due("2026-11-12T09:00:00Z"), now)).toBe("Thu 09:00");
    expect(formatDue(due("2026-11-30T09:00:00Z"), now)).toBe("30 Nov 09:00");
  });

  it("says how long ago a reminder became due", () => {
    expect(formatDue(due("2026-11-11T14:30:00Z"), now)).toBe("due now");
    expect(formatDue(due("2026-11-11T14:20:00Z"), now)).toBe("due 10m ago");
    expect(formatDue(due("2026-11-11T11:30:00Z"), now)).toBe("due 3h ago");
  });
});

describe("formatDuration", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  it("keeps the second unit and never goes negative", () => {
    expect(formatDuration("2026-12-11T12:00:30Z", now)).toBe("now");
    expect(formatDuration("2026-12-11T11:48:00Z", now)).toBe("12m");
    expect(formatDuration("2026-12-11T10:05:00Z", now)).toBe("1h 55m");
    expect(formatDuration("2026-12-11T10:00:00Z", now)).toBe("2h");
    expect(formatDuration("2026-12-08T08:00:00Z", now)).toBe("3d 4h");
    expect(formatDuration("2026-12-09T12:00:00Z", now)).toBe("2d");
    expect(formatDuration(null, now)).toBeNull();
    expect(formatDuration("not a date", now)).toBeNull();
  });
});
