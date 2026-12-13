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
