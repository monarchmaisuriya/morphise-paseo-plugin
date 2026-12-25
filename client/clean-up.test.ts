import { expect, it } from "vitest";
import type { Brief, BriefView } from "../shared/chat-brief";
import { offersCleanUp } from "../shared/chat-brief";
import { removeWorktree } from "./clean-up";
import type { WorkspaceInfo } from "./workspaces";

const info = (value: Partial<WorkspaceInfo> = {}) => ({ id: "w1", name: "fix-login", paseoWorktree: true, branch: "fix-login", dirty: false, ahead: 0, ...value }) as WorkspaceInfo;

it("offers to remove only a worktree Paseo created", () => {
  for (const other of [null, "loading", info({ paseoWorktree: false }), info({ paseoWorktree: null })] as const) expect(removeWorktree(other, 0)).toBeNull();
  expect(removeWorktree(info(), 0)).toEqual({ blocked: null, notes: ["Branch fix-login stays.", "Files git ignores, such as .env, go with the folder."] });
});

it("says why it cannot be removed: uncommitted files, a git state not known, or no branch", () => {
  expect(removeWorktree(info({ dirty: true }), 0)?.blocked).toMatch(/uncommitted files/);
  expect(removeWorktree(info({ dirty: null }), 0)?.blocked).toMatch(/not read/);
  expect(removeWorktree(info({ branch: null }), 0)?.blocked).toMatch(/No branch/);
});

it("names commits that are not pushed and how many other chats close", () => {
  expect(removeWorktree(info({ ahead: 1 }), 2)?.notes).toEqual(["Branch fix-login stays, but 1 commit is not pushed.", "Files git ignores, such as .env, go with the folder.", "2 other chats in it close too."]);
  expect(removeWorktree(info({ ahead: null }), 1)?.notes).toEqual(["Branch fix-login stays, but it may hold commits that are not pushed.", "Files git ignores, such as .env, go with the folder.", "1 other chat in it closes too."]);
});

it("waits until a top-level chat has nothing left to do", () => {
  const brief = { state: "done", parentAgentId: null, steps: [{ text: "Fix", status: "completed" }], questions: [], permissions: [] } as unknown as Brief;
  const view = (patch: Partial<Brief> = {}, members: BriefView["members"] = []): BriefView => ({ brief: { ...brief, ...patch }, members, helper: false });
  const member = { agentId: "kid", title: null, goal: null, needsYou: 0 };
  expect(offersCleanUp(view())).toBe(true);
  expect(offersCleanUp(view({ steps: [] }, [{ ...member, state: "done" }]))).toBe(true);
  expect(offersCleanUp(view({ parentAgentId: "lead" }))).toBe(false);
  expect(offersCleanUp(view({ state: "working" }))).toBe(false);
  expect(offersCleanUp(view({ state: "failed" }))).toBe(false);
  expect(offersCleanUp(view({ steps: [{ text: "Ship", status: "pending" }] }))).toBe(false);
  expect(offersCleanUp(view({ questions: [{ id: "q", messageId: null, turnId: null, text: "Merge?", answers: [] }] }))).toBe(false);
  expect(offersCleanUp(view({}, [{ ...member, state: "working" }]))).toBe(false);
  expect(offersCleanUp({ brief: null, members: [], helper: false })).toBe(false);
});
