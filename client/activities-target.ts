import type { PluginWorkspaceLayoutState } from "@getpaseo/plugin/client";
import type { Brief, BriefView, Turn } from "../shared/chat-brief";
import { summarizeToolCall, toolVerb } from "../shared/chat-view";
import { commandTitle } from "../shared/command-title";
import { hideSecrets } from "../shared/secret-text";

// What needs the person in a chat's Activities: prompts, questions and members waiting on them.
export function activitiesCount(view: BriefView | null): number {
  if (!view) return 0;
  return (view.brief ? view.brief.permissions.length + view.brief.questions.length : 0) + view.members.reduce((sum, member) => sum + member.needsYou, 0);
}

// The chat that Activities in the right sidebar shows: the chat tab with focus; while a file or other tab has focus,
// the chat it showed last, if still open; else the focused pane's last chat tab, then any open chat tab.
export function activitiesChat(state: PluginWorkspaceLayoutState, last: string | null): string | null {
  const chatOf = (tabId: string | null | undefined) => {
    const tab = state.tabs.find((candidate) => candidate.id === tabId);
    const agentId = tab?.panelId === "paseo/agent" ? tab.params.agentId : undefined;
    return typeof agentId === "string" ? agentId : null;
  };
  const focused = chatOf(state.focusedTabId);
  if (focused) return focused;
  const chats = state.tabs.filter((tab) => tab.panelId === "paseo/agent").map((tab) => chatOf(tab.id)).filter((id): id is string => id !== null);
  if (last && chats.includes(last)) return last;
  const pane = state.panes.find((candidate) => candidate.id === state.focusedPaneId);
  const inPane = pane ? [...pane.tabIds].reverse().map(chatOf).find((id): id is string => id !== null) : undefined;
  return inPane ?? chats[0] ?? null;
}

// Long plans show the step under way, the next ones and the last one done; Show all opens the rest. `keep` names steps
// that show either way, such as those holding a failure.
export const STEPS_SHOWN = 6;
export function shownSteps<Step extends { status: string }>(steps: readonly Step[], all: boolean, keep: readonly number[] = []): { step: Step; index: number }[] {
  const indexed = steps.map((step, index) => ({ step, index }));
  if (all || steps.length <= STEPS_SHOWN) return indexed;
  const current = steps.findIndex((step) => step.status !== "completed");
  const start = current === -1 ? steps.length - STEPS_SHOWN : Math.max(0, Math.min(current - 1, steps.length - STEPS_SHOWN));
  return indexed.filter(({ index }) => (index >= start && index < start + STEPS_SHOWN) || keep.includes(index));
}

/** The turns that have ended, newest first: while the chat works, its newest turn is what happens now. */
export const pastTurns = (brief: Pick<Brief, "state" | "activity">): Turn[] => (brief.state === "working" || brief.state === "waiting" ? brief.activity.slice(1) : brief.activity);

const UNNAMED: Partial<Record<string, string>> = { shell: "a command", read: "a file", edit: "a file", write: "a file" };
/** One line for a tool call, such as "Running npm test" or "Read api.ts"; null for anything else. */
export function actionLine(item: unknown): string | null {
  const call = summarizeToolCall(item);
  if (!call || !call.detail || !["shell", "read", "edit", "write", "search", "fetch"].includes(call.detail)) return null;
  const command = (item as { detail?: { command?: unknown } }).detail?.command;
  const subject = call.path ? call.path.split("/").at(-1)! : call.detail === "shell" && typeof command === "string" ? commandTitle(command) : call.subject;
  // While the call's input is still being written there is no command or file to name.
  return `${toolVerb(call) || call.name} ${subject || (call.detail && UNNAMED[call.detail]) || ""}`.trim();
}

/** The latest tool call since the last prompt, for a chat that was already working when its panel opened. */
export function latestAction(entries: readonly { item: unknown }[]): string | null {
  return latestActivity(entries)?.label ?? null;
}

export interface CurrentActivity { label: string; detail: string }

/** Keep the full safe input beside the compact label so expansion never reconstructs a shortened command. */
export function currentActivity(item: unknown): CurrentActivity | null {
  const label = actionLine(item);
  if (!label) return null;
  const detail = (item as { detail?: { command?: unknown; filePath?: unknown; query?: unknown; url?: unknown } }).detail;
  const raw = detail?.command ?? detail?.filePath ?? detail?.query ?? detail?.url;
  return { label: hideSecrets(label), detail: hideSecrets(typeof raw === "string" && raw.trim() ? raw : label) };
}

export function latestActivity(entries: readonly { item: unknown }[]): CurrentActivity | null {
  for (const { item } of [...entries].reverse()) {
    const type = (item as { type?: string } | null)?.type;
    if (type === "user_message") return null;
    if (type === "tool_call") return currentActivity(item);
  }
  return null;
}

/** What a list of pull requests shows before "Show all": every open one, and the newest finished ones. */
export const FINISHED_PRS_SHOWN = 5;
export function shownPrs<Pr extends Brief["prs"][number]>(prs: readonly Pr[], finished: (pr: Pr) => boolean, all: boolean): Pr[] {
  const newest = [...prs].reverse();
  const done = newest.filter(finished);
  return [...newest.filter((pr) => !finished(pr)), ...(all ? done : done.slice(0, FINISHED_PRS_SHOWN))];
}

const callPriority = ["failed", "unknown", "running", "canceled", "completed"] as const;
export interface ProviderCall { id: string; title: string; status: typeof callPriority[number] }

export function callHistory(calls: readonly ProviderCall[]) {
  const rows = [...calls].reverse().sort((a, b) => callPriority.indexOf(a.status) - callPriority.indexOf(b.status));
  const first = rows[0]?.status;
  const count = rows.filter(call => call.status === first).length;
  const more = rows.length - count;
  const summary = first ? `${count} ${first}${more ? ` · ${more} more` : ""}` : "";
  return { rows, summary, failed: first === "failed" ? count : 0, completed: first === "completed" };
}

/** A provider call ID identifies activity, not an addressable Paseo chat. */
export function providerCall(item: unknown): ProviderCall | null {
  const call = item as { type?: string; callId?: unknown; status?: string; detail?: { type?: string; subAgentType?: unknown } } | null;
  if (call?.type !== "tool_call" || call.detail?.type !== "sub_agent" || typeof call.callId !== "string" || !call.callId.trim()) return null;
  const name = call.detail.subAgentType;
  const status = callPriority.find(value => value === call.status) ?? "unknown";
  return { id: call.callId, title: typeof name === "string" && name.trim() ? name.trim() : "Sub-agent", status };
}

export function recentCalls(older: readonly ProviderCall[], newer: readonly ProviderCall[]): ProviderCall[] {
  const calls = new Map<string, ProviderCall>();
  for (const call of [...older, ...newer]) {
    calls.delete(call.id);
    calls.set(call.id, call);
  }
  return [...calls.values()].slice(-50);
}
