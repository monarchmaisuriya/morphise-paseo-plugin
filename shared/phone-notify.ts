import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// Phone notifications: Morphise pushes to the phones already registered with this daemon, even while a
// Paseo window is open (Paseo's own push waits until no client is watching). Idea from opennavo's
// Phone notify plugin; written for Morphise from Paseo's push format (see NOTICE.md).

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
export const BODY_LIMIT = 220;

/** Phone notifications' two options (Settings > General > Extras), both off unless turned on, as in Phone notify. */
export interface PhoneNotifyOptions { subagents: boolean; canceled: boolean }

/** Whether an agent's event pushes: background helpers never do; subagents and canceled turns only when their option is on. */
export function pushesFor(agent: { background?: boolean; parentAgentId?: string | null }, options: PhoneNotifyOptions, outcome?: "completed" | "failed" | "canceled"): boolean {
  if (agent.background) return false;
  if (agent.parentAgentId && !options.subagents) return false;
  return outcome !== "canceled" || options.canceled;
}

export type PushReason = "finished" | "error" | "permission";

// One phone, as Paseo stores it in push-tokens.json (packages/server/src/server/push/token-store.ts).
const subscription = z.object({
  token: z.string(),
  expiresAt: z.string(),
  preferences: z.object({
    enabled: z.boolean().optional(),
    events: z.object({ agentFinished: z.boolean().optional(), agentError: z.boolean().optional(), agentPermission: z.boolean().optional() }).partial().optional(),
  }).partial().optional(),
});
export const tokenFile = z.object({ subscriptions: z.array(z.unknown()).default([]) });

const EVENT: Record<PushReason, "agentFinished" | "agentError" | "agentPermission"> = { finished: "agentFinished", error: "agentError", permission: "agentPermission" };

/** The tokens to push to: unexpired, with notifications and this event left on in the phone app. */
export function pushTokens(file: unknown, reason: PushReason | "test", now: number): string[] {
  const parsed = tokenFile.safeParse(file);
  if (!parsed.success) return [];
  return parsed.data.subscriptions.flatMap((value) => {
    const entry = subscription.safeParse(value);
    if (!entry.success) return [];
    const { token, expiresAt, preferences } = entry.data;
    if (!token.trim() || !(Date.parse(expiresAt) > now) || preferences?.enabled === false) return [];
    if (reason !== "test" && preferences?.events?.[EVENT[reason]] === false) return [];
    return [token.trim()];
  });
}

/** Text on one line, cut to the push body limit. */
export function pushBody(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > BODY_LIMIT ? `${flat.slice(0, BODY_LIMIT - 1).trimEnd()}…` : flat;
}

export const phoneNotifyTest = defineRpc({
  name: "phone-notify.test",
  input: z.object({}),
  output: z.object({ phones: z.number(), error: z.string().optional() }),
});
