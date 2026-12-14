import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// Where a chat came from, for the source icon on sidebar rows. Paseo records no source, so it is read from the chat's
// title, then from the links in its first message, and Botwise marks its own chats exactly.
export const CHAT_SOURCES = ["sentry", "slack", "jira", "notion", "pr_review", "branch", "chat", "bot"] as const;
export type ChatSource = (typeof CHAT_SOURCES)[number];

export const CHAT_SOURCE_LABELS: Record<ChatSource, string> = {
  sentry: "Sentry issue",
  slack: "Slack message or thread",
  jira: "Jira issue",
  notion: "Notion page",
  pr_review: "Pull request review",
  branch: "Branch or repo task",
  chat: "Chat, no source or plain folder",
  bot: "Bot run",
};

// Lucide icons, as Paseo's plugin Icon names them.
export const CHAT_SOURCE_ICONS: Record<ChatSource, string> = {
  sentry: "Bug",
  slack: "MessageSquareShare",
  jira: "Ticket",
  notion: "FileText",
  pr_review: "GitPullRequest",
  branch: "GitBranch",
  chat: "MessageCircle",
  bot: "Bot",
};

// Clues in text, in priority order: the first that matches wins ("Scan PR #968 and Slack threads" reads as Slack; a Sentry
// issue reads as Sentry even when its title names the Slack thread it came from).
const TEXT_CLUES: readonly [Exclude<ChatSource, "branch" | "chat" | "bot">, RegExp][] = [
  ["sentry", /\bsentry\b|sentry\.io\//i],
  ["slack", /\bslack\b|slack\.com\//i],
  ["jira", /\bjira\b|atlassian\.net\/(browse|jira)|\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/],
  ["notion", /\bnotion\b|notion\.(so|site)\//i],
  ["pr_review", /\bPR\s*#\d+|\bpull request\b|github\.com\/[^/\s]+\/[^/\s]+\/pull\/\d+|gitlab\.com\/.+\/merge_requests\/\d+/i],
];

/** The source a piece of text names, or null when it names none. */
export function sourceFromText(text: string | null | undefined): Exclude<ChatSource, "branch" | "chat" | "bot"> | null {
  if (!text) return null;
  for (const [source, clue] of TEXT_CLUES) if (clue.test(text)) return source;
  return null;
}

/**
 * A chat's source: a Botwise chat is a bot run; else its title's clue; else its first message's; else a branch or repo task
 * when its workspace has its own branch (a worktree, or a checkout off the default branch); else a plain chat.
 */
export function chatSource(input: { bot: boolean; title: string | null; firstMessage: string | null; ownBranch: boolean }): ChatSource {
  if (input.bot) return "bot";
  return sourceFromText(input.title) ?? sourceFromText(input.firstMessage) ?? (input.ownBranch ? "branch" : "chat");
}

// The daemon reads a chat's first user message from its provider log (never Paseo's timeline, which would resume a finished
// agent), cut to its first 2,000 characters: enough for the links a source clue needs.
export const FIRST_MESSAGE_MAX = 2000;
export const chatFirstMessage = defineRpc({
  name: "morphise.chat.first-message",
  input: z.object({ agentId: z.string().min(1).max(200) }),
  output: z.object({ text: z.string().max(FIRST_MESSAGE_MAX).nullable() }),
});

// Botwise marks every chat a bot starts with its own metadata key (botwise shared/bots.ts BOT_METADATA_KEY).
export const isBotChat = (metadata: Readonly<Record<string, unknown>> | undefined) => {
  const value = metadata?.botwise;
  return typeof value === "object" && value !== null && typeof (value as { botId?: unknown }).botId === "string";
};
