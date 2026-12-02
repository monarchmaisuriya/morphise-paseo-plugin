import { expect, it, vi } from "vitest";
const execute = vi.hoisted(() => vi.fn());
vi.mock("@getpaseo/plugin/server", () => ({ execCommand: execute }));
import { cleanFailedLog, fetchSnapshot, parsePrView, parseSnapshot, resolvePr, type SnapshotResponse } from "./github";

const response = (): SnapshotResponse => ({ data: { repository: { pullRequest: {
  state: "OPEN", isDraft: false, headRefOid: "head", mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: null,
  commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [{ __typename: "CheckRun", id: "check", name: "test", status: "COMPLETED", conclusion: "FAILURE", checkSuite: { workflowRun: { databaseId: 123 } } }], pageInfo: { hasNextPage: false } } } } }] },
  reviews: { nodes: [], pageInfo: { hasPreviousPage: false } }, reviewThreads: { nodes: [], pageInfo: { hasPreviousPage: false } }, comments: { nodes: [], pageInfo: { hasPreviousPage: false } },
} } } });
it("normalizes a complete GitHub response and rejects partial GraphQL errors", () => {
  expect(parseSnapshot(response(), "now").checks).toEqual([{ id: "check", name: "test", status: "completed", conclusion: "failure", detailsUrl: null, workflowRunId: "123" }]);
  expect(() => parseSnapshot({ ...response(), errors: [{ message: "denied" }] }, "now")).toThrow("denied");
});
it("refuses truncated snapshots rather than treating missing checks as settled", () => {
  const json = response(); json.data!.repository!.pullRequest!.commits.nodes[0].commit.statusCheckRollup!.contexts.pageInfo.hasNextPage = true;
  expect(() => parseSnapshot(json, "now")).toThrow("snapshot limit");
});
it("rejects mismatched PR identity and invalid explicit URLs before invoking gh", async () => {
  execute.mockClear();
  expect(() => parsePrView({ number: 2, url: "https://github.com/dummy/app/pull/1", headRefName: "feat", baseRefName: "main" })).toThrow("disagree");
  await expect(resolvePr("/dummy", "--help")).rejects.toThrow(); expect(execute).not.toHaveBeenCalled();
});
it("GitHub adapter uses only read commands with argument arrays and bounded timeouts", async () => {
  execute.mockResolvedValueOnce({ stdout: JSON.stringify({ number: 7, url: "https://github.com/dummy/app/pull/7", headRefName: "feat", baseRefName: "main" }) });
  const pr = await resolvePr("/dummy", "https://github.com/dummy/app/pull/7");
  expect(execute).toHaveBeenLastCalledWith("gh", ["pr", "view", "https://github.com/dummy/app/pull/7", "--json", "number,url,headRefName,baseRefName"], { cwd: "/dummy", timeout: 60000, maxBuffer: 8388608 });
  execute.mockResolvedValueOnce({ stdout: JSON.stringify(response()) });
  await fetchSnapshot("/dummy", pr!);
  expect(execute.mock.calls.at(-1)?.[1].slice(0, 4)).toEqual(["api", "graphql", "--hostname", "github.com"]);
  expect(execute.mock.calls.at(-1)?.[1].join(" ")).not.toContain("mutation");
});
it("failed log cleanup preserves the failed test and removes post-job noise", () => {
  expect(cleanFailedLog("build\tRun test\t2026-01-01Z FAIL test\nbuild\tPost checkout\t2026-01-01Z cleanup")).toBe("### build\nFAIL test");
});
