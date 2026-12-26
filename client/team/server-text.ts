import type { SwarmMember } from "../../shared/team/contracts";
import type { Translate } from "./i18n";

/** The server reports in English, because it does not know which language each connected app uses. */
const FIXED_ACTIVITY = {
  Thinking: "activity.thinking",
  Planning: "activity.planning",
  "Running a subagent": "activity.subagent",
  "Waiting for your permission": "activity.permission",
  "Posting to the board": "activity.posting",
  "Reading the board": "activity.reading",
  "Managing the swarm": "activity.managing",
  "Waiting for posts": "activity.waitingForPosts",
} as const;

const TOOL_VERBS = {
  Run: "activity.run",
  Read: "activity.read",
  Edit: "activity.edit",
  Write: "activity.write",
  Search: "activity.search",
  Fetch: "activity.fetch",
} as const;

const has = <T extends object>(table: T, key: string): key is Extract<keyof T, string> => Object.keys(table).includes(key);

/** What a member is doing. Text the model wrote itself stays as it is. */
export function activityText(t: Translate, { activity, activityKind }: Pick<SwarmMember, "activity" | "activityKind">) {
  if (has(FIXED_ACTIVITY, activity)) return t(FIXED_ACTIVITY[activity]);
  const [, verb, target] = /^(\w+) ([\s\S]+)$/.exec(activity) ?? [];
  if (activityKind === "tool" && target && has(TOOL_VERBS, verb)) return t(TOOL_VERBS[verb], { target });
  return activity;
}

const ERRORS: [pattern: RegExp, translate: (t: Translate, match: RegExpExecArray) => string][] = [
  [/This session is busy\. Start the swarm when its turn has ended\./, (t) => t("serverError.busy")],
  [/This session still has background tasks\. Start the swarm when they have finished\./, (t) => t("serverError.background")],
  [/Paseo is not connected yet\. Try again\./, (t) => t("serverError.notConnected")],
  [/This session is (\S+), a worker in a swarm\./, (t, [, name]) => t("serverError.isWorker", { name })],
  [/This (\S+) session cannot use Paseo tools, which a swarm needs\./, (t, [, provider]) => t("serverError.noTools", { provider })],
  [/The swarm is stopped, but these workers could not be archived: (.+)/, (t, [, names]) => t("serverError.notArchived", { names })],
];

/** The swarm's own errors in the app's language. Anything else is shown unchanged. */
export function errorText(t: Translate, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  for (const [pattern, translate] of ERRORS) {
    const match = pattern.exec(message);
    if (match) return translate(t, match);
  }
  return message;
}
