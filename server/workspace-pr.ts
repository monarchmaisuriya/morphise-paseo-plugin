/// <reference types="node" />
import { existsSync } from "node:fs";
import { execCommand } from "@getpaseo/plugin/server";
import { classifyGhError } from "./auto-fix/github";
import { SessionReader } from "./stats/sessions";
import { logEntries } from "./workspace-pr-log";
import { readTurn } from "../shared/timeline-back";
import { extractPrLinks, GH_PR_FIELDS, INDEPENDENT_BRANCH_KEY, newestInRepo, readRecordedPr, recordFromGh, stillOpen, WORKSPACE_PR_KEY, type GhPrView, type RecordedPr } from "../shared/workspace-pr";
import { createIndependentProjects, independentProjectsRoot, runGit } from "./independent-projects";

// Keeps each workspace's newest pull request (see shared/workspace-pr.ts) on its metadata: at the end of each chat turn,
// every 5 minutes while that pull request is open, and once on start from each chat's own provider log. The start scan
// never reads Paseo's timeline, which resumes a stored agent that has no stored history.

export const REFRESH_MS = 5 * 60_000;
const GH_TIMEOUT_MS = 30_000;

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
type JsonPatch = Record<string, JsonValue>;
interface TimelineEntry { turnId?: string | null; timestamp?: string | null; item: unknown }
export interface WorkspacePrPaseo {
  workspaces: { ref(id: string): { refresh(): Promise<{ workspaceDirectory?: string | null; projectRootPath?: string | null; archivingAt?: string | null; metadata?: Record<string, unknown> | null } | null>; setMetadata(patch: JsonPatch): Promise<void> } };
  agents: {
    ref(id: string): { timeline: { refetch(options: { direction: "tail" | "before"; cursor?: { epoch: string; seq: number }; limit: number; wholeTurns?: boolean }): Promise<{ entries: readonly TimelineEntry[]; hasOlder?: boolean; startCursor?: { epoch: string; seq: number } | null }> } };
    list(options: { filter: { includeBackground: boolean; includeArchived: boolean }; page: { limit: number; cursor?: string } }): Promise<{ entries: readonly { agent: ListedAgent }[]; pageInfo: { hasMore: boolean; nextCursor?: string | null } }>;
  };
}
export interface ListedAgent {
  id: string; workspaceId?: string | null; provider: string; cwd: string; background?: boolean; archivedAt?: string | null;
  persistence?: { sessionId: string; nativeHandle?: string } | null; runtimeInfo?: { sessionId?: string | null } | null;
}
export interface TurnAgent { id: string; workspaceId: string | null; background: boolean }
export interface WorkspacePrDeps {
  gh(cwd: string, args: string[]): Promise<string>;
  directoryExists(path: string): boolean;
  now(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
  log(message: string): void;
  /** The chat's provider log as timeline-shaped entries, newest last; empty when Morphise cannot read it. */
  readLog(agent: ListedAgent): Promise<readonly TimelineEntry[]>;
  independentRepositories?(projectRoot: string, directory: string): Promise<{ branch: string; directories: string[] } | null>;
  branch?(directory: string): Promise<string>;
}

export const defaultDeps: WorkspacePrDeps = {
  async gh(cwd, args) {
    try { return (await execCommand("gh", args, { cwd, timeout: GH_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 })).stdout; }
    catch (error) { throw classifyGhError(error); }
  },
  directoryExists: existsSync,
  independentRepositories: createIndependentProjects({ root: independentProjectsRoot, registerProject: async () => null }).workspaceRepositories,
  branch: async (directory) => (await runGit(directory, ["branch", "--show-current"], 5000)).trim(),
  now: Date.now,
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  log: (message) => console.log(`[morphise] workspace pull request: ${message}`),
  readLog: (() => {
    const reader = new SessionReader();
    return async (agent: ListedAgent) => {
      const sessionId = agent.persistence?.nativeHandle || agent.persistence?.sessionId || agent.runtimeInfo?.sessionId || null;
      const log = await reader.findLog(agent.provider, sessionId, agent.cwd);
      return log.kind === "found" ? logEntries(log.path, log.provider) : [];
    };
  })(),
};

export function createWorkspacePrRecorder(deps: WorkspacePrDeps = defaultDeps) {
  let paseo: WorkspacePrPaseo | null = null;
  let stopped = false;
  let scanned: Promise<void> | null = null;
  const locks = new Map<string, Promise<unknown>>();
  const timers = new Map<string, unknown>();
  const logged = new Set<string>();

  const api = () => { if (!paseo) throw new Error("Paseo is not connected yet"); return paseo; };
  // One write at a time per workspace, so two chats ending together cannot store the older pull request last.
  function exclusive<T>(id: string, run: () => Promise<T>): Promise<T> {
    const next = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(run);
    locks.set(id, next);
    void next.finally(() => { if (locks.get(id) === next) locks.delete(id); }).catch(() => {});
    return next;
  }
  function stopTimer(id: string) { const timer = timers.get(id); if (timer !== undefined) deps.clearTimer(timer); timers.delete(id); }
  function report(id: string, error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (logged.has(`${id}:${message}`)) return;
    logged.add(`${id}:${message}`);
    deps.log(`${id}: ${message}`);
  }
  function repoOf(directory: string): Promise<string> {
    return deps.gh(directory, ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).then((out) => {
      const name = out.trim();
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)) throw new Error(`gh named no repository for ${directory}`);
      return name;
    });
  }
  // The workspace's folder while it is still open and on disk; null once archived, removed or deleted.
  async function liveDirectory(id: string) {
    const workspace = await api().workspaces.ref(id).refresh();
    const directory = workspace?.workspaceDirectory ?? null;
    if (!workspace || workspace.archivingAt || !directory || !deps.directoryExists(directory)) return null;
    const independent = workspace.projectRootPath ? await deps.independentRepositories?.(workspace.projectRootPath, directory) : null;
    const readBranch = deps.branch;
    const branches = independent && readBranch ? await Promise.all(independent.directories.map(async (directory) => ({ directory, branch: await readBranch(directory).catch(() => "") }))) : [];
    if (independent && !stopped) {
      const active = new Set(branches.map(({ branch }) => branch).filter(Boolean));
      const branch = active.size === 1 ? [...active][0]! : independent.branch;
      if (workspace.metadata?.[INDEPENDENT_BRANCH_KEY] !== branch) await api().workspaces.ref(id).setMetadata({ [INDEPENDENT_BRANCH_KEY]: branch });
    }
    return { directory, independent, branches, stored: readRecordedPr(workspace.metadata?.[WORKSPACE_PR_KEY]) };
  }
  async function fetchRecord(directory: string, url: string, seenAt: string): Promise<RecordedPr> {
    const view = JSON.parse(await deps.gh(directory, ["pr", "view", url, "--json", GH_PR_FIELDS])) as GhPrView;
    return recordFromGh(view, seenAt, new Date(deps.now()).toISOString());
  }
  async function store(id: string, pr: RecordedPr) {
    if (stopped) return;
    await api().workspaces.ref(id).setMetadata({ [WORKSPACE_PR_KEY]: JSON.parse(JSON.stringify(pr)) as JsonValue });
    schedule(id, pr);
  }
  function schedule(id: string, pr: RecordedPr) {
    stopTimer(id);
    if (stopped || !stillOpen(pr)) return;
    timers.set(id, deps.setTimer(() => { timers.delete(id); void refresh(id); }, REFRESH_MS));
  }

  /** Records the newest same-repository link among `entries` when it is newer than the stored one; true when it did. */
  function consider(workspaceId: string, entries: readonly TimelineEntry[], fallbackAt: string) {
    return exclusive(workspaceId, async () => {
      if (stopped) return false;
      const links = extractPrLinks(entries);
      const live = await liveDirectory(workspaceId);
      if (!live) { stopTimer(workspaceId); return false; }
      if (!links.length && (!live.independent || live.stored)) return false;
      const directories = live.independent?.directories ?? [live.directory];
      const matches = links.length ? await Promise.all(directories.map(async (directory) => {
        const repository = await repoOf(directory).catch((error: unknown) => { report(workspaceId, error); return null; });
        const link = repository ? newestInRepo(links, repository) : null;
        return link ? { directory, link } : null;
      })) : [];
      const match = matches.reduce<(typeof matches)[number]>((latest, next) => next && (!latest || links.indexOf(next.link) > links.indexOf(latest.link)) ? next : latest, null);
      const link = match?.link;
      if (!link && live.independent && !live.stored) {
        const seenAt = fallbackAt || new Date(deps.now()).toISOString();
        const records = await Promise.allSettled(live.branches.map(async ({ directory, branch }) => {
          if (!branch || branch.startsWith("-")) return null;
          return fetchRecord(directory, branch, seenAt);
        }));
        const found = records.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
        const record = found.find(stillOpen) ?? found[0];
        if (record) { await store(workspaceId, record); return true; }
      }
      if (!link) return false;
      const seenAt = link.at ?? fallbackAt;
      if (!seenAt) return false;
      if (live.stored && Date.parse(live.stored.seenAt) > Date.parse(seenAt)) return false;
      await store(workspaceId, await fetchRecord(match.directory, link.url, seenAt));
      return true;
    }).catch((error: unknown) => { report(workspaceId, error); return false; });
  }

  /** Checks the stored pull request's status again, keeping the record when GitHub cannot be reached. */
  function refresh(workspaceId: string) {
    return exclusive(workspaceId, async () => {
      if (stopped) return;
      let live: Awaited<ReturnType<typeof liveDirectory>>;
      try { live = await liveDirectory(workspaceId); }
      catch (error) { if (!stopped) timers.set(workspaceId, deps.setTimer(() => { timers.delete(workspaceId); void refresh(workspaceId); }, REFRESH_MS)); throw error; }
      if (!live?.stored || !stillOpen(live.stored)) return stopTimer(workspaceId);
      try { await store(workspaceId, await fetchRecord(live.directory, live.stored.url, live.stored.seenAt)); }
      catch (error) { schedule(workspaceId, live.stored); throw error; }
    }).catch((error: unknown) => report(workspaceId, error));
  }

  // Once on start: each chat's own provider log, for workspaces with no record yet, then a check of every open record.
  async function scan() {
    const seen = new Set<string>();
    const recorded = new Map<string, boolean>();
    let cursor: string | undefined;
    for (let pages = 0; pages < 50 && !stopped; pages++) {
      const page = await api().agents.list({ filter: { includeBackground: false, includeArchived: false }, page: { limit: 200, ...(cursor ? { cursor } : {}) } });
      for (const { agent } of page.entries) {
        if (stopped) return;
        const workspaceId = agent.workspaceId;
        if (!workspaceId || agent.background || agent.archivedAt) continue;
        seen.add(workspaceId);
        if (!recorded.has(workspaceId)) recorded.set(workspaceId, !!(await liveDirectory(workspaceId).catch(() => null))?.stored);
        if (recorded.get(workspaceId)) continue;
        try {
          if (await consider(workspaceId, await deps.readLog(agent), "")) recorded.set(workspaceId, true);
        } catch (error) { report(workspaceId, error); }
      }
      if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) break;
      cursor = page.pageInfo.nextCursor;
    }
    for (const id of seen) if (!stopped && !timers.has(id)) void refresh(id);
  }

  return {
    /** Hands the recorder Paseo's API from the first hook that brings it, and starts the one scan. */
    use(next: WorkspacePrPaseo) {
      paseo ??= next;
      scanned ??= scan().catch((error: unknown) => report("start", error));
      return scanned;
    },
    // A turn that linked a pull request records it; any other turn checks the stored one again, since the chat may
    // have pushed, merged or fixed CI without printing a link.
    async turnEnded(agent: TurnAgent, turnId: string | null) {
      if (stopped || !agent.workspaceId || agent.background || turnId === null) return;
      const workspaceId = agent.workspaceId;
      try {
        const turn = await readTurn(api().agents.ref(agent.id).timeline, turnId);
        if (!await consider(workspaceId, turn, new Date(deps.now()).toISOString())) await refresh(workspaceId);
      } catch (error) { report(workspaceId, error); }
    },
    workspaceArchived(id: string) { stopTimer(id); },
    refresh,
    stop() { stopped = true; for (const id of [...timers.keys()]) stopTimer(id); },
  };
}
