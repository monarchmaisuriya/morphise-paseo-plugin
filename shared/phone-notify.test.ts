import { describe, expect, it } from "vitest";
import { BODY_LIMIT, pushBody, pushTokens } from "./phone-notify";

const now = Date.parse("2026-12-19T00:00:00Z");
const phone = (token: string, extra: Record<string, unknown> = {}) => ({ token, expiresAt: "2026-12-20T00:00:00Z", ...extra });

describe("phone notification tokens", () => {
  it("keeps unexpired phones and drops expired ones, broken entries and a broken file", () => {
    const file = { subscriptions: [phone("a"), phone("b", { expiresAt: "2026-12-18T00:00:00Z" }), { token: 5 }, phone("  ")] };
    expect(pushTokens(file, "finished", now)).toEqual(["a"]);
    expect(pushTokens("not json", "finished", now)).toEqual([]);
  });

  it("follows each phone's own notification choices, except for the test", () => {
    const off = phone("off", { preferences: { enabled: false } });
    const noFinished = phone("no-finished", { preferences: { enabled: true, events: { agentFinished: false } } });
    const file = { subscriptions: [off, noFinished] };
    expect(pushTokens(file, "finished", now)).toEqual([]);
    expect(pushTokens(file, "permission", now)).toEqual(["no-finished"]);
    expect(pushTokens(file, "test", now)).toEqual(["no-finished"]);
  });
});

describe("phone notification body", () => {
  it("puts the text on one line and cuts it to the limit", () => {
    expect(pushBody("  Done.\n\nAll   tests pass. ")).toBe("Done. All tests pass.");
    const long = pushBody("x".repeat(500));
    expect(long.length).toBe(BODY_LIMIT);
    expect(long.endsWith("…")).toBe(true);
  });
});
