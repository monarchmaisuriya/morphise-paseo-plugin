import type { RecordedPr } from "./workspace-pr";

/** How long a status is good for: GitHub is asked again no sooner than this, unless a turn ended or a person asks. */
export const PR_STATUS_AGE_MS = 5 * 60_000;

export type PrStatus = Pick<RecordedPr, "state" | "checks" | "review" | "fetchedAt">;
export interface PrStage { key: "open" | "ci" | "review" | "merged" | "closed"; label: string; state: "done" | "current" | "failed" | "next" }

/** How far a pull request is. CI is left out when it has no checks, and Review when GitHub asks for none. */
export function prStages(status: PrStatus): PrStage[] {
  if (status.state === "closed") return [{ key: "closed", label: "Closed", state: "failed" }];
  const merged = status.state === "merged";
  const stages: PrStage[] = [{ key: "open", label: status.state === "draft" ? "Draft" : "Open", state: status.state === "draft" ? "current" : "done" }];
  if (status.checks !== "none") stages.push({ key: "ci", label: status.checks === "failure" ? "CI failed" : status.checks === "pending" ? "CI running" : "CI passed", state: status.checks === "failure" ? "failed" : status.checks === "pending" && !merged ? "current" : "done" });
  if (status.review !== null) stages.push({ key: "review", label: status.review === "approved" ? "Approved" : status.review === "changes_requested" ? "Changes requested" : merged ? "Not reviewed" : "Needs review", state: status.review === "approved" ? "done" : status.review === "changes_requested" ? "failed" : merged ? "next" : "current" });
  stages.push({ key: "merged", label: merged ? "Merged" : "Not merged", state: merged ? "done" : "next" });
  return stages;
}

/** Where a pull request stands, in one of its stages: what stops it, else what it waits for, else the last stage it passed. */
export function prStanding(stages: readonly PrStage[]): PrStage | null {
  const passed = stages.filter((stage) => stage.state === "done");
  if (passed.at(-1)?.key === "merged") return passed.at(-1)!;
  return stages.find((stage) => stage.state === "failed") ?? stages.find((stage) => stage.state === "current") ?? passed.at(-1) ?? null;
}
