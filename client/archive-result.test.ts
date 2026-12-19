import { describe, expect, it } from "vitest";
import { archiveOutcome, blockedMessage } from "./archive-result";

describe("archiveOutcome", () => {
  it("reads an archive that happened", () => {
    expect(archiveOutcome({ archivedAt: "2026-12-19T00:00:00Z", error: null })).toEqual({ kind: "archived" });
  });

  it("reads Paseo's archive checks blocking it, with their messages and plugin names", () => {
    const result = { archivedAt: null, error: null, warnings: [{ code: "worktree.uncommitted_changes", message: "The worktree has uncommitted changes." }, { message: "A preview is live.", plugin: { id: "p", name: "Preview" } }] };
    expect(archiveOutcome(result)).toEqual({ kind: "blocked", reasons: ["The worktree has uncommitted changes.", "Preview: A preview is live."] });
  });

  it("reads an error, and an answer with neither an archive time nor warnings, as failed", () => {
    expect(archiveOutcome({ archivedAt: null, error: "worktree busy" })).toEqual({ kind: "failed", error: "worktree busy" });
    expect(archiveOutcome({ archivedAt: null, error: null })).toEqual({ kind: "failed", error: "Paseo did not archive it and gave no reason." });
  });

  it("treats an older host's answer with an archive time and no field for warnings as archived", () => {
    expect(archiveOutcome({ archivedAt: "2026-12-19T00:00:00Z", error: null, warnings: [] })).toEqual({ kind: "archived" });
  });
});

describe("blockedMessage", () => {
  it("names the workspace and every reason", () => {
    expect(blockedMessage("api", ["The worktree has uncommitted changes."])).toBe("Paseo kept api open: The worktree has uncommitted changes.");
  });
});
