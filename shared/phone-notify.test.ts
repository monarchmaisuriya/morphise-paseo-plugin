import { describe, expect, it } from "vitest";
import { BODY_LIMIT, hiddenPush, pushBody, pushesFor, pushPhones, type PushReason } from "./phone-notify";

const now = Date.parse("2026-12-19T00:00:00Z");
const owner = { version: 1, accountId: "owner", sessionId: "s", permissionCeiling: null, scope: null, sessionExpiresAt: null };
const phone = (token: string, extra: Record<string, unknown> = {}) => ({ token, expiresAt: "2026-12-20T00:00:00Z", auth: owner, ...extra });
const pushTokens = (file: unknown, reason: PushReason | "test", at: number, readers = ["owner"]) => pushPhones(file, reason, at, new Set(readers)).map(({ token }) => token);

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

describe("who a push may reach", () => {
  const file = (auth: unknown) => ({ subscriptions: [phone("p", { auth })] });
  it("reaches a login that sees the whole host, also one held to reading it", () => {
    expect(pushTokens(file(owner), "finished", now)).toEqual(["p"]);
    expect(pushTokens(file({ ...owner, permissionCeiling: ["workspace.read"], sessionExpiresAt: "2026-12-19T01:00:00Z" }), "finished", now)).toEqual(["p"]);
  });

  it.each([
    ["is held to some projects", { ...owner, scope: { projects: ["a"] } }],
    ["may not read workspaces", { ...owner, permissionCeiling: ["hub.execute"] }],
    ["has ended", { ...owner, sessionExpiresAt: "2026-12-18T00:00:00Z" }],
    ["belongs to an account that lost access", { ...owner, accountId: "former" }],
    ["was not recorded", null],
    ["was recorded in a newer form", { ...owner, version: 2 }],
    ["does not say whether it is limited", { ...owner, scope: undefined }],
  ])("skips a phone whose login %s, for the test push too", (_why, auth) => {
    expect(pushTokens(file(auth), "finished", now)).toEqual([]);
    expect(pushTokens(file(auth), "test", now)).toEqual([]);
  });

  it("sends a phone with previews hidden nothing the agent or its owner wrote", () => {
    expect(pushPhones({ subscriptions: [phone("p", { preferences: { hidePreviews: true } })] }, "finished", now, new Set(["owner"]))).toEqual([{ token: "p", hidePreviews: true }]);
    const push = { title: "Merge with Acme", body: "The secret plan", data: { agentId: "a1", workspaceId: "w1", reason: "permission" } };
    expect(hiddenPush("permission", push)).toEqual({ title: "Agent needs permission", body: "Open Paseo to view.", data: { agentId: "a1" } });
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

describe("which agents push", () => {
  const off = { subagents: false, canceled: false };
  it("skips background helpers always, and subagents and canceled turns unless their option is on", () => {
    expect(pushesFor({ background: true }, { subagents: true, canceled: true }, "completed")).toBe(false);
    expect(pushesFor({ parentAgentId: "p" }, off, "completed")).toBe(false);
    expect(pushesFor({ parentAgentId: "p" }, { ...off, subagents: true }, "completed")).toBe(true);
    expect(pushesFor({}, off, "canceled")).toBe(false);
    expect(pushesFor({}, { ...off, canceled: true }, "canceled")).toBe(true);
    expect(pushesFor({}, off, "failed")).toBe(true);
    expect(pushesFor({}, off)).toBe(true);
  });
});
