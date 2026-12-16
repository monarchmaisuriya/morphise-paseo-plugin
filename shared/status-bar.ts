import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const STATUS_ITEMS = ["usage", "focus", "awake", "branch", "pullRequest", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"] as const;
export type StatusItem = typeof STATUS_ITEMS[number];
export const STATUS_LABELS: Record<StatusItem, string> = { usage: "Provider usage", focus: "Focus mode", awake: "Keep awake", branch: "Branch", pullRequest: "Pull request", ports: "Agent ports", connection: "Connection", memory: "Application memory", cliUpdates: "CLI updates", changes: "Uncommitted changes", tokensToday: "Tokens today" };
type Group = "left" | "centre" | "right";
const item = (id: StatusItem, group: Group, visible = true) => ({ id, visible, group, action: "details" as "details" | "settings" | "none" });
export const statusBarSchema = z.object({
  // On unless this device saved it off: a saved document always holds its own value.
  enabled: z.boolean().default(true),
});
export const statusBarSettings = defineSettings({ id: "status-bar", scope: "device", version: 1, schema: statusBarSchema });

// The bar's look and items are fixed. Activity and today's counts sit at the left end, where-you-are facts (listening ports,
// the host) at the right, so the bar spans the window like a status bar. Memory and CLI updates have no data source and stay
// hidden; a press on an item opens its details.
export const STATUS_LOOK = {
  height: 24 as 24 | 28 | 32,
  textSize: 11 as 11 | 12 | 13,
  iconSize: 12 as 12 | 14 | 16,
  gap: 8,
  padding: 8,
  display: "both" as "both" | "icons" | "labels",
  separator: "none" as "none" | "line" | "dot",
  border: true,
  muted: false,
  precision: 0 as 0 | 1,
  refreshSeconds: 60,
  unavailable: "hide" as "show" | "hide",
  items: [item("usage", "left"), item("focus", "left"), item("awake", "left"), item("branch", "left"), item("pullRequest", "left"), item("changes", "left"), item("ports", "right"), item("connection", "right"), item("memory", "right", false), item("cliUpdates", "right", false), item("tokensToday", "left")],
};
export type StatusBarSettings = z.output<typeof statusBarSchema> & typeof STATUS_LOOK;
export const STATUS_DEFAULTS: StatusBarSettings = { ...statusBarSchema.parse({}), ...STATUS_LOOK };

const DAY_START = (now: number) => { const day = new Date(now); day.setHours(0, 0, 0, 0); return +day; };
/** The start of the local day `now` falls in, and of the next one. */
export const localDay = (now: number) => { const from = DAY_START(now); const next = new Date(from); next.setDate(next.getDate() + 1); return { from, to: +next }; };

// Paseo's workspace `status`: "attention" is finished and not yet seen, "done" finished and seen. Seeing it stamps a new
// `statusEnteredAt`, so a workspace counts only when its last prompt was also today: one finished yesterday and opened
// today is not counted again.
const FINISHED = new Set(["attention", "done"]);

type FinishFields = { status: string; statusEnteredAt: string | null; lastPromptAt: string | null };

/** Whether a workspace finished today (local day): finished since midnight, after a prompt sent today. */
export function finishedToday(workspace: FinishFields, now: number): boolean {
  if (!FINISHED.has(workspace.status) || !workspace.statusEnteredAt || !workspace.lastPromptAt) return false;
  const { from } = localDay(now);
  const entered = Date.parse(workspace.statusEnteredAt), prompted = Date.parse(workspace.lastPromptAt);
  return entered >= from && prompted >= from && prompted <= entered;
}

/** Uncommitted changes as the bar shows them: "+2.1k −110", or "No changes". */
export function changesText(diff: { additions: number; deletions: number } | null): string {
  if (!diff || (diff.additions === 0 && diff.deletions === 0)) return "No changes";
  const short = (count: number) => (count >= 1000 ? `${count >= 10000 ? Math.floor(count / 1000) : Math.floor(count / 100) / 10}k` : String(count));
  return `+${short(diff.additions)} \u2212${short(diff.deletions)}`;
}

/** A token count as the status bar shows it: "950", "1.2k", "24k", "240M". */
export function compactTokens(count: number): string {
  const units: [number, string][] = [[1e9, "B"], [1e6, "M"], [1e3, "k"]];
  for (const [size, unit] of units) if (count >= size) { const value = count / size; return `${value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value)}${unit}`; }
  return String(Math.max(0, Math.floor(count)));
}

/** The branch as the bar shows it, with commits to push (↑) and to pull (↓): "fix ↑2 ↓3". */
export function branchText(branch: string, ahead: number | null, behind: number | null): string {
  return [branch, ahead ? `\u2191${ahead}` : "", behind ? `\u2193${behind}` : ""].filter(Boolean).join(" ");
}

interface PullRequestFacts {
  number: number | null;
  title: string;
  state: "open" | "draft" | "merged" | "closed";
  checks: "success" | "pending" | "failure" | "none";
  review: "pending" | "approved" | "changes_requested" | null;
  mergeable: "mergeable" | "conflicting" | "unknown";
  checkRuns: readonly { name: string; status: "success" | "failure" | "pending" | "skipped" | "cancelled" }[];
}
const CI_SHORT = { success: "CI passed", pending: "CI running", failure: "CI failed", none: "" } as const;
const REVIEW = { pending: "review pending", approved: "approved", changes_requested: "changes requested" } as const;

/** A pull request as the bar shows it: "#1017 open · conflicts · CI failed", and its details line. */
export function pullRequestReading(pr: PullRequestFacts): { text: string; detail: string } {
  const live = pr.state === "open" || pr.state === "draft";
  const conflicts = live && pr.mergeable === "conflicting";
  // A finished pull request's checks no longer matter for the bar; a pending one would read as still running.
  const ciShort = live || pr.checks === "failure" ? CI_SHORT[pr.checks] : "";
  const text = [`${pr.number ? `#${pr.number} ` : ""}${pr.state}`, conflicts ? "conflicts" : "", ciShort].filter(Boolean).join(" \u00b7 ");
  const merge = live ? (pr.mergeable === "conflicting" ? "has merge conflicts" : pr.mergeable === "mergeable" ? "merges cleanly" : "") : "";
  const facts = [pr.state, pr.review ? REVIEW[pr.review] : "", merge].filter(Boolean).join(", ");
  const total = pr.checkRuns.length;
  const failed = pr.checkRuns.filter((run) => run.status === "failure");
  const count = (status: string) => pr.checkRuns.filter((run) => run.status === status).length;
  const ci = total === 0 ? "no checks"
    : failed.length ? `${failed.length} of ${total} checks failed (${failed.map((run) => run.name).join(", ")})`
    : count("pending") ? `${count("pending")} of ${total} checks running`
    : `${count("success")} of ${total} checks passed`;
  return { text, detail: `${pr.title || "Pull request"}: ${facts}. CI: ${ci}.` };
}
