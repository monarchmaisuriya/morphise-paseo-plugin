/// <reference types="node" />
// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { execCommand } from "@getpaseo/plugin/server";
import { PrRefSchema, PrSnapshotSchema, PrUrlSchema, type Check, type PrRef, type PrSnapshot } from "../../shared/auto-fix/types";

export class GhUnavailableError extends Error {
  constructor(message: string, readonly fix: string) { super(message); this.name = "GhUnavailableError"; }
}

export const SNAPSHOT_QUERY = `query($owner:String!,$name:String!,$number:Int!) {
  repository(owner:$owner,name:$name) { pullRequest(number:$number) {
    state isDraft headRefOid mergeable mergeStateStatus reviewDecision
    commits(last:1) { nodes { commit { statusCheckRollup { contexts(first:100) { pageInfo { hasNextPage } nodes {
      __typename
      ... on CheckRun { id name status conclusion detailsUrl startedAt checkSuite { workflowRun { databaseId } } }
      ... on StatusContext { id context state targetUrl createdAt }
    } } } } } }
    reviews(last:100) { pageInfo { hasPreviousPage } nodes { id author { login __typename } state body submittedAt } }
    reviewThreads(last:100) { pageInfo { hasPreviousPage } nodes { id isResolved isOutdated path line
      comments(last:50) { pageInfo { hasPreviousPage } nodes { id author { login __typename } body createdAt } }
    } }
    comments(last:100) { pageInfo { hasPreviousPage } nodes { id author { login __typename } body createdAt } }
  } }
}`;

async function gh(cwd: string, args: string[], timeout = 60_000): Promise<string> {
  try { return (await execCommand("gh", args, { cwd, timeout, maxBuffer: 8 * 1024 * 1024 })).stdout; }
  catch (error) { throw classifyGhError(error); }
}

export function classifyGhError(error: unknown): Error {
  const err = error as { code?: unknown; stderr?: unknown; message?: unknown };
  if (err.code === "ENOENT") return new GhUnavailableError("The GitHub CLI (gh) is not on the daemon's PATH.", "Install gh from https://cli.github.com and reload Morphise");
  const stderr = typeof err.stderr === "string" ? err.stderr : "";
  if (err.code === 4 || /gh auth login|not logged in|authentication required|bad credentials|HTTP 401/i.test(stderr)) return new GhUnavailableError("gh is not authenticated.", "Run gh auth login on the daemon machine");
  return new Error(`gh failed: ${stderr.trim().split("\n")[0] || (typeof err.message === "string" ? err.message : "unknown error")}`);
}

export async function resolvePr(cwd: string, prUrl?: string): Promise<PrRef | null> {
  if (prUrl !== undefined) PrUrlSchema.parse(prUrl);
  let stdout: string;
  try { stdout = await gh(cwd, ["pr", "view", ...(prUrl ? [prUrl] : []), "--json", "number,url,headRefName,baseRefName"]); }
  catch (error) {
    if (!(error instanceof GhUnavailableError) && /no pull requests found/i.test(error instanceof Error ? error.message : "")) return null;
    throw error;
  }
  return parsePrView(JSON.parse(stdout));
}

export function parsePrView(json: { number: number; url: string; headRefName: string; baseRefName: string }): PrRef {
  const url = PrUrlSchema.parse(json.url);
  const [, owner, repo, , number] = new URL(url).pathname.split("/");
  if (Number(number) !== json.number) throw new Error("GitHub PR URL and number disagree");
  return PrRefSchema.parse({ owner, repo, number: json.number, url, headRef: json.headRefName, baseRef: json.baseRefName });
}

export async function fetchSnapshot(cwd: string, pr: PrRef): Promise<PrSnapshot> {
  const stdout = await gh(cwd, ["api", "graphql", "--hostname", "github.com", "-f", `query=${SNAPSHOT_QUERY}`, "-f", `owner=${pr.owner}`, "-f", `name=${pr.repo}`, "-F", `number=${pr.number}`]);
  return parseSnapshot(JSON.parse(stdout), new Date().toISOString());
}

interface Author { login: string; __typename: string }
interface Comment { id: string; author: Author | null; body: string; createdAt: string }
interface Connection<T> { nodes: T[]; pageInfo: { hasPreviousPage?: boolean; hasNextPage?: boolean } }
interface Context {
  __typename: string; id: string; name?: string; status?: string; conclusion?: string | null; detailsUrl?: string | null; startedAt?: string | null;
  checkSuite?: { workflowRun: { databaseId: number } | null } | null;
  context?: string; state?: string; targetUrl?: string | null; createdAt?: string;
}
export interface SnapshotResponse {
  errors?: { message: string }[];
  data?: { repository: { pullRequest: {
    state: string; isDraft: boolean; headRefOid: string; mergeable: string; mergeStateStatus: string; reviewDecision: string | null;
    commits: { nodes: { commit: { statusCheckRollup: { contexts: Connection<Context> } | null } }[] };
    reviews: Connection<{ id: string; author: Author | null; state: string; body: string; submittedAt: string | null }>;
    reviewThreads: Connection<{ id: string; isResolved: boolean; isOutdated: boolean; path: string; line: number | null; comments: Connection<Comment> }>;
    comments: Connection<Comment>;
  } | null } | null };
}
function complete<T>(connection: Connection<T>): T[] {
  if (connection.pageInfo.hasNextPage || connection.pageInfo.hasPreviousPage) throw new GhUnavailableError("PR exceeds the Auto-fix snapshot limit; no partial snapshot was acted on.", "Handle this PR manually or reduce its activity before re-enabling Auto-fix");
  return connection.nodes;
}
const author = (a: Author | null) => ({ author: a?.login ?? "ghost", authorIsBot: a?.__typename === "Bot" || (a?.login.endsWith("[bot]") ?? false) });
const comment = (c: Comment) => ({ id: c.id, ...author(c.author), body: c.body, createdAt: c.createdAt });
const statuses: Record<string, Check["status"]> = { COMPLETED: "completed", IN_PROGRESS: "in_progress", PENDING: "pending", QUEUED: "queued", WAITING: "queued", REQUESTED: "queued" };
const conclusions: Record<string, Check["conclusion"]> = { SUCCESS: "success", FAILURE: "failure", STARTUP_FAILURE: "failure", CANCELLED: "cancelled", TIMED_OUT: "timed_out", ACTION_REQUIRED: "action_required", NEUTRAL: "neutral", SKIPPED: "skipped", STALE: "skipped" };

export function parseSnapshot(json: SnapshotResponse, fetchedAt: string): PrSnapshot {
  if (json.errors?.length) throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join("; ")}`);
  const pr = json.data?.repository?.pullRequest;
  if (!pr) throw new Error("GitHub returned no pull request");
  const latest = new Map<string, { check: Check; at: string }>();
  const contexts = pr.commits.nodes[0]?.commit.statusCheckRollup?.contexts;
  for (const c of contexts ? complete(contexts) : []) {
    let check: Check;
    if (c.__typename === "CheckRun") {
      if (!c.status || !statuses[c.status] || (c.conclusion && !(c.conclusion in conclusions))) throw new Error(`Unknown GitHub check state: ${c.status}/${c.conclusion}`);
      const run = c.checkSuite?.workflowRun?.databaseId;
      check = { id: c.id, name: c.name ?? "", status: statuses[c.status], conclusion: c.conclusion ? conclusions[c.conclusion] : null, detailsUrl: c.detailsUrl ?? null, ...(run ? { workflowRunId: String(run) } : {}) };
    } else if (c.__typename === "StatusContext") {
      if (!["SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED"].includes(c.state ?? "")) throw new Error(`Unknown GitHub commit status: ${c.state}`);
      const pending = c.state === "PENDING" || c.state === "EXPECTED";
      check = { id: c.id, name: c.context ?? "", status: pending ? "pending" : "completed", conclusion: pending ? null : c.state === "SUCCESS" ? "success" : "failure", detailsUrl: c.targetUrl ?? null };
    } else throw new Error(`Unknown GitHub check type: ${c.__typename}`);
    const at = c.startedAt ?? c.createdAt ?? "";
    if (!latest.has(check.name) || at >= latest.get(check.name)!.at) latest.set(check.name, { check, at });
  }
  return PrSnapshotSchema.parse({
    state: pr.state, isDraft: pr.isDraft, headSha: pr.headRefOid, mergeable: pr.mergeable, mergeStateStatus: pr.mergeStateStatus, reviewDecision: pr.reviewDecision || null,
    checks: [...latest.values()].map(({ check }) => check),
    reviews: complete(pr.reviews).filter((r) => r.state !== "PENDING").map((r) => ({ id: r.id, ...author(r.author), state: r.state, body: r.body, submittedAt: r.submittedAt ?? "" })),
    threads: complete(pr.reviewThreads).map((t) => ({ id: t.id, isResolved: t.isResolved, isOutdated: t.isOutdated, path: t.path, line: t.line, comments: complete(t.comments).map(comment) })),
    issueComments: complete(pr.comments).map(comment), fetchedAt,
  });
}

export async function currentLogin(cwd: string): Promise<string> {
  const login = (await gh(cwd, ["api", "--hostname", "github.com", "user", "--jq", ".login"])).trim();
  if (!login) throw new Error("GitHub returned an empty authenticated login");
  return login;
}

export async function fetchFailedLogs(cwd: string, pr: PrRef, checks: Check[], maxBytes: number): Promise<string> {
  const sections: { header: string; body: string }[] = [];
  const runs = new Map<string, string[]>();
  for (const c of checks) {
    if (c.workflowRunId) runs.set(c.workflowRunId, [...(runs.get(c.workflowRunId) ?? []), c.name]);
    else sections.push({ header: `## ${c.name}`, body: c.detailsUrl ?? "No log URL" });
  }
  for (const [id, names] of runs) {
    let body: string;
    try { body = cleanFailedLog(await gh(cwd, ["run", "view", id, "--log-failed", "-R", `github.com/${pr.owner}/${pr.repo}`], 120_000)); }
    catch (error) { body = `Logs unavailable: ${error instanceof Error ? error.message : String(error)}`; }
    sections.push({ header: `## ${names.join(", ")} (run ${id})`, body });
  }
  return formatFailedLogs(sections, maxBytes);
}

export function cleanFailedLog(log: string): string {
  const phase = new Map<string, "setup" | "steps" | "post">();
  const kept: string[] = [];
  let lastJob: string | undefined;
  for (const line of log.split("\n")) {
    const [job = "", step = "", ...rest] = line.split("\t");
    if (!rest.length || /^(Post |Set up job$|Complete job$)/.test(step)) continue;
    const message = rest.join("\t").replace(/^\S+Z /, "");
    if (step === "UNKNOWN STEP") {
      let current = phase.get(job) ?? "setup";
      if (current === "setup" && message.startsWith("##[group]Run ")) current = "steps";
      if (message.startsWith("Post job cleanup.")) current = "post";
      phase.set(job, current);
      if (current !== "steps") continue;
    }
    if (job !== lastJob) kept.push(`### ${job}`);
    lastJob = job;
    kept.push(message);
  }
  return kept.length ? kept.join("\n") : log;
}
export function formatFailedLogs(sections: { header: string; body: string }[], maxBytes: number): string {
  if (!sections.length) return "";
  const share = Math.floor(maxBytes / sections.length);
  return tailBytes(sections.map(({ header, body }) => `${header}\n${tailBytes(body.trimEnd(), Math.max(0, share - Buffer.byteLength(header) - 2))}\n`).join(""), maxBytes);
}
function tailBytes(text: string, maxBytes: number): string {
  const bytes = Buffer.from(text);
  if (bytes.length <= maxBytes) return text;
  const marker = "[...truncated]\n";
  const keep = maxBytes - Buffer.byteLength(marker);
  return keep <= 0 ? "" : marker + bytes.subarray(bytes.length - keep).toString("utf8").replace(/^�+/, "");
}
