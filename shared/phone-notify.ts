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

// Who registered a phone, as Paseo 0.23 records it (packages/server/src/server/push/subscription-auth.ts at v0.23.2).
const login = z.object({
  version: z.literal(1),
  accountId: z.string().min(1),
  permissionCeiling: z.array(z.string()).nullable(),
  scope: z.unknown(),
  sessionExpiresAt: z.string().nullable(),
});

// One phone, as Paseo stores it in push-tokens.json (packages/server/src/server/push/token-store.ts).
const subscription = z.object({
  token: z.string(),
  expiresAt: z.string(),
  auth: z.unknown(),
  preferences: z.object({
    enabled: z.boolean().optional(),
    hidePreviews: z.boolean().optional(),
    events: z.object({ agentFinished: z.boolean().optional(), agentError: z.boolean().optional(), agentPermission: z.boolean().optional() }).partial().optional(),
  }).partial().optional(),
});
export const tokenFile = z.object({ subscriptions: z.array(z.unknown()).default([]) });

const EVENT: Record<PushReason, "agentFinished" | "agentError" | "agentPermission"> = { finished: "agentFinished", error: "agentError", permission: "agentPermission" };
/** The permission a login needs before its phone may show an agent's text, as Paseo's own push asks for it. */
export const READ_PERMISSION = "workspace.read";

/**
 * Whether a phone's login may see every agent here. Paseo itself can weigh a login limited to some projects against each
 * event; a plugin cannot, so such a phone gets nothing from Morphise (Paseo's own notifications still reach it). Nor does
 * a phone with no recorded login: it registers again when it next connects.
 */
function seesEveryAgent(auth: unknown, readers: ReadonlySet<string>, now: number): boolean {
  const parsed = login.safeParse(auth);
  if (!parsed.success || parsed.data.scope !== null) return false;
  const { accountId, permissionCeiling, sessionExpiresAt } = parsed.data;
  if (sessionExpiresAt !== null && !(Date.parse(sessionExpiresAt) > now)) return false;
  return readers.has(accountId) && (permissionCeiling === null || permissionCeiling.includes(READ_PERMISSION));
}

export interface PushPhone { token: string; hidePreviews: boolean }

/** The phones to push to: unexpired, with notifications and this event left on in the phone app, and signed in to one of
 *  `readers` (the accounts that may read workspaces) without a limit of their own. */
export function pushPhones(file: unknown, reason: PushReason | "test", now: number, readers: ReadonlySet<string>): PushPhone[] {
  const parsed = tokenFile.safeParse(file);
  if (!parsed.success) return [];
  return parsed.data.subscriptions.flatMap((value) => {
    const entry = subscription.safeParse(value);
    if (!entry.success) return [];
    const { token, expiresAt, preferences, auth } = entry.data;
    if (!token.trim() || !(Date.parse(expiresAt) > now) || preferences?.enabled === false || !seesEveryAgent(auth, readers, now)) return [];
    if (reason !== "test" && preferences?.events?.[EVENT[reason]] === false) return [];
    return [{ token: token.trim(), hidePreviews: preferences?.hidePreviews === true }];
  });
}

export interface Push { title: string; body: string; data: Record<string, string> }
const HIDDEN_TITLE: Record<PushReason, string> = { finished: "Agent finished", error: "Agent needs attention", permission: "Agent needs permission" };

/** The push as a phone with "Hide previews" gets it, like Paseo's own: no title or text of the agent's, only which agent. */
export function hiddenPush(reason: PushReason, { data }: Push): Push {
  return { title: HIDDEN_TITLE[reason], body: "Open Paseo to view.", data: data.agentId ? { agentId: data.agentId } : {} };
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
