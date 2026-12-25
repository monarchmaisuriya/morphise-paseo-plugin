// The status of the pull requests Activities lists, from the signed-in `gh`. Kept in memory: a restart costs one call each.
import type { Brief } from "../shared/chat-brief";
import { PR_STATUS_AGE_MS, prStages, type PrStatus } from "../shared/pr-stages";
import { GH_PR_FIELDS, recordFromGh, stillOpen, type GhPrView } from "../shared/workspace-pr";

type Prs = Brief["prs"];
/** Why a status is wanted: the panel's own reads, the end of a turn (which may have pushed or merged), or a person's press. */
export type PrRefresh = "auto" | "turn" | "press";
const LEAST_AGE: Record<PrRefresh, number> = { auto: PR_STATUS_AGE_MS, turn: 30_000, press: 30_000 };
const KEPT = 200;

export interface PrStatusDeps { gh(args: string[]): Promise<string>; now(): number; log(message: string): void }

export function createPrStatus(deps: PrStatusDeps) {
  // `askedAt` also counts a call that failed, so an unreachable GitHub is asked no more often than a reachable one.
  const known = new Map<string, { status: PrStatus | null; askedAt: number }>();
  const asking = new Map<string, Promise<boolean>>();
  const logged = new Set<string>();
  const shown = (status: PrStatus | null) => JSON.stringify(status && prStages(status));

  async function ask(url: string): Promise<boolean> {
    const before = known.get(url)?.status ?? null, askedAt = deps.now();
    let status = before;
    try {
      const { state, checks, review, fetchedAt } = recordFromGh(JSON.parse(await deps.gh(["pr", "view", url, "--json", GH_PR_FIELDS])) as GhPrView, "", new Date(deps.now()).toISOString());
      status = { state, checks, review, fetchedAt };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!logged.has(message)) { logged.add(message); deps.log(`pull request status: ${message}`); }
    }
    known.delete(url);
    known.set(url, { status, askedAt });
    if (known.size > KEPT) known.delete(known.keys().next().value!);
    return shown(before) !== shown(status);
  }

  return {
    attach: (prs: Prs): Prs => prs.map((pr) => ({ ...pr, status: known.get(pr.url)?.status ?? null })),
    /** Asks GitHub about the ones that are due; true when what is shown would change. */
    async refresh(prs: Prs, why: PrRefresh): Promise<boolean> {
      const changed = await Promise.all(prs.map(({ url }) => {
        const running = asking.get(url);
        if (running) return running;
        const last = known.get(url);
        if (last && (deps.now() - last.askedAt < LEAST_AGE[why] || (why !== "press" && last.status && !stillOpen(last.status)))) return false;
        const run = ask(url).finally(() => asking.delete(url));
        asking.set(url, run);
        return run;
      }));
      return changed.some(Boolean);
    },
  };
}
