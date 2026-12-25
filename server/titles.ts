// "Generate a title" on an agent card: reads the start of the chat, asks a hidden background agent
// for a title with the chosen provider and model (the chat's own by default), and applies it.
// Approach after Better Paseo (RoundRedDot/better-paseo, MIT, see NOTICE.md). The helper runs on the
// user's provider login, so it costs tokens; it is archived when it finishes or fails.
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { cleanTitle, type TitleJob, type TitleSettings, titleRequest } from "../shared/agent-titles";
import { baseProvider } from "./polish/pages/html-tool";

const HELPER_TIMEOUT_MS = 120_000;
/** A job still running this long fails: the helper's own wait plus a minute for reading the chat, creating the helper and renaming. */
export const TITLE_JOB_DEADLINE_MS = HELPER_TIMEOUT_MS + 60_000;
/** The metadata key Morphise marks its title helper with, so its own hooks (HTML page tools, task-list tools) leave it alone. */
export const TITLE_HELPER = "morphise.titleHelper";
// The strictest mode each base provider offers. Claude's "default" asks before any tool runs; nobody answers a hidden agent, so a tool call
// stalls until the helper times out. Codex has no asking mode: "auto" keeps its default approval flow instead of the auto-reviewer, and the
// empty folder is what contains it. Paseo can't deny tools outright: a tool policy only preapproves. Other providers keep their default.
export const ASKING_MODE: Record<string, string> = { claude: "default", codex: "auto" };
// A title needs only the text in the prompt. A Claude helper would otherwise load the user's CLAUDE.md
// and every MCP server they configured (tens of thousands of tokens) to write one line: it gets only
// the servers passed here (none), and no CLAUDE.md. Paseo keeps its own tool server on top of these.
export const LEAN: Record<string, { options: Record<string, unknown>; env: Record<string, string> }> = {
  claude: { options: { extraArgs: { "strict-mcp-config": null } }, env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" } },
};
// Finished jobs are kept a while for the app to read, then dropped.
const KEEP_MS = 10 * 60_000;
// The newest page holds the latest reply; when the chat is longer, its oldest page holds the first message.
const TAIL = 200;
const HEAD = 40;

interface TimelineEntry {
  item?: { type?: string; text?: string };
}

interface TimelinePage {
  entries: readonly unknown[];
  hasOlder?: boolean;
  epoch?: string;
  window?: { minSeq: number };
}

interface AgentHandle {
  refresh(): Promise<unknown>;
  current(): { provider?: string; model?: string | null; cwd?: string; title?: string | null } | null;
  timeline: { refetch(options: { direction: "tail"; limit: number } | { direction: "before"; cursor: { epoch: string; seq: number }; limit: number }): Promise<TimelinePage> };
}

// The helper is fed chat text, which can carry instructions, and "Do not use any tools" is only a
// request. It runs in an empty folder of its own, in a mode that asks before tools (ASKING_MODE),
// without Morphise's HTML page tools or other plugins' helper additions.
export interface Workdir {
  path: string;
  remove(): Promise<void>;
}

// Under <PASEO_HOME>/plugin-data/morphise/workers, the folder other plugins (Memorise, Computerise) recognise
// as a plugin's helper workers and give no memory index, computer tools or notes.
export const titleWorkersDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "workers");

export async function emptyWorkdir(prefix = "title-"): Promise<Workdir> {
  await mkdir(titleWorkersDir(), { recursive: true, mode: 0o700 });
  const path = await mkdtemp(join(titleWorkersDir(), prefix));
  return { path, remove: () => rm(path, { recursive: true, force: true }) };
}

interface HelperHandle {
  waitForFinish(timeoutMs?: number): Promise<{ status: string; error: string | null; lastMessage: string | null }>;
  archive(): Promise<unknown>;
  send?(text: string): Promise<void>;
  timeline?: { subscribe(listener: (update: { event: { type: string; item?: { type?: string; text?: string }; error?: string } }) => void): (() => void) & { ready: Promise<void> } };
}

export interface TitlePaseo {
  agents: {
    ref(agentId: string): AgentHandle;
    create(options: { config: { provider: string; modeId?: string; thinkingOptionId?: string; options?: Record<string, unknown>; mcpServers?: Record<string, never> }; env?: Record<string, string>; cwd: string; prompt?: string; background: boolean; title: string; metadata: Record<string, boolean> }): Promise<HelperHandle>;
  };
  config: { get(): Promise<{ config: { providers?: unknown } }> };
}

export interface TitleDeps {
  readSettings(): Promise<TitleSettings>;
  // Applies the title (Paseo's SDK has no rename; the CLI does). Resolves with an error message on failure.
  rename(agentId: string, title: string): Promise<string | null>;
  newId?(): string;
  now?(): number;
  workdir?(): Promise<Workdir>;
}

const textOf = (entry: unknown) => {
  const item = (entry as TimelineEntry | null)?.item;
  return typeof item?.text === "string" ? item.text : "";
};

/** `deadline` aborts the work between its steps: past it, no helper is started and no title applied, and a helper already started is archived. */
export async function generateTitle(agentId: string, paseo: TitlePaseo, deps: Pick<TitleDeps, "readSettings" | "rename" | "workdir">, deadline?: AbortSignal, proposal?: (original: string | null) => void, progress?: (draft: string) => void): Promise<string> {
  const settings = await deps.readSettings();
  const handle = paseo.agents.ref(agentId);
  await handle.refresh();
  deadline?.throwIfAborted();
  const agent = handle.current();
  if (!agent?.provider) throw new Error("Paseo does not know this agent");
  proposal?.(agent.title ?? null);
  const tail = await handle.timeline.refetch({ direction: "tail", limit: TAIL });
  const head = tail.hasOlder && tail.epoch && tail.window ? await handle.timeline.refetch({ direction: "before", cursor: { epoch: tail.epoch, seq: tail.window.minSeq + HEAD }, limit: HEAD }) : tail;
  const isPrompt = (entry: unknown) => (entry as TimelineEntry).item?.type === "user_message" && textOf(entry).trim() !== "";
  const first = head.entries.find(isPrompt) ?? tail.entries.find(isPrompt);
  if (!first) throw new Error("The chat has no message to name it by");
  const last = [...tail.entries].reverse().find((entry) => (entry as TimelineEntry).item?.type === "assistant_message");
  const providerName = settings.provider || agent.provider.split("/")[0]!;
  const model = settings.model || (settings.provider ? "" : agent.model ?? "");
  // Unreadable daemon config: judge the provider by its own id.
  const providers = await paseo.config.get().then(({ config }) => config.providers, () => undefined);
  const base = baseProvider(providerName, providers);
  const modeId = ASKING_MODE[base];
  const lean = LEAN[base];
  const workdir = await (deps.workdir ?? (() => emptyWorkdir()))();
  // A create that never answers would otherwise leave the folder behind once the job has failed.
  const removeLate = () => void workdir.remove().catch(() => undefined);
  deadline?.addEventListener("abort", removeLate, { once: true });
  let helper: HelperHandle;
  try {
    deadline?.throwIfAborted();
    helper = await paseo.agents.create({
      config: { provider: model ? `${providerName}/${model}` : providerName, ...(modeId && { modeId }), ...(settings.thinking && { thinkingOptionId: settings.thinking }), ...(lean && { options: lean.options, mcpServers: {} }) },
      ...(lean && { env: lean.env }),
      cwd: workdir.path,
      ...(!progress && { prompt: titleRequest(settings.prompt, textOf(first), last ? textOf(last) : "") }),
      background: true,
      title: "Morphise title helper",
      metadata: { [TITLE_HELPER]: true },
    });
  } catch (error) {
    deadline?.removeEventListener("abort", removeLate);
    await workdir.remove();
    throw error;
  }
  deadline?.removeEventListener("abort", removeLate);
  let stopStream: (() => void) | undefined;
  let rejectStream: ((error: Error) => void) | undefined;
  const streamFailure = new Promise<never>((_, reject) => { rejectStream = reject; });
  // Attach the rejection observer before a subscription can synchronously report a failure.
  void streamFailure.catch(() => {});
  const wait = async <T>(operation: Promise<T>): Promise<T> => {
    let abort: (() => void) | undefined;
    const interrupted = new Promise<never>((_, reject) => { if (deadline) { abort = () => reject(deadline.reason); deadline.addEventListener("abort", abort, { once: true }); if (deadline.aborted) abort(); } });
    try { return await Promise.race([operation, interrupted, streamFailure]); }
    finally { if (abort) deadline?.removeEventListener("abort", abort); }
  };
  try {
    deadline?.throwIfAborted();
    if (progress) {
      if (!helper.timeline || !helper.send) throw new Error("This host cannot stream a title preview; update the host");
      let partial = "";
      const observation = helper.timeline.subscribe(({ event }) => { if (deadline?.aborted) return; if (event.type === "error" || event.type === "replacement" || event.type === "subscription_restored") { rejectStream?.(new Error(event.error ?? "Title preview observation was interrupted; generate another preview")); return; } if (event.type === "timeline" && event.item?.type === "assistant_message" && typeof event.item.text === "string") { partial = (partial + event.item.text).slice(0, 1000); progress(cleanTitle(partial) ?? ""); } });
      stopStream = observation;
      await wait(observation.ready);
      deadline?.throwIfAborted();
      await wait(helper.send(titleRequest(settings.prompt, textOf(first), last ? textOf(last) : "")));
    }
    const result = await wait(helper.waitForFinish(HELPER_TIMEOUT_MS));
    deadline?.throwIfAborted();
    if (result.status !== "idle") throw new Error(result.error ?? `The title helper stopped (${result.status})`);
    const title = cleanTitle(result.lastMessage ?? "");
    if (!title) throw new Error("The title helper gave no title");
    deadline?.throwIfAborted();
    if (!proposal) {
      const failed = await deps.rename(agentId, title);
      if (failed) throw new Error(failed);
    }
    return title;
  } finally {
    stopStream?.();
    deadline?.removeEventListener("abort", removeLate);
    let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([helper.archive(), new Promise<never>((_, reject) => { cleanupTimer = setTimeout(() => reject(new Error("Title helper archive was not confirmed within 15 seconds")), 15000); })]);
    } catch (error) { console.warn("[morphise] Could not archive the title helper; worker folder retained for inspection", error); throw error; }
    finally { clearTimeout(cleanupTimer); }
    await workdir.remove().catch((error: unknown) => console.warn("[morphise] Could not remove the title helper's folder", error));
  }
}

/** Title jobs the app starts and then polls, since a title takes longer than one request may wait. */
export function createTitleJobs(deps: TitleDeps) {
  const jobs = new Map<string, { job: TitleJob; at: number; agentId: string; original: string | null }>();
  const changing = new Set<string>();
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? (() => `title-${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const prune = () => {
    for (const [id, entry] of jobs) if (entry.job.state !== "running" && now() - entry.at > KEEP_MS) jobs.delete(id);
  };
  async function change(jobId: string, paseo: TitlePaseo, undo: boolean): Promise<TitleJob> {
    prune();
    const entry = jobs.get(jobId);
    if (!entry || entry.job.state !== "done" || !entry.job.preview) throw new Error("This title proposal is unavailable; generate another preview");
    if (changing.has(entry.agentId)) throw new Error("A title change is already in progress for this agent");
    if (!!entry.job.applied !== undo) throw new Error(undo ? "This proposal is not currently applied" : "This proposal is already applied");
    if (undo && !entry.original) throw new Error("The original title was empty; use Rename to choose a replacement");
    changing.add(entry.agentId);
    try {
      const handle = paseo.agents.ref(entry.agentId);
      await handle.refresh();
      const current = handle.current();
      if (!current) throw new Error("This agent is no longer available");
      if (current.title === undefined) throw new Error("This host did not report the current title; refresh the agent before applying a proposal");
      const expected = undo ? entry.job.title : entry.original;
      if ((current.title ?? null) !== expected) throw new Error("The title changed elsewhere; keep the current title or generate another preview");
      const failed = await deps.rename(entry.agentId, undo ? entry.original! : entry.job.title);
      if (failed) throw new Error(failed);
      entry.job = { ...entry.job, applied: !undo };
      entry.at = now();
      return entry.job;
    } finally { changing.delete(entry.agentId); }
  }
  return {
    apply: (jobId: string, paseo: TitlePaseo) => change(jobId, paseo, false),
    undo: (jobId: string, paseo: TitlePaseo) => change(jobId, paseo, true),
    start(agentId: string, paseo: TitlePaseo, preview = false, stream = false): { jobId: string } {
      prune();
      if (jobs.size >= 100) throw new Error("Too many recent title jobs; wait for older proposals to expire");
      if ([...jobs.values()].some((entry) => entry.agentId === agentId && entry.job.state === "running")) throw new Error("A title is already being generated for this agent");
      const jobId = newId();
      const entry = { job: { state: "running" } as TitleJob, at: now(), agentId, original: null as string | null };
      jobs.set(jobId, entry);
      // A step that never answers (a stuck refresh or create) would keep the job running for good, and prune skips running jobs.
      const deadline = new AbortController();
      const timer = setTimeout(() => deadline.abort(new Error("The title took too long; start it again")), TITLE_JOB_DEADLINE_MS);
      const late = new Promise<never>((_, reject) => deadline.signal.addEventListener("abort", () => reject(deadline.signal.reason)));
      void Promise.race([generateTitle(agentId, paseo, deps, deadline.signal, preview ? (original) => { entry.original = original; } : undefined, stream ? (draft) => { if (entry.job.state === "running" && !deadline.signal.aborted) entry.job = { state: "running", draft }; } : undefined), late])
        .then(
          (title) => { entry.job = { state: "done", title, ...(preview && { preview: true, applied: false }) }; entry.at = now(); },
          (error: unknown) => { entry.job = { state: "failed", error: error instanceof Error ? error.message : String(error) }; entry.at = now(); },
        )
        .finally(() => clearTimeout(timer));
      return { jobId };
    },
    status(jobId: string): TitleJob {
      prune();
      return jobs.get(jobId)?.job ?? { state: "failed", error: "This title job is no longer known; start it again" };
    },
  };
}
