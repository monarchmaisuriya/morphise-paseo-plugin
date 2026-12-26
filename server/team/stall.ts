import { COORDINATOR, type Post, type Swarm } from "./store";

/** Author of the reminders. No member may take this name. */
export const MONITOR = "monitor";
export const STALL_MS = 3 * 60_000;
/** After this many reminders with no post in between, the user is told instead. */
export const MAX_REMINDERS = 3;

/** Reminders since a member last posted. */
export function reminders(swarm: Swarm): number {
  return swarm.posts.length - 1 - swarm.posts.findLastIndex((post) => post.agent !== MONITOR);
}

/**
 * Everyone is idle and the job is not finished: whom to call, and why. The rules follow
 * Antigravity CLI 1.6.4's swarm monitor. `interrupted` workers were stopped by the user, so only
 * the coordinator hears about them.
 */
export function diagnoseStall(swarm: Swarm, interrupted: (name: string) => boolean): { to: string; text: string } {
  const team = swarm.posts.filter((post) => post.agent !== MONITOR);
  const facts: string[] = [];
  const unanswered = swarm.live().flatMap(([name]) => {
    if (name === COORDINATOR) return [];
    const call = team.findLast((post) => post.mentions.includes(name) && post.agent !== name);
    const answered = team.findLast((post) => post.agent === name)?.seq ?? 0;
    return call && call.seq > answered ? [{ name, seq: call.seq }] : [];
  });
  const reminded = ({ name, seq }: { name: string; seq: number }) =>
    swarm.posts.some((post) => post.agent === MONITOR && post.seq > seq && post.mentions.includes(name));

  const next = unanswered.filter((call) => !reminded(call) && !interrupted(call.name)).sort((a, b) => a.seq - b.seq)[0];
  if (next) {
    return {
      to: next.name,
      text: `@${next.name} [stall] #${next.seq} is for you, and nobody has posted since. If you have not seen it, read the board with since: ${next.seq - 1}. Act on it and post the result, or post what blocks you.`,
    };
  }

  for (const call of unanswered) {
    facts.push(
      interrupted(call.name)
        ? `${call.name} was called in #${call.seq}, but the user interrupted its turn.`
        : `${call.name} was called in #${call.seq} and has not posted, even after a reminder. Check its status: its model may be out of quota.`,
    );
  }
  const read = swarm.members[COORDINATOR].last_read_seq;
  const toNobody = team.filter((post) => post.agent !== COORDINATOR && post.mentions.length === 0 && post.seq > read);
  const last = team.at(-1);
  if (toNobody.length > 0) facts.push(`${list(toNobody)} named nobody.`);
  else if (facts.length === 0 && last) facts.push(`The last post is #${last.seq} from ${last.agent}.`);
  return {
    to: COORDINATOR,
    text: `@${COORDINATOR} [stall] Everyone is idle${last ? ` since ${last.time.slice(11, 16)}` : ""} and the job is not marked done. ${facts.join(" ")} Call whoever acts next. If the job is finished, or you are waiting for the user, set the phase with plan.`,
  };
}

function list(posts: Post[]) {
  return posts.map((post) => `#${post.seq} (${post.agent})`).join(", ");
}
