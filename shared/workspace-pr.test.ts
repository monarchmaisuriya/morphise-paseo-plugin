import { describe, expect, it } from "vitest";
import { extractPrLinks, newestInRepo, readRecordedPr, recordFromGh } from "./workspace-pr";

const at = (minute: number) => `2026-12-14T13:${String(minute).padStart(2, "0")}:00.000Z`;
const reply = (text: string, minute = 0) => ({ item: { type: "assistant_message", text }, timestamp: at(minute) });
const shell = (output: string, minute = 0) => ({ item: { type: "tool_call", callId: "c", name: "Bash", status: "completed", detail: { type: "shell", command: "gh pr create", output } }, timestamp: at(minute) });
const user = (text: string) => ({ item: { type: "user_message", text }, timestamp: at(0) });

describe("pull request links in a chat", () => {
  it("reads replies and shell output in order, cut to the base address", () => {
    const links = extractPrLinks([
      reply("See https://github.com/DTSL/forms-backend-v2/pull/993/files and", 1),
      shell("https://github.com/DTSL/forms-backend-v2/pull/1017\n", 2),
      reply("then https://github.com/DTSL/forms-backend-v2/pull/1017#issuecomment-1", 3),
    ]);
    expect(links.map((link) => [link.url, link.at])).toEqual([
      ["https://github.com/DTSL/forms-backend-v2/pull/993", at(1)],
      ["https://github.com/DTSL/forms-backend-v2/pull/1017", at(2)],
      ["https://github.com/DTSL/forms-backend-v2/pull/1017", at(3)],
    ]);
  });

  it("never counts the user's own messages", () => {
    expect(extractPrLinks([user("what about https://github.com/DTSL/forms-backend-v2/pull/996")])).toEqual([]);
  });

  it("keeps the last link in the checkout's repository only, in any case", () => {
    const links = extractPrLinks([reply("https://github.com/DTSL/forms-backend-v2/pull/1017"), reply("https://github.com/DTSL/tf-org-sync/pull/2747")]);
    expect(newestInRepo(links, "dtsl/Forms-Backend-V2")?.number).toBe(1017);
    expect(newestInRepo(links, "DTSL/other")).toBeNull();
  });
});

const merged = {
  number: 1017, url: "https://github.com/DTSL/forms-backend-v2/pull/1017", title: "Launch on 15 Dec", state: "MERGED", isDraft: false, reviewDecision: "APPROVED", mergeable: "UNKNOWN",
  statusCheckRollup: [
    { __typename: "CheckRun", name: "lint", status: "COMPLETED", conclusion: "SUCCESS", detailsUrl: "https://ci/1", workflowName: "CI", startedAt: "2026-12-14T13:00:00Z", completedAt: "2026-12-14T13:01:05Z" },
    { __typename: "CheckRun", name: "docs", status: "COMPLETED", conclusion: "NEUTRAL", detailsUrl: null, workflowName: "", startedAt: null, completedAt: null },
  ],
};

describe("pull request record from gh", () => {
  it("maps state, review, checks and durations as Paseo does", () => {
    const pr = recordFromGh(merged, at(1), at(2));
    expect(pr).toMatchObject({ number: 1017, state: "merged", review: "approved", mergeable: "unknown", checks: "success" });
    expect(pr.checkRuns).toEqual([
      { name: "lint", status: "success", url: "https://ci/1", workflow: "CI", duration: "1m 5s" },
      { name: "docs", status: "skipped", url: null, workflow: null, duration: null },
    ]);
  });

  it("reads a running check as pending and a failure as failure", () => {
    const pr = recordFromGh({ ...merged, state: "OPEN", isDraft: true, statusCheckRollup: [{ __typename: "CheckRun", name: "unit", status: "IN_PROGRESS", conclusion: null }, { __typename: "StatusContext", context: "deploy", state: "ERROR", targetUrl: "https://ci/2" }] }, at(1), at(2));
    expect(pr.state).toBe("draft");
    expect(pr.checks).toBe("failure");
    expect(pr.checkRuns.map((run) => run.status)).toEqual(["pending", "failure"]);
  });

  it("refuses an answer that is not a GitHub pull request", () => {
    expect(() => recordFromGh({ ...merged, url: "https://evil.test/a/b/pull/1" }, at(1), at(2))).toThrow();
  });
});

describe("stored record", () => {
  it("reads back what was written and rejects anything else", () => {
    const pr = recordFromGh(merged, at(1), at(2));
    expect(readRecordedPr(JSON.parse(JSON.stringify(pr)))).toEqual(pr);
    expect(readRecordedPr({ ...pr, version: 2 })).toBeNull();
    expect(readRecordedPr("https://github.com/DTSL/forms-backend-v2/pull/1017")).toBeNull();
    expect(readRecordedPr(null)).toBeNull();
  });
});
