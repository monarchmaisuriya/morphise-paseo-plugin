// Ported from Workspace defaults (seeARMS/paseo-workspace-defaults, MIT, see NOTICE.md): test/server.test.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listPreferences, moveEarlierChoices, readPreference, removePreference, resolveDefaults, writePreference } from "./new-workspace-defaults";

const made: string[] = [];
afterEach(() => { for (const path of made.splice(0)) rmSync(path, { recursive: true, force: true }); });
function temporary() {
  const path = mkdtempSync(join(tmpdir(), "morphise-new-workspace-defaults-"));
  made.push(path);
  return path;
}

function repository(primary: string) {
  const path = temporary();
  const git = (...args: string[]) => execFileSync("git", ["-C", path, ...args], { stdio: "pipe" });
  git("init", "-b", primary);
  git("-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "Initial");
  git("switch", "-c", "feature");
  return { git, resolve: (saved: Parameters<typeof resolveDefaults>[1] = null, worktreeOnly = false) => resolveDefaults({ projectKind: "git", projectRootPath: path }, saved, worktreeOnly) };
}

describe("new workspace defaults", () => {
  it("starts a feature checkout's next worktree from local main", async () => {
    const { resolve } = repository("main");
    expect(await resolve()).toEqual({ isolation: "worktree", baseRef: "refs/heads/main", primaryRef: "refs/heads/main" });
  });

  it("uses local master when it is the only primary branch", async () => {
    expect((await repository("master").resolve()).baseRef).toBe("refs/heads/master");
  });

  it("follows origin HEAD when both main and master exist", async () => {
    const { git, resolve } = repository("main");
    git("remote", "add", "origin", ".");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("update-ref", "refs/remotes/origin/master", "HEAD");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master");
    expect((await resolve()).baseRef).toBe("refs/remotes/origin/master");
  });

  it("prefers the remote-tracking main over the local one", async () => {
    const { git, resolve } = repository("main");
    git("remote", "add", "origin", ".");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    expect((await resolve()).baseRef).toBe("refs/remotes/origin/main");
  });

  it("uses a remote's declared default with another name", async () => {
    const { git, resolve } = repository("trunk");
    git("remote", "add", "origin", ".");
    git("update-ref", "refs/remotes/origin/trunk", "HEAD");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
    expect((await resolve()).baseRef).toBe("refs/remotes/origin/trunk");
  });

  it("keeps a saved base that exists and falls back to the primary branch when it is gone", async () => {
    const { git, resolve } = repository("main");
    git("branch", "release");
    expect((await resolve({ isolation: "worktree", baseRef: "release" })).baseRef).toBe("refs/heads/release");
    expect((await resolve({ isolation: "worktree", baseRef: "gone" })).baseRef).toBe("refs/heads/main");
  });

  it("reopens the project directory when that was the saved choice, and for a plain folder", async () => {
    expect(await repository("main").resolve({ isolation: "local", baseRef: null })).toEqual({ isolation: "local", baseRef: null, primaryRef: "refs/heads/main" });
    expect(await resolveDefaults({ projectKind: "directory", projectRootPath: temporary() }, null)).toEqual({ isolation: "local", baseRef: null, primaryRef: null });
    // An independent project ignores a saved Local choice: its workspaces are always worktrees.
    const { resolve } = repository("main");
    expect((await resolve({ isolation: "local", baseRef: null })).isolation).toBe("local");
    expect(await resolve({ isolation: "local", baseRef: null }, true)).toEqual({ isolation: "worktree", baseRef: "refs/heads/main", primaryRef: "refs/heads/main" });
  });

  it("stores one file per project and reads back what was written", () => {
    const directory = temporary();
    writePreference(directory, "project-a", { isolation: "worktree", baseRef: "release" });
    writePreference(directory, "project-b", { isolation: "local", baseRef: null });
    expect(readPreference(directory, "project-a")).toEqual({ isolation: "worktree", baseRef: "release" });
    expect(readPreference(directory, "project-b")).toEqual({ isolation: "local", baseRef: null });
    expect(readPreference(directory, "project-c")).toBeNull();
    expect(readdirSync(directory).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("refuses a stored file that is not a preference", () => {
    const directory = temporary();
    writePreference(directory, "project-a", { isolation: "worktree", baseRef: null });
    const [file] = readdirSync(directory);
    writeFileSync(join(directory, file!), JSON.stringify({ isolation: "elsewhere" }));
    expect(() => readPreference(directory, "project-a")).toThrow();
  });
});

describe("saved new workspace choices", () => {
  it("lists the asked projects that have a choice, and a reset forgets only that project", () => {
    const directory = temporary();
    writePreference(directory, "p1", { isolation: "local", baseRef: null });
    writePreference(directory, "p2", { isolation: "worktree", baseRef: "refs/remotes/origin/release" });
    expect(listPreferences(directory, ["p1", "p2", "p3"])).toEqual([
      { projectId: "p1", isolation: "local", baseRef: null },
      { projectId: "p2", isolation: "worktree", baseRef: "refs/remotes/origin/release" },
    ]);
    removePreference(directory, "p2");
    expect(readPreference(directory, "p2")).toBeNull();
    expect(listPreferences(directory, ["p1", "p2"])).toEqual([{ projectId: "p1", isolation: "local", baseRef: null }]);
    removePreference(directory, "missing");
  });

  it("moves choices saved under the earlier folder name once, and never over newer ones", () => {
    const data = temporary();
    writePreference(join(data, "checkout-preferences"), "p", { isolation: "local", baseRef: null });
    moveEarlierChoices(data);
    expect(existsSync(join(data, "checkout-preferences"))).toBe(false);
    expect(readPreference(join(data, "new-workspace-defaults"), "p")).toEqual({ isolation: "local", baseRef: null });
    mkdirSync(join(data, "checkout-preferences"));
    moveEarlierChoices(data);
    expect(existsSync(join(data, "checkout-preferences"))).toBe(true);
    expect(readPreference(join(data, "new-workspace-defaults"), "p")).toEqual({ isolation: "local", baseRef: null });
  });
});
