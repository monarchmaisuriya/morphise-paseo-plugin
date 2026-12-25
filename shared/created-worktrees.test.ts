import { expect, it } from "vitest";
import { joinWorktrees, worktreeEntered, worktreesAdded } from "./created-worktrees";

const run = (command: string, output = "", more: { status?: "completed" | "failed"; exitCode?: number | null } = {}) => worktreesAdded({ command, output, status: "completed", exitCode: 0, ...more });
const prepared = "Preparing worktree (new branch 'x')\nHEAD is now at 1a2b3c4 Fix";

it("reads the path, the folder git ran in and the branch it made", () => {
  expect(run("git worktree add -b fix ../fix origin/main")).toEqual([{ path: "../fix", from: null, branch: "fix" }]);
  expect(run("git -C /w/app worktree add -q -b fix /w/fix origin/main 2>&1")).toEqual([{ path: "/w/fix", from: "/w/app", branch: "fix" }]);
  expect(run("cd /w/app && git fetch -q && git worktree add '../a b' -b fix && ls")).toEqual([{ path: "../a b", from: "/w/app", branch: "fix" }]);
  expect(run('cd /w && cd app && git -C sub worktree add "$HOME/fix" main')).toEqual([{ path: "~/fix", from: "/w/app/sub", branch: null }]);
  expect(run("git -c core.x=1 worktree add --reason why --lock --detach /w/look HEAD")).toEqual([{ path: "/w/look", from: null, branch: null }]);
  expect(run("git worktree add -B fix /w/fix")).toEqual([{ path: "/w/fix", from: null, branch: null }]);
});

it("fills in a variable set in the same command, and gives nothing for one it does not know", () => {
  expect(run('M=/w/app; W="$M-fix"\ngit -C $M worktree add -b fix ${W}')).toEqual([{ path: "/w/app-fix", from: "/w/app", branch: "fix" }]);
  for (const command of ["git worktree add $W", "git worktree add ../$(date +%s)", "git worktree add `pwd`/x", "W=$(mktemp -d); git worktree add $W", "for n in a b; do git worktree add ../$n; done", "git worktree add ../{a,b}", "W=/w/x git worktree add $W"]) expect(run(command, prepared), command).toEqual([]);
  expect(run("cd $X && git worktree add ../fix")).toEqual([]);
  expect(run("cd $X && git worktree add /w/fix")).toEqual([{ path: "/w/fix", from: null, branch: null }]);
});

it("counts an add only when it is known to have worked", () => {
  expect(run("git worktree add /w/fix", "", { status: "failed", exitCode: 128 })).toEqual([]);
  expect(run("git worktree add /w/fix", "Exit code 128", { exitCode: null })).toEqual([]);
  for (const command of ["git worktree add /w/fix; ls", "git worktree add /w/fix | tail -1", "git worktree add /w/fix || true", "ls /w/fix || git worktree add /w/fix", "if true; then git worktree add /w/fix; fi", "git worktree add /w/fix &", "(git worktree add /w/fix); ls"]) {
    expect(run(command), command).toEqual([]);
    expect(run(command, prepared), command).toHaveLength(1);
    expect(run(command, `${prepared}\nfatal: '/w/fix' already exists`), command).toEqual([]);
  }
  expect(run("(cd /w/app && git worktree add ../fix) && git worktree add ../here")).toEqual([{ path: "../fix", from: "/w/app", branch: null }, { path: "../here", from: null, branch: null }]);
});

it("does not read text as a command", () => {
  for (const command of ["echo 'git worktree add /w/fix'", "cat > n.md <<'EOF'\ngit worktree add /w/fix\nEOF", "# git worktree add /w/fix", 'git commit -m "git worktree add /w/fix"', "git worktree list && echo git worktree add /w/fix"]) expect(run(command, prepared), command).toEqual([]);
});

it("reads the worktree Claude's own tool made", () => {
  expect(worktreeEntered("Created worktree at “/w/app/.claude/worktrees/fix” on branch “worktree-fix”. The session is now working in it.")).toEqual({ path: "/w/app/.claude/worktrees/fix", from: "/w/app", branch: "worktree-fix" });
  expect(worktreeEntered("Created worktree at /w/fix on branch fix")).toEqual({ path: "/w/fix", from: null, branch: "fix" });
  expect(worktreeEntered("No worktree")).toBeNull();
});

it("keeps each worktree once, the latest word on it, and the newest twenty", () => {
  const made = (path: string, branch: string | null = null) => ({ path, from: null, branch });
  expect(joinWorktrees([made("/a", "one"), made("/b")], [made("/a", "two")])).toEqual([made("/b"), made("/a", "two")]);
  expect(joinWorktrees([], Array.from({ length: 25 }, (_, index) => made(`/w/${index}`))).map((entry) => entry.path)).toHaveLength(20);
});
