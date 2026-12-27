import { afterEach, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const fault = vi.hoisted(() => ({ at: "" }));
vi.mock("node:fs", async importOriginal => {
  const original = await importOriginal<typeof import("node:fs")>();
  return { ...original,
    writeFileSync: (...args: Parameters<typeof original.writeFileSync>) => { if (fault.at === "write") throw new Error("synthetic write failure"); return original.writeFileSync(...args); },
    fsyncSync: (...args: Parameters<typeof original.fsyncSync>) => { if (fault.at === "sync") throw new Error("synthetic sync failure"); return original.fsyncSync(...args); },
    renameSync: (...args: Parameters<typeof original.renameSync>) => { if (fault.at === "rename") throw new Error("synthetic rename failure"); return original.renameSync(...args); },
  };
});
import { GoalState } from "../../server/team/goal-state";
const roots: string[] = [];
afterEach(() => { fault.at = ""; for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

it.each(["write", "sync", "rename"])("does not commit or retain divergent memory after %s failure", at => {
  const root = mkdtempSync(join(tmpdir(), "goal-persistence-")); roots.push(root);
  const state = GoalState.create(join(root, "goal.json"), "Verify", "Evidence checked");
  const old = readFileSync(state.file, "utf8");
  fault.at = at;
  expect(() => state.assign("coordinator", { id: "task", title: "Task", actor: "worker", criteria: "checked", resources: [], dependencies: [] })).toThrow(`synthetic ${at} failure`);
  fault.at = "";
  expect(readFileSync(state.file, "utf8")).toBe(old);
  expect(state.read().tasks).toEqual([]);
  const task = state.assign("coordinator", { id: "task", title: "Task", actor: "worker", criteria: "checked", resources: [], dependencies: [] });
  expect(task.attempt.number).toBe(1);
  expect(state.read().revision).toBe(1);
});
