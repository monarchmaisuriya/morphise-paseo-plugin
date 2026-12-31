import { z } from "zod";
import { PrUrlSchema } from "./auto-fix/types";
import { commandsIn } from "./test-run";

// The newest pull request a workspace's chats opened or linked, which the daemon keeps on the workspace's
// metadata under this key. Paseo knows only the checked-out branch's pull request; chats often open theirs
// from other worktrees, so the row, hover card, status bar and Checks panel follow this record first.
export const WORKSPACE_PR_KEY = "morphise.pr";
export const INDEPENDENT_BRANCH_KEY = "morphise.independentBranch";

const CheckRunSchema = z.object({
  name: z.string(),
  status: z.enum(["success", "failure", "pending", "skipped", "cancelled"]),
  url: z.string().nullable(),
  workflow: z.string().nullable(),
  duration: z.string().nullable(),
});

export const RecordedPrSchema = z.object({
  version: z.literal(1),
  url: PrUrlSchema,
  number: z.number().int().positive(),
  title: z.string(),
  // The pull request's own branch; null from records written before it was kept.
  headRef: z.string().nullable().default(null),
  state: z.enum(["open", "draft", "merged", "closed"]),
  checks: z.enum(["success", "pending", "failure", "none"]),
  review: z.enum(["pending", "approved", "changes_requested"]).nullable(),
  mergeable: z.enum(["mergeable", "conflicting", "unknown"]),
  checkRuns: z.array(CheckRunSchema),
  seenAt: z.string(),
  fetchedAt: z.string(),
});
export type RecordedPr = z.infer<typeof RecordedPrSchema>;
export type RecordedCheckRun = z.infer<typeof CheckRunSchema>;

/** A stored record, or null when the value is missing or not one Morphise wrote. */
export function readRecordedPr(value: unknown): RecordedPr | null {
  const parsed = RecordedPrSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Whether a recorded pull request can still change, so its status is worth checking again. */
export const stillOpen = (pr: Pick<RecordedPr, "state">) => pr.state === "open" || pr.state === "draft";

const LINK = /https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/([1-9][0-9]*)/g;

export interface PrLink { url: string; owner: string; repo: string; number: number; at: string | null }

const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null);

// The commands that print the link of the pull request they opened or edited. Any other command's links are only text it read (a file, a list).
const OWN_PR = /^(?:\S*\/)?gh\s+(?:(?:-R|--repo)\s+\S+\s+)?pr\s+(?:(?:-R|--repo)\s+\S+\s+)?(?:create|new|edit)(?=\s|$)(?!.*\s(?:--help|-h)(?=\s|$))/;

// Text a chat produced itself: its replies and its shell commands' output. The user's own messages are left
// out, so a link pasted to ask about someone else's pull request never becomes the workspace's.
function producedText(item: Record<string, unknown> | null, commandsOnly: boolean): string {
  if (!commandsOnly && item?.type === "assistant_message" && typeof item.text === "string") return item.text;
  if (item?.type !== "tool_call") return "";
  const detail = record(item.detail);
  if (detail?.type !== "shell" || typeof detail.output !== "string") return "";
  return !commandsOnly || (typeof detail.command === "string" && commandsIn(detail.command).some((ran) => OWN_PR.test(ran))) ? detail.output : "";
}

/** Pull request links in timeline entries, in timeline order, each cut to its base address. */
// commandsOnly: read only what commands that open or edit a pull request printed, not replies or other commands, which also quote other people's PRs.
export function extractPrLinks(entries: readonly unknown[], commandsOnly = false): PrLink[] {
  const links: PrLink[] = [];
  for (const entry of entries) {
    const value = record(entry);
    const at = typeof value?.timestamp === "string" ? value.timestamp : null;
    for (const match of producedText(record(value?.item), commandsOnly).matchAll(LINK)) {
      const [, owner, repo, number] = match;
      const url = `https://github.com/${owner}/${repo}/pull/${number}`;
      if (PrUrlSchema.safeParse(url).success) links.push({ url, owner: owner!, repo: repo!, number: Number(number), at });
    }
  }
  return links;
}

/** The last link in `owner/repo` (any case), or null. */
export function newestInRepo(links: readonly PrLink[], repository: string): PrLink | null {
  const wanted = repository.toLowerCase();
  for (let index = links.length - 1; index >= 0; index--) if (`${links[index]!.owner}/${links[index]!.repo}`.toLowerCase() === wanted) return links[index]!;
  return null;
}

// The `gh pr view --json` fields the record is built from.
export const GH_PR_FIELDS = "number,url,title,headRefName,state,isDraft,reviewDecision,mergeable,statusCheckRollup";

interface GhRollupNode { __typename?: string; name?: string; context?: string; status?: string; conclusion?: string | null; state?: string; detailsUrl?: string | null; targetUrl?: string | null; workflowName?: string | null; startedAt?: string | null; completedAt?: string | null }
export interface GhPrView { number: number; url: string; title: string; headRefName?: string; state: string; isDraft?: boolean; reviewDecision?: string | null; mergeable?: string; statusCheckRollup?: GhRollupNode[] | null }

// Paseo's check mapping (github-service.ts mapCheckRunStatus and mapStatusContextState), so a recorded pull
// request reads the same as the branch one.
function runStatus(node: GhRollupNode): RecordedCheckRun["status"] {
  if (node.__typename === "StatusContext") return node.state === "SUCCESS" ? "success" : node.state === "FAILURE" || node.state === "ERROR" ? "failure" : "pending";
  if (node.status !== "COMPLETED") return "pending";
  switch (node.conclusion) {
    case "SUCCESS": return "success";
    case "FAILURE": case "TIMED_OUT": case "ACTION_REQUIRED": return "failure";
    case "CANCELLED": return "cancelled";
    case "SKIPPED": case "NEUTRAL": return "skipped";
    default: return "pending";
  }
}

// As Paseo's formatDurationSeconds: "1h 2m 3s", "4m", "0s".
function duration(startedAt: string | null | undefined, completedAt: string | null | undefined): string | null {
  const start = startedAt ? Date.parse(startedAt) : NaN, end = completedAt ? Date.parse(completedAt) : NaN;
  if (!(start > 0) || !(end > 0) || end < start) return null;
  const total = Math.floor((end - start) / 1000);
  const parts = [[Math.floor(total / 3600), "h"], [Math.floor((total % 3600) / 60), "m"]].filter(([count]) => (count as number) > 0).map(([count, unit]) => `${count}${unit}`);
  if (total % 60 > 0 || parts.length === 0) parts.push(`${total % 60}s`);
  return parts.join(" ");
}

/** Paseo's overall checks status (forge-service.ts computeChecksStatus). */
export function overallChecks(runs: readonly RecordedCheckRun[]): RecordedPr["checks"] {
  if (runs.length === 0) return "none";
  if (runs.some((run) => run.status === "failure")) return "failure";
  if (runs.some((run) => run.status === "pending")) return "pending";
  return "success";
}

/** The record for one `gh pr view` answer. Throws when GitHub's answer is not a pull request Morphise can read. */
export function recordFromGh(view: GhPrView, seenAt: string, fetchedAt: string): RecordedPr {
  const byName = new Map<string, { run: RecordedCheckRun; at: string }>();
  for (const node of view.statusCheckRollup ?? []) {
    const name = node.__typename === "StatusContext" ? node.context : node.name;
    if (!name) continue;
    const run: RecordedCheckRun = { name, status: runStatus(node), url: node.detailsUrl ?? node.targetUrl ?? null, workflow: node.workflowName || null, duration: duration(node.startedAt, node.completedAt) };
    const at = node.completedAt ?? node.startedAt ?? "";
    const known = byName.get(name);
    if (!known || at >= known.at) byName.set(name, { run, at });
  }
  const checkRuns = [...byName.values()].map(({ run }) => run);
  const raw = view.state.toUpperCase();
  return RecordedPrSchema.parse({
    version: 1,
    url: view.url,
    number: view.number,
    title: view.title,
    headRef: view.headRefName || null,
    state: raw === "MERGED" ? "merged" : raw === "CLOSED" ? "closed" : view.isDraft ? "draft" : "open",
    checks: overallChecks(checkRuns),
    review: view.reviewDecision === "APPROVED" ? "approved" : view.reviewDecision === "CHANGES_REQUESTED" ? "changes_requested" : view.reviewDecision === "REVIEW_REQUIRED" ? "pending" : null,
    mergeable: view.mergeable === "MERGEABLE" ? "mergeable" : view.mergeable === "CONFLICTING" ? "conflicting" : "unknown",
    checkRuns,
    seenAt,
    fetchedAt,
  });
}
