import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { chatIndicator, type ChatStatusFields } from "./chat-status";
import { QUICK_CHAT_KEY } from "./quick-chat";

export const quickChatSidebarSettings = defineSettings({ id: "quick-chat-sidebar", scope: "device", version: 1, schema: z.object({
  enabled: z.boolean().default(true),
  // No longer read: the viewport is fixed at five rows. Kept so older clients still parse saved settings.
  count: z.int().min(1).max(20).default(3),
  sort: z.enum(["recent", "oldest", "title"]).default("recent"),
  window: z.enum(["all", "24h", "48h", "7d", "30d"]).default("all"),
}) });
export type QuickChatSidebarOptions = z.output<typeof quickChatSidebarSettings.schema>;
export const QUICK_CHAT_WINDOWS = [{ value: "all", label: "All time" }, { value: "24h", label: "24 hours" }, { value: "48h", label: "48 hours" }, { value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }] as const;
export const QUICK_CHAT_SORTS = [{ value: "recent", label: "Most recent activity" }, { value: "oldest", label: "Oldest activity" }, { value: "title", label: "Title A-Z" }] as const;
export interface SidebarQuickChat {
  id: string;
  hostId: string;
  workspaceId: string;
  parentAgentId: string | null;
  metadata: Readonly<Record<string, unknown>>;
  title: string | null;
  provider: string;
  lastActivityAt: string;
}
export function sidebarQuickChat(chat: SidebarQuickChat, window: QuickChatSidebarOptions["window"], now: number): boolean {
  if (!chat.workspaceId || chat.parentAgentId !== null || chat.metadata?.[QUICK_CHAT_KEY] !== true) return false;
  if (window === "all") return true;
  const hours = { "24h": 24, "48h": 48, "7d": 168, "30d": 720 }[window];
  const at = Date.parse(chat.lastActivityAt);
  return Number.isFinite(at) && at <= now && at >= now - hours * 3600000;
}
export function compareSidebarQuickChats(sort: QuickChatSidebarOptions["sort"], now: number) {
  return (left: SidebarQuickChat, right: SidebarQuickChat) => {
    const tie = () => left.hostId.localeCompare(right.hostId) || left.id.localeCompare(right.id);
    if (sort === "title") return (left.title || left.provider).localeCompare(right.title || right.provider) || tie();
    const a = Date.parse(left.lastActivityAt), b = Date.parse(right.lastActivityAt);
    const validA = Number.isFinite(a) && a <= now, validB = Number.isFinite(b) && b <= now;
    if (validA !== validB) return validA ? -1 : 1;
    return (validA && validB ? (sort === "recent" ? b - a : a - b) : 0) || tie();
  };
}

// What a Quick Chat adds to the header's live counts, by the same rule as its row's indicator. Paseo's plugin
// snapshots carry no permission requests, so the caller passes the attention store's answer.
// The header counts every state a Quick Chat row shows with a coloured mark, so a state seen in the list is never missing above it:
// waiting on the user, failed, working, and finished but not yet seen. Done (seen) chats are not counted.
export const QUICK_CHAT_ACTIVITIES = ["waiting", "failed", "working", "unread"] as const;
export type QuickChatActivity = (typeof QUICK_CHAT_ACTIVITIES)[number];
export function quickChatActivity(chat: ChatStatusFields, waitingForPermission: boolean): QuickChatActivity | null {
  const indicator = waitingForPermission ? "needs_input" : chatIndicator(chat);
  return indicator === "needs_input" ? "waiting" : indicator === "failed" ? "failed" : indicator === "running" ? "working" : indicator === "attention" ? "unread" : null;
}
