import type { ChatSettings } from "./chat-view";
import { POLISH_DEFAULTS } from "./polish/prefs";

// Features ported from other Paseo plugins. Each has a switch in Settings, stored in `chat.polish`.
// Phone notify is off until turned on, because it sends chat text to Expo's push service.
export const EXTRAS = [
  { key: "artifacts", title: "Project artifacts", info: "What agents saved, listed in Activities: reports, notes, images and sheets. Agents get tools to save, list and read them." },
  { key: "folder", title: "Folder", info: "A file explorer panel: open files in tabs, compare them, upload, paste from the clipboard, move to trash, and open a terminal or the system file manager at a folder." },
  { key: "a2ui", title: "Agent UI cards", info: "New agents get a tool to show forms, buttons and cards in the chat, and you answer through them. Cards in earlier chats stay visible when this is off." },
  { key: "notes", title: "Notes pill", info: "A Notes pill above each chat's message box: Markdown notes for the chat, its workspace and its project, one tab each." },
  { key: "phoneNotify", title: "Phone notifications", info: "A push to the Paseo phone app when an agent finishes, fails or needs permission. Sends the chat title and a short summary through Expo's push service." },
] as const;

export type ExtraKey = (typeof EXTRAS)[number]["key"];

export function extraOn(chat: ChatSettings | undefined, key: ExtraKey): boolean {
  return chat?.polish?.[key] ?? (POLISH_DEFAULTS[key] as boolean);
}
