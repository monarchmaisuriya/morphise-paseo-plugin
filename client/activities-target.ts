import type { PluginWorkspaceLayoutState } from "@getpaseo/plugin/client";
import type { BriefView } from "../shared/chat-brief";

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
