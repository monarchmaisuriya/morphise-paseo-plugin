import type { PluginButton } from "@getpaseo/plugin/client";
import type { ChatSettings } from "../shared/chat-view";

export function detailWorkspaces(directory: { workspaces: readonly string[]; agents: readonly { workspaceId: string }[] }) {
  return [...new Set([...directory.workspaces, ...directory.agents.map((agent) => agent.workspaceId)])].sort();
}

export function timelineModeButton(chat: ChatSettings | undefined, update: (change: (chat: Record<string, unknown>) => void) => Promise<void>): PluginButton {
  const labels = { custom: "Custom", simple: "Simple", standard: "Standard", detailed: "Detailed" };
  const mode = chat?.polish?.timelineMode ?? "custom";
  return { title: `Conversation detail: ${labels[mode]} (active layout)`, label: labels[mode], icon: "ListCollapse", disabled: chat?.enabled === false, behavior: { kind: "menu", items: (["custom", "simple", "standard", "detailed"] as const).map((choice) => ({ kind: "item", id: choice, title: labels[choice], ...(choice === mode ? { icon: "Check" } : {}), behavior: { kind: "action", onPress: () => update((value) => {
    const polish = { ...(value.polish as Record<string, unknown> | undefined) };
    if (choice === "custom") delete polish.timelineMode;
    else polish.timelineMode = choice;
    value.polish = polish;
  }) } })) } };
}
