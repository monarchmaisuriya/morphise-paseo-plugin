import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { git, listBranches, removeBranches } from "./branches";
import { deleteBranches, ORIGIN_MAIN } from "../shared/branches";

async function repository() {
  const cwd = await mkdtemp(join(tmpdir(), "morphise-branch-test-"));
  await git(cwd, ["init", "-b", "main"]);
  await git(cwd, ["config", "user.name", "Synthetic Test"]);
  await git(cwd, ["config", "user.email", "test@example.invalid"]);
  await git(cwd, ["config", "remote.origin.url", cwd]);
  await git(cwd, ["config", "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*"]);
  await writeFile(join(cwd, "sample.txt"), "synthetic\n");
  await git(cwd, ["add", "sample.txt"]);
  await git(cwd, ["commit", "-m", "Synthetic initial commit"]);
  await git(cwd, ["update-ref", ORIGIN_MAIN, "HEAD"]);
  return cwd;
}

it("deletes only a selected unused branch at its reviewed tip in a disposable repository", async () => {
  const cwd = await repository();
  await git(cwd, ["branch", "eligible"]);
  await git(cwd, ["branch", "unselected"]);
  const selected = (await listBranches(cwd)).branches.find((b) => b.name === "eligible")!;
  expect(await removeBranches(cwd, [selected])).toEqual({ results: [{ name: "eligible", status: "deleted" }] });
  expect((await listBranches(cwd)).branches.map((b) => b.name)).toEqual(["main", "unselected"]);
});

it("refuses current, protected, live-upstream, symbolic and changed-tip branches", async () => {
  const cwd = await repository();
  await git(cwd, ["branch", "tracked"]);
  await git(cwd, ["branch", "--set-upstream-to=origin/main", "tracked"]);
  await git(cwd, ["branch", "changed"]);
  await git(cwd, ["branch", "dev"]);
  await git(cwd, ["symbolic-ref", "refs/heads/alias", "refs/heads/tracked"]);
  const before = (await listBranches(cwd)).branches;
  await git(cwd, ["commit", "--allow-empty", "-m", "Synthetic later commit"]);
  await git(cwd, ["branch", "-f", "changed", "HEAD"]);
  const outcome = await removeBranches(cwd, before.map((b) => ({ name: b.name, oid: b.oid })));
  expect(outcome.results.every((r) => r.status === "skipped")).toBe(true);
  expect((await listBranches(cwd)).branches.map((b) => b.name)).toEqual(["alias", "changed", "dev", "main", "tracked"]);
});

it("reports missing origin/main as unknown and does not hide Git failures", async () => {
  const cwd = await repository();
  await git(cwd, ["update-ref", "-d", ORIGIN_MAIN]);
  const state = await listBranches(cwd);
  expect(state.mainAvailable).toBe(false);
  expect(state.branches[0]!.merged).toBe(null);
  const empty = await mkdtemp(join(tmpdir(), "morphise-not-git-"));
  await expect(listBranches(empty)).rejects.toThrow("not a git repository");
});

it("does not delete a branch checked out in another disposable worktree", async () => {
  const cwd = await repository();
  await git(cwd, ["branch", "occupied"]);
  const reviewed = (await listBranches(cwd)).branches.find((b) => b.name === "occupied")!;
  await git(cwd, ["worktree", "add", join(cwd, "nested-worktree"), "occupied"]);
  const result = await removeBranches(cwd, [reviewed]);
  expect(result.results[0]!.status).toBe("skipped");
  expect((await listBranches(cwd)).branches.find((b) => b.name === "occupied")!.worktree).not.toBe(null);
});

it("validates deletion confirmation and branch names", () => {
  expect(deleteBranches.input.safeParse({ projectId: "p", branches: [{ name: "x", oid: "a".repeat(40) }] }).success).toBe(false);
  expect(deleteBranches.input.safeParse({ projectId: "p", confirmed: true, branches: [{ name: "--all", oid: "a".repeat(40) }] }).success).toBe(false);
});

it("names a missing folder instead of reporting git as missing", async () => {
  const missing = join(await mkdtemp(join(tmpdir(), "morphise-moved-")), "moved-away");
  await expect(git(missing, ["remote"])).rejects.toThrow(`Folder not found: ${missing}`);
});

it("still reports a missing git program as itself when the folder exists", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "morphise-no-git-"));
  const path = process.env.PATH;
  process.env.PATH = "";
  try {
    await expect(git(cwd, ["remote"])).rejects.toThrow("spawn git ENOENT");
  } finally {
    process.env.PATH = path;
  }
});
