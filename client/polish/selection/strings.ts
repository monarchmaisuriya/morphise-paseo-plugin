// English selection-bar and side-chat messages.
// Kept beside the bar rather than in shared/polish/i18n.ts because no other part uses them.
import { currentLanguage, type Language } from "../i18n";

const EN = {
  quote: "Quote",
  quoteTitle: "Quote into the message box",
  reply: "Reply",
  replyTitle: "Reply to this passage",
  side: "Side chat",
  sideTitle: "Ask about this in a side chat",
  copy: "Copy",
  copied: "Copied",
  text: "Text",
  textTitle: "Copy as plain text",
  markdown: "Markdown",
  markdownTitle: "Copy as Markdown",
  bookmarkTitle: "Bookmark this passage",
  bookmarked: "Bookmarked",
  cancel: "Cancel",
  add: "Add to chat",
  send: "Send",
  ask: "Ask",
  replyPlaceholder: "Reply to this passage…",
  sidePlaceholder: "Ask about this in a side chat…",
  hintSendAdd: "Enter to send · {mod}+Enter to add",
  hintSend: "Enter to send",
  hintAdd: "Enter to add to chat",
  hintAsk: "Enter to ask · Shift+Enter for a new line",
  queued: "Queued: sends when the current turn ends",
  noComposer: "The message box is not available.",
  noMainChat: "The main chat is not available.",
  noWorkspace: "The main chat has no workspace.",
  thinking: "Thinking…",
  openAsTab: "Open as tab",
  openAsTabLabel: "Open the side chat as a tab",
  loading: "Loading…",
  followUp: "Ask a follow-up…",
  sendFollowUp: "Send to the side chat",
  sideFailed: "The side chat stopped with an error.",
  unsentPermission: "Reply not sent: the agent stopped to ask for permission.",
  unsentTimeout: "Reply not sent: the turn ran too long to wait for.",
  unsentError: "Reply not sent: the turn ended with an error. {detail}",
  unsentFailed: "Reply not sent: {detail}",
  selectionActions: "Selection actions",
} as const;

type Key = keyof typeof EN;

export const WORDS: Record<Language, Record<Key, string>> = { en: EN };

/** One of the bar's words in English, with `{name}` placeholders filled. */
export function say(key: Key, vars: Record<string, string> = {}, language: Language = currentLanguage()): string {
  return WORDS[language][key].replace(/\{(\w+)\}/g, (whole, name: string) => vars[name] ?? whole);
}
