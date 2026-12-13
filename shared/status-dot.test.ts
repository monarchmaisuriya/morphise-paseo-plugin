import { expect, it } from "vitest";
import { statusDot } from "./status-dot";

it("maps Paseo's statuses to spinners: working turns fast; waiting on you and failed turn slowly", () => {
  expect(statusDot("running")).toEqual({ dot: "running", spin: "fast" });
  expect(statusDot("waiting")).toEqual({ dot: "running", spin: "fast" });
  expect(statusDot("needs_input")).toEqual({ dot: "waiting_on_you", spin: "slow" });
  expect(statusDot("failed")).toEqual({ dot: "failed", spin: "slow" });
});

it("shows a finished chat only until it is looked at, whatever its pull request", () => {
  expect(statusDot("attention")).toEqual({ dot: "done_unread", spin: "slow" });
  expect(statusDot("done")).toBeNull();
});

it("turns a working spinner at the same speed as the arc loader on the background-task pill", async () => {
  const { STATUS_SPIN_MS, ARC_LOADER_TURN_MS } = await import("./status-dot");
  const { readFileSync } = await import("node:fs");
  expect(STATUS_SPIN_MS.fast).toBe(ARC_LOADER_TURN_MS);
  const arc = readFileSync(new URL("../client/polish/web/restyle-css.ts", import.meta.url), "utf8").split("\n").find((l) => l.startsWith('${L("arc")}::before'));
  expect(arc).toContain("var(--cp-loader-duration, ${ARC_LOADER_TURN_MS}ms)");
});
