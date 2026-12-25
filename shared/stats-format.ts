import type { ChatTools, NamedUseRow } from "./activity";
import { cacheHitShare, outputSpeed, type SessionCounters, type StatsReadResult, timeToFirstToken, totalTokens, type TurnReading, uncachedInput } from "./stats";

// How the session stats read in the pills, popovers, panel and details pane. A reading the log cannot give is "-".

const formatCount = (count: number) => String(count).replace(/\B(?=(\d{3})+$)/g, ",");

export function formatTokens(count: number): string {
  if (count < 1000) return String(count);
  // Each unit ends where its rounded number would reach 1000.
  if (count < 999_950) return `${(count / 1000).toFixed(1)}k`;
  if (count < 999_950_000) return `${(count / 1_000_000).toFixed(1)}M`;
  return `${(count / 1_000_000_000).toFixed(1)}B`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "-";
  if (ms < 999.5) return `${Math.round(ms)} ms`;
  if (ms < 59_950) return `${(ms / 1000).toFixed(1)} s`;
  const seconds = Math.round(ms / 1000);
  if (seconds >= 3600) { const minutes = Math.round(seconds / 60); return `${formatCount(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, "0")}m`; }
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
}

export function formatSpeed(tokensPerSecond: number | null): string {
  return tokensPerSecond === null ? "-" : `${Math.round(tokensPerSecond)} t/s`;
}

// A share just under 1 reads 99.9%, so only a full cache hit reads 100%.
export function formatShare(share: number | null): string {
  if (share === null) return "-";
  if (share >= 1) return "100%";
  return `${Math.min(Math.floor(share * 1000) / 10, 99.9)}%`;
}

export type Row = readonly [label: string, value: string];

export function activityRows(stats: SessionCounters): Row[] {
  return [
    ["Turns", formatCount(stats.turns)],
    ["Model steps", formatCount(stats.steps)],
    ["Model time", formatDuration(stats.modelMs || null)],
    ["Tool time", formatDuration(stats.toolMs || null)],
    ["Time to first token", formatDuration(timeToFirstToken(stats))],
    ["Output speed", formatSpeed(outputSpeed(stats))],
  ];
}

export function usageRows(stats: SessionCounters): Row[] {
  return [
    ["Total tokens", formatTokens(totalTokens(stats))],
    ["Cache hit", formatShare(cacheHitShare(stats))],
    ["Uncached input", formatTokens(uncachedInput(stats))],
    ["Cache read", formatTokens(stats.cachedTokens)],
    ...(stats.cacheWriteTokens > 0 ? [["Cache write", formatTokens(stats.cacheWriteTokens)] as const] : []),
    ["Output", formatTokens(stats.outputTokens)],
  ];
}

// What the chat did with tools (Activity by koinzhang, MIT, see NOTICE.md): counts from its log.
export function toolsRows(tools: ChatTools): Row[] {
  return [
    ["Prompts", formatCount(tools.prompts)],
    ["Skills", formatCount(tools.skillCalls)],
    ["MCP", tools.mcpFailures ? `${formatCount(tools.mcpCalls)} (${formatCount(tools.mcpFailures)} failed)` : formatCount(tools.mcpCalls)],
    ["Shell", formatCount(tools.shellCalls)],
    ["File reads", formatCount(tools.fileReads)],
    ["File writes", formatCount(tools.fileWrites)],
    ["Tools explored", String(tools.toolsExplored)],
  ];
}

// What a pill says: the reading at a glance, or why there is none.
export function pillLabel(kind: "activity" | "usage", result: StatsReadResult | null): string {
  if (!result) return "…";
  if (result.status === "error") return "Log unreadable";
  if (result.status === "unavailable") return "No stats";
  const { stats } = result;
  return kind === "activity" ? `${plural(stats.steps, "step")} · ${formatSpeed(outputSpeed(stats))}` : `${formatTokens(totalTokens(stats))} · ${formatShare(cacheHitShare(stats))} cached`;
}


// The strip under the message box: both pills' readings in one line, or why there is none.
export function stripText(result: StatsReadResult | null): string {
  if (!result || result.status !== "ready") return pillLabel("usage", result);
  return `${pillLabel("activity", result)}   ${pillLabel("usage", result)}`;
}

// The chat a message box belongs to, from Paseo's selected tab (data-testid "workspace-tab-agent_<id>"); null otherwise.
export function agentIdFromTab(testId: string | null | undefined): string | null {
  const prefix = "workspace-tab-agent_";
  return testId?.startsWith(prefix) ? testId.slice(prefix.length) || null : null;
}

// How the cache hit reads: most input from the cache is good, half or more is fair, less is poor (paying for new input).
export function cacheHitTone(share: number): "good" | "fair" | "poor" {
  return share >= 0.8 ? "good" : share >= 0.5 ? "fair" : "poor";
}

// Where a chat's tokens went, for the Stats panel's bar: read from the cache, written to it, output, and input
// neither read from nor written to the cache. They add up to the total (input, cache included, plus output).
export type TokenPartKey = "cacheRead" | "cacheWrite" | "output" | "newInput";
export interface TokenPart {
  key: TokenPartKey;
  label: string;
  tokens: number;
  // Of the total, 0 to 1 (0 when there are no tokens).
  share: number;
}
export function tokenParts(stats: Pick<SessionCounters, "inputTokens" | "cachedTokens" | "cacheWriteTokens" | "outputTokens">): TokenPart[] {
  const total = totalTokens(stats);
  const parts: [TokenPartKey, string, number][] = [
    ["cacheRead", "Cache read", stats.cachedTokens],
    ["cacheWrite", "Cache write", stats.cacheWriteTokens],
    ["output", "Output", stats.outputTokens],
    ["newInput", "New input", uncachedInput(stats)],
  ];
  return parts.map(([key, label, tokens]) => ({ key, label, tokens, share: total > 0 ? tokens / total : 0 }));
}

const plural = (count: number, word: string) => `${formatCount(count)} ${word}${count === 1 ? "" : "s"}`;
// Readings on one line, which breaks between them and never between a number and its unit.
const readings = (items: readonly (string | null)[]) => items.flatMap((item) => (item ? [item.replaceAll(" ", "\u00a0")] : [])).join(" · ");

// The Activities card's pace line: turns, steps, then first token and speed when the log gives them.
export function paceLine(stats: SessionCounters): string {
  const ttft = timeToFirstToken(stats);
  const speed = outputSpeed(stats);
  return readings([plural(stats.turns, "turn"), plural(stats.steps, "step"), ttft === null ? null : `${formatDuration(ttft)} first token`, speed === null ? null : formatSpeed(speed)]);
}

// The Activities card's time line: model time and tool time, or null when neither was measured.
export function timeLine(stats: SessionCounters): string | null {
  return stats.modelMs + stats.toolMs > 0 ? readings([`Model ${formatDuration(stats.modelMs || null)}`, `Tools ${formatDuration(stats.toolMs || null)}`]) : null;
}

// The Stats page's turn table, most recent turn first. `took`: from the turn's opening line to its last counted line.
export interface TurnRow {
  turn: number;
  startAt: number;
  took: string;
  steps: number;
  tokens: string;
  cacheHit: string;
  model: string;
  tools: string;
}
export function turnRows(turns: readonly TurnReading[]): TurnRow[] {
  return [...turns].reverse().map((turn) => ({
    turn: turn.turn,
    startAt: turn.startAt,
    took: formatDuration(turn.endAt > turn.startAt ? turn.endAt - turn.startAt : null),
    steps: turn.steps,
    tokens: formatTokens(totalTokens(turn)),
    cacheHit: formatShare(cacheHitShare(turn)),
    model: formatDuration(turn.modelMs || null),
    tools: formatDuration(turn.toolMs || null),
  }));
}

// Model time against tool time, as shares of their sum; null when neither was measured.
export function timeSplit(stats: SessionCounters): { modelShare: number } | null {
  const sum = stats.modelMs + stats.toolMs;
  return sum > 0 ? { modelShare: stats.modelMs / sum } : null;
}

// Skills and MCP tools in one list, most used first (then most recent), each marked with its kind.
export type RankedUse = NamedUseRow & { kind: "skill" | "mcp" };
export function rankedUses(tools: ChatTools): RankedUse[] {
  return [...tools.skills.map((use) => ({ ...use, kind: "skill" as const })), ...tools.mcp.map((use) => ({ ...use, kind: "mcp" as const }))].sort((a, b) => b.count - a.count || b.lastAt - a.lastAt || a.name.localeCompare(b.name));
}
