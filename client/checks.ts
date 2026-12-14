import type { CheckRun, PullRequestInfo } from "./workspaces";

// What the Checks panel asks the agent to fix: failing or canceled checks, requested changes and
// merge conflicts. The agent fetches the details itself (it has the repository and the gh CLI);
// the plugin only names what Paseo already reports.

export function needsWork(pr: PullRequestInfo): { failing: CheckRun[]; changesRequested: boolean; conflicts: boolean } {
  return {
    failing: pr.checkRuns.filter((run) => run.status === "failure" || run.status === "cancelled"),
    changesRequested: pr.review === "changes_requested",
    conflicts: pr.mergeable === "conflicting",
  };
}

// The message put in the chat's message box; null when nothing needs fixing. A pull request on another branch than the
// workspace's checkout (one its chats opened from another worktree) says so, so the fix lands on that branch.
export function fixRequest(pr: PullRequestInfo, checkoutBranch: string | null = null): string | null {
  const { failing, changesRequested, conflicts } = needsWork(pr);
  if (!failing.length && !changesRequested && !conflicts) return null;
  const name = pr.number ? `#${pr.number}` : "this branch's pull request";
  const lines = [`The pull request ${name} (${pr.url}) needs work:`];
  if (failing.length) lines.push(`- Failing checks: ${failing.map((run) => (run.workflow ? `${run.name} (${run.workflow})` : run.name)).join(", ")}`);
  if (changesRequested) lines.push("- A reviewer requested changes");
  if (conflicts) lines.push("- It has merge conflicts with its base branch");
  const look = pr.number ? ` (for example \`gh pr checks ${pr.number}\` and \`gh pr view ${pr.number} --comments\`)` : "";
  const elsewhere = pr.headRef && checkoutBranch !== null && pr.headRef !== checkoutBranch;
  lines.push(elsewhere
    ? `Its branch is \`${pr.headRef}\`, not this checkout's \`${checkoutBranch}\`: work in a checkout of \`${pr.headRef}\` (for example \`gh pr checkout ${pr.number ?? pr.url}\` in a separate worktree). Read the details${look}, fix them there, and push to \`${pr.headRef}\`.`
    : `Read the details${look}, fix them, and push.`);
  return lines.join("\n");
}
