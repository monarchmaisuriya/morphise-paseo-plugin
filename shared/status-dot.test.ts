import { expect, it } from "vitest";
import { statusDot } from "./status-dot";

it("maps Paseo's statuses to the dots: waiting on you, running, failed", () => {
  expect(statusDot("needs_input", null)).toEqual({ dot: "waiting_on_you", pulse: true });
  expect(statusDot("running", "open")).toEqual({ dot: "running", pulse: true });
  expect(statusDot("waiting", null)).toEqual({ dot: "running", pulse: true });
  expect(statusDot("failed", "merged")).toEqual({ dot: "failed", pulse: true });
});

it("colours a finished chat by its pull request, and pulses it only until it is looked at", () => {
  expect(statusDot("attention", "open")).toEqual({ dot: "done_pr_open", pulse: true });
  expect(statusDot("done", "draft")).toEqual({ dot: "done_pr_open", pulse: false });
  expect(statusDot("done", "merged")).toEqual({ dot: "done_pr_merged", pulse: false });
  expect(statusDot("attention", "closed")).toEqual({ dot: "done_unread", pulse: true });
  expect(statusDot("attention", null)).toEqual({ dot: "done_unread", pulse: true });
  expect(statusDot("attention", "merged")).toEqual({ dot: "done_pr_merged", pulse: true });
});

it("shows no dot when there is nothing to report: finished, seen, with no open or merged pull request", () => {
  expect(statusDot("done", null)).toBeNull();
  expect(statusDot("done", "closed")).toBeNull();
});
