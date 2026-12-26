import type { Brief } from "./chat-brief";

export interface BriefPill { key: string; text: string; tone: "success" | "warning" | "danger" | "muted" }

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

/** The short facts under a chat's title, most pressing first. Give it the brief with dismissed items taken out. */
export function briefPills(brief: Brief): BriefPill[] {
  const pills: BriefPill[] = [];
  const turn = brief.activity[0]?.turnId ?? null;
  // An older turn's failure stays listed below, but it says nothing about how the chat stands now.
  const failed = brief.failed.filter((item) => turn !== null && item.turnId === turn);
  const onlyTests = brief.tests?.outcome === "failed" && failed.length === 1 && failed[0]!.command === brief.tests.command;
  if (failed.length && !onlyTests) pills.push({ key: "failed", text: `${count(failed.length, "command")} failed`, tone: "danger" });
  if (brief.tests) pills.push({ key: "tests", text: `Last tests ${brief.tests.outcome}`, tone: brief.tests.outcome === "passed" ? "success" : "danger" });
  if (brief.prs.length > 0 && brief.prs.every((pr) => pr.status)) {
    const merged = brief.prs.filter((pr) => pr.status?.state === "merged").length;
    if (merged) pills.push({ key: "merged", text: merged === 1 && brief.prs.length === 1 ? "1 merged" : `${merged} of ${brief.prs.length} merged`, tone: merged === brief.prs.length ? "success" : "warning" });
  }
  const settled = brief.state !== "working" && brief.state !== "waiting";
  if (brief.edits === null) for (const label of brief.labels.filter((value) => !value.endsWith("steps done"))) pills.push({ key: label, text: label, tone: "muted" });
  // No edit seen is not "no edits": the shell can change files too, so then nothing is said.
  else if (settled && (brief.edits || brief.readOnly)) pills.push({ key: "edits", text: brief.edits ? count(brief.edits, "file change") : "Read only", tone: "muted" });
  const repos = new Set(brief.prs.map((pr) => pr.repo)).size;
  if (repos > 1) pills.push({ key: "repos", text: count(repos, "repo"), tone: "muted" });
  return pills;
}
