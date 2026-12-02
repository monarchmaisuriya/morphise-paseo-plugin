import { describe, expect, it } from "vitest";
import { createGithub, githubQuery } from "./github";

type Run = { args: readonly string[] };
const runner = (calls: Run[], out: { code: number | null; stdout?: string; stderr?: string; timedOut?: boolean }) => async (_cli: string, args: readonly string[]) => {
  calls.push({ args });
  return { code: out.code, stdout: out.stdout ?? "", stderr: out.stderr ?? "", timedOut: out.timedOut ?? false };
};

describe("githubQuery", () => {
  it("builds a fixed search for open pull requests involving the user", () => {
    expect(githubQuery("pr", "open", "")).toBe("is:pr is:open involves:@me archived:false sort:updated-desc");
  });

  it("keeps search text to plain words: no newlines, no qualifiers that change who is searched", () => {
    expect(githubQuery("issue", "closed", "login bug\nauthor:someone repo:x/y")).toBe("is:issue is:closed involves:@me archived:false sort:updated-desc login bug someone x/y");
  });
});

const node = { __typename: "PullRequest", number: 186, title: "fix: sync", url: "https://github.com/pushowl/x/pull/186", isDraft: false, updatedAt: "2026-11-26T10:00:00Z", state: "OPEN", author: { login: "inq" }, repository: { nameWithOwner: "pushowl/x" }, reviewDecision: "REVIEW_REQUIRED", mergeable: "MERGEABLE", reviewRequests: { nodes: [{ requestedReviewer: { login: "monarch" } }] }, commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] }, labels: { nodes: [] } };

describe("GitHub connection", () => {
  it("reads a pull request description through the read-only issue endpoint", async () => {
    const calls: Run[] = [];
    const github = createGithub({ run: runner(calls, { code: 0, stdout: JSON.stringify({ title: "Review login", body: "Test the login flow", state: "open", updated_at: "2026-12-02T08:00:00Z", user: { login: "author" }, assignees: [{ login: "owner" }], labels: [{ name: "bug" }] }) }), cli: () => "/gh" });
    expect(await github.detail({ repo: "example/repo", number: 1 })).toEqual({ ok: true, title: "Review login", description: "Test the login flow", state: "open", updated: "2026-12-02T08:00:00Z", author: "author", assignees: ["owner"], labels: ["bug"], attachments: [], attachmentCount: 0 });
    expect(calls[0].args).toEqual(["api", "repos/example/repo/issues/1"]);
  });
  it("reports inconsistent continuation instead of declaring completion", async () => {
    const github = createGithub({ run: runner([], { code: 0, stdout: JSON.stringify({ data: { search: { issueCount: 100, pageInfo: { hasNextPage: true, endCursor: null }, nodes: [] } } }) }), cli: () => "/gh" });
    expect(await github.list({ kind: "pr", state: "open", text: "", after: null })).toEqual({ ok: false, error: "GitHub reported more results without a continuation cursor." });
  });
  it("lists pull requests through gh with the query passed as one argument, never a shell", async () => {
    const calls: Run[] = [];
    const github = createGithub({ run: runner(calls, { code: 0, stdout: JSON.stringify({ data: { search: { issueCount: 24, pageInfo: { hasNextPage: true, endCursor: "Y3" }, nodes: [node] } } }) }), cli: () => "/opt/homebrew/bin/gh" });
    const result = await github.list({ kind: "pr", state: "open", text: "", after: null });
    expect(result).toEqual({ ok: true, total: 24, next: "Y3", items: [{ kind: "pr", number: 186, title: "fix: sync", url: "https://github.com/pushowl/x/pull/186", repo: "pushowl/x", author: "inq", updatedAt: "2026-11-26T10:00:00Z", state: "OPEN", draft: false, checks: "success", mergeable: "MERGEABLE", review: "REVIEW_REQUIRED", reviewers: ["monarch"], labels: [] }] });
    const args = calls[0]!.args;
    expect(args.slice(0, 2)).toEqual(["api", "graphql"]);
    expect(args).toContain("q=is:pr is:open involves:@me archived:false sort:updated-desc");
    expect(args).not.toContain("after=");
  });

  it("passes the next-page cursor when asked", async () => {
    const calls: Run[] = [];
    const github = createGithub({ run: runner(calls, { code: 0, stdout: JSON.stringify({ data: { search: { issueCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }) }), cli: () => "/gh" });
    await github.list({ kind: "issue", state: "open", text: "", after: "Y3" });
    expect(calls[0]!.args).toContain("after=Y3");
  });

  it("reports a missing gh or a failed call in words", async () => {
    expect(await createGithub({ run: runner([], { code: 0 }), cli: () => null }).list({ kind: "pr", state: "open", text: "", after: null })).toEqual({ ok: false, error: "GitHub CLI (gh) was not found on the daemon's machine. Install it and run gh auth login." });
    expect(await createGithub({ run: runner([], { code: 1, stderr: "gh: To get started with GitHub CLI, please run:  gh auth login" }), cli: () => "/gh" }).list({ kind: "pr", state: "open", text: "", after: null })).toEqual({ ok: false, error: "gh: To get started with GitHub CLI, please run:  gh auth login" });
  });

  it("creates an issue with gh issue create and returns its address", async () => {
    const calls: Run[] = [];
    const github = createGithub({ run: runner(calls, { code: 0, stdout: "https://github.com/pushowl/x/issues/12\n" }), cli: () => "/gh" });
    expect(await github.create({ repo: "pushowl/x", title: "Fix login", body: "steps" })).toEqual({ ok: true, url: "https://github.com/pushowl/x/issues/12" });
    expect(calls[0]!.args).toEqual(["issue", "create", "--repo", "pushowl/x", "--title", "Fix login", "--body", "steps"]);
  });

  it("refuses a repository name gh could read as an option", async () => {
    const calls: Run[] = [];
    const github = createGithub({ run: runner(calls, { code: 0 }), cli: () => "/gh" });
    expect(await github.create({ repo: "--help/x", title: "t", body: "" })).toEqual({ ok: false, error: "Not a repository (owner/name): --help/x" });
    expect(calls).toEqual([]);
  });
});
