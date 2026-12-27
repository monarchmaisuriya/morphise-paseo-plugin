import { afterEach, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GoalState } from "../../server/team/goal-state";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function goal() {
  const root = mkdtempSync(join(tmpdir(), "morphise-goal-state-")); roots.push(root);
  return GoalState.create(join(root, "goal.json"), "Verify package", "Package and installation checked");
}

it("requires claimed work, submitted evidence and coordinator acceptance", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "package", title: "Check package", actor: "worker", criteria: "Tests pass", resources: ["src"], dependencies: [] });
  expect(() => state.report("worker", task.id, task.attempt.id, "Tests pass", "npm test: pass")).toThrow(/claim/i);
  expect(state.claim("worker", task.id, task.attempt.id).execute).toBe(true);
  expect(state.claim("worker", task.id, task.attempt.id).execute).toBe(false);
  state.report("worker", task.id, task.attempt.id, "Tests pass", "npm test: pass");
  expect(state.read().tasks[0].state).toBe("submitted");
  expect(() => state.accept("worker", task.id, task.attempt.id, "checked")).toThrow(/coordinator/);
  expect(() => state.complete("coordinator", "done")).toThrow(/unaccepted/);
  expect(() => state.accept("coordinator", task.id, task.attempt.id, "checked")).toThrow(/completed reporting turn/);
  state.ended("worker", "completed");
  state.accept("coordinator", task.id, task.attempt.id, "Read passing test output");
  state.complete("coordinator", "Package checked; no installation requested");
  expect(state.summary().state).toBe("accepted");
});

it("preserves user pause and denies queued claims after reopening", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "check", title: "Check", actor: "worker", criteria: "pass", resources: ["src"], dependencies: [] });
  state.pause("worker");
  const restored = GoalState.open(state.file);
  expect(() => restored.claim("worker", task.id, task.attempt.id)).toThrow(/paused/);
  expect(restored.read().paused).toEqual(["worker"]);
  expect(() => restored.retry("coordinator", task.id, task.attempt.id, "try again", "worker")).toThrow(/Reconcile/);
});

it("continues unrelated work but denies conflict with an unknown attempt", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "uncertain", title: "Unknown", actor: "worker", criteria: "pass", resources: ["src"], dependencies: [] });
  state.delivery(task.id, task.attempt.id, false);
  expect(() => state.assign("coordinator", { id: "conflict", title: "Conflict", actor: "other", criteria: "pass", resources: ["src/a.ts"], dependencies: [] })).toThrow(/conflict/);
  state.assign("coordinator", { id: "docs", title: "Docs", actor: "other", criteria: "pass", resources: ["docs"], dependencies: [] });
  expect(state.read().tasks.map(task => task.state)).toEqual(["unknown", "queued"]);
});

it("rejects outsider claims, stale results and conflicting resources", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "check", title: "Check", actor: "worker", criteria: "pass", resources: ["src"], dependencies: [] });
  expect(() => state.claim("outsider", task.id, task.attempt.id)).toThrow(/another executor/);
  state.claim("worker", task.id, task.attempt.id);
  state.block("worker", task.id, task.attempt.id, "Known failed test; stopped");
  state.ended("worker", "completed");
  const retry = state.retry("coordinator", task.id, task.attempt.id, "Confirmed previous attempt ended", "worker");
  expect(() => state.report("worker", task.id, task.attempt.id, "late", "late")).toThrow(/Stale/);
  expect(retry.attempt.number).toBe(2);
  expect(GoalState.open(state.file).read().tasks[0].history).toHaveLength(1);
});

it("does not accept a failed reporting turn or canceled required work", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "check", title: "Check", actor: "worker", criteria: "pass", resources: [], dependencies: [] });
  state.claim("worker", task.id, task.attempt.id);
  state.report("worker", task.id, task.attempt.id, "result", "evidence");
  state.ended("worker", "failed");
  expect(() => state.accept("coordinator", task.id, task.attempt.id, "checked")).toThrow(/submitted/);
  expect(() => state.complete("coordinator", "done")).toThrow(/unaccepted/);
});

it("retains immutable criteria and allows evidenced inline completion", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "inline", title: "Read manifest", actor: "coordinator", criteria: "manifest checked", resources: [], dependencies: [] });
  state.claim("coordinator", task.id, task.attempt.id);
  state.report("coordinator", task.id, task.attempt.id, "manifest valid", "read package.json");
  state.accept("coordinator", task.id, task.attempt.id, "checked exact manifest");
  state.complete("coordinator", "Goal criteria checked");
  expect(state.read().criteria).toBe("Package and installation checked");
  expect(() => state.assign("coordinator", { id: "extra", title: "extra", actor: "coordinator", criteria: "extra", resources: [], dependencies: [] })).toThrow(/accepted/);
});

it("never treats malformed persisted state as absent", () => {
  const state = goal();
  writeFileSync(state.file, "{");
  expect(() => state.read()).toThrow();
  expect(() => GoalState.open(state.file)).toThrow();
});

it("does not notify twice or reset the notification budget on read", () => {
  const state = goal();
  state.ended("worker", "completed");
  expect(state.takeNotice()).not.toBeNull();
  expect(GoalState.open(state.file).takeNotice()).toBeNull();
  state.ended("worker", "completed"); state.takeNotice();
  state.ended("worker", "completed"); state.takeNotice();
  state.ended("worker", "completed");
  expect(state.takeNotice()).toBeNull();
  expect(state.read().nudges).toBe(3);
});

it("a canceled coordinator cannot mutate or accept work until user Resume", () => {
  const state = goal();
  state.pause("coordinator");
  expect(() => state.assign("coordinator", { id: "new", title: "New", actor: "worker", criteria: "pass", resources: [], dependencies: [] })).toThrow(/paused/);
  expect(() => state.complete("coordinator", "claim success")).toThrow(/paused/);
});

it.each(["submit", "block"])("reserves resources after %s until reporting executor ends", action => {
  const state = goal();
  const task = state.assign("coordinator", { id: "old", title: "Old", actor: "worker", criteria: "pass", resources: ["src"], dependencies: [] });
  state.claim("worker", task.id, task.attempt.id);
  if (action === "submit") state.report("worker", task.id, task.attempt.id, "result", "evidence");
  else state.block("worker", task.id, task.attempt.id, "blocked, but still in turn");
  expect(() => state.assign("coordinator", { id: "new", title: "New", actor: "other", criteria: "pass", resources: ["src/a.ts"], dependencies: [] })).toThrow(/conflict/);
});

it("Stop and Resume fence old queued inline claims until reconciliation", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "old", title: "Old", actor: "coordinator", criteria: "pass", resources: [], dependencies: [] });
  state.stop(); state.resume("coordinator", "user Resume");
  expect(() => state.claim("coordinator", task.id, task.attempt.id)).toThrow(/Reconcile/);
  expect(state.read().tasks[0].state).toBe("unknown");
});

it("an unknown unclaimed delivery cannot become work authority", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "old", title: "Old", actor: "worker", criteria: "pass", resources: [], dependencies: [] });
  state.delivery(task.id, task.attempt.id, false);
  expect(() => state.claim("worker", task.id, task.attempt.id)).toThrow(/Reconcile/);
});

it("a stale turn completion cannot settle a new worker attempt", () => {
  const state = goal();
  const task = state.assign("coordinator", { id: "work", title: "Work", actor: "worker", criteria: "pass", resources: [], dependencies: [] });
  state.began("worker", "current-turn");
  state.claim("worker", task.id, task.attempt.id);
  state.report("worker", task.id, task.attempt.id, "result", "evidence");
  state.ended("worker", "completed", "older-turn");
  expect(state.read().tasks[0].attempt.turnEnded).toBe(false);
  expect(() => state.accept("coordinator", task.id, task.attempt.id, "checked")).toThrow(/completed reporting turn/);
  state.ended("worker", "completed", "current-turn");
  state.accept("coordinator", task.id, task.attempt.id, "checked");
  expect(state.read().tasks[0].state).toBe("accepted");
});
