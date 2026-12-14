import { describe, expect, it } from "vitest";
import { fixRequest } from "./checks";
import type { PullRequestInfo } from "./workspaces";

const pr = (patch: Partial<PullRequestInfo> = {}): PullRequestInfo => ({ number: 12, url: "https://github.com/a/b/pull/12", title: "Fix", headRef: "fix", state: "open", checks: "success", review: null, checkRuns: [], mergeable: "mergeable", ...patch });

describe("fixRequest", () => {
  it("names failing checks, requested changes and conflicts", () => {
    const text = fixRequest(
      pr({
        review: "changes_requested",
        mergeable: "conflicting",
        checkRuns: [
          { name: "lint", status: "failure", url: null, workflow: "CI", duration: null },
          { name: "e2e", status: "cancelled", url: null, workflow: null, duration: null },
          { name: "unit", status: "success", url: null, workflow: "CI", duration: null },
        ],
      }),
    );
    expect(text).toContain("The pull request #12 (https://github.com/a/b/pull/12) needs work:");
    expect(text).toContain("- Failing checks: lint (CI), e2e");
    expect(text).toContain("- A reviewer requested changes");
    expect(text).toContain("- It has merge conflicts");
    expect(text).toContain("gh pr checks 12");
    expect(text).not.toContain("unit");
  });

  it("sends the fix to the pull request's own branch when the checkout is on another", () => {
    const failing = { checkRuns: [{ name: "lint", status: "failure" as const, url: null, workflow: null, duration: null }] };
    const text = fixRequest(pr({ ...failing, headRef: "mm-launch" }), "mm-old");
    expect(text).toContain("Its branch is `mm-launch`, not this checkout's `mm-old`");
    expect(text).toContain("gh pr checkout 12");
    expect(text).toContain("push to `mm-launch`");
    expect(fixRequest(pr({ ...failing, headRef: "mm-old" }), "mm-old")).toContain("fix them, and push.");
  });

  it("asks nothing when the pull request is fine", () => {
    expect(fixRequest(pr({ checkRuns: [{ name: "unit", status: "success", url: null, workflow: null, duration: null }] }))).toBeNull();
  });
});
