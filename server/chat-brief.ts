/// <reference types="node" />
// Activities on the daemon: each chat's brief, kept in a file per agent and rebuilt from its timeline after each turn and
// on permission prompts. The optional helper (off by default) adds the goal, questions and text to paste for top-level
// chats only. Background agents and Morphise's title helper are left out, so the helper's own turns never trigger it.
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { briefSchema, buildBrief, chatLine, joinBriefs, offersCleanUp, reaches, withoutOldReplies, promptText, type HelperAnswer, helperPrompt, latestReply, memberOf, parseHelperAnswer, visibleBrief, withHelper, type Brief, type BriefView, type ChatLine, type CloseOutItem, type LiveState } from "../shared/chat-brief";
import { ASKING_MODE, emptyWorkdir, LEAN, TITLE_HELPER } from "./titles";
import { baseProvider } from "./polish/pages/html-tool";
import { newestTurnWhole, readBack } from "../shared/timeline-back";
import { execCommand } from "@getpaseo/plugin/server";
import { moveToTrash, type TrashOutcome } from "./machine-cleaner/trash";
import { ownPlanFiles, type Git } from "./plan-files";
import { closeOutActions, gitOutput, type GitOutput, type OtherChat } from "./close-out";
import { createPrStatus } from "./pr-status";
import { defaultDeps as prDeps } from "./workspace-pr";

export const BRIEF_HELPER = "morphise.briefHelper";
const HELPER_TIMEOUT_MS = 120_000;
// The messages before those are read once per chat, in pages; a chat longer than this keeps what the pages held.
const PAGE_LIMIT = 200;
// The latest turn is waited for at most this far back; what is older comes with the background read.
const LATEST_PAGES = 10;
const MOST_PAGES = 250;
const FILES_OFFERED = 5;
// Paseo gives up on an answer after 30 seconds. Removing a large folder takes longer, and stopping git halfway leaves part of it.
const CLOSE_OUT_ANSWER_MS = 20_000;
const CLOSE_OUT_MS = 30 * 60_000;
const SAFE_ID = /^[A-Za-z0-9._:-]{1,200}$/;

export const briefDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "activities");

interface Entry { turnId?: string | null; timestamp?: string | null; item?: unknown }
export interface BriefAgent { id: string; parentAgentId: string | null; title: string | null; provider: string; background: boolean; metadata: Record<string, unknown> }
interface Cursor { epoch: string; seq: number }
interface TimelinePage { entries: readonly unknown[]; hasOlder?: boolean; startCursor?: Cursor | null; staleCursor?: boolean; gap?: boolean }
interface FoundAgent { cwd?: string; title?: string | null; labels?: Record<string, string>; status?: string; pendingPermissions?: readonly { id: string; title?: string; name?: string }[]; model?: string | null; provider?: string; archivedAt?: string | null }
interface HelperHandle { waitForFinish(timeoutMs?: number): Promise<{ status: string; error: string | null; lastMessage: string | null }>; archive(): Promise<unknown> }
export interface BriefPaseo {
  agents: {
    ref(id: string): {
      timeline: { refetch(options: { direction: "tail" | "before"; cursor?: Cursor; limit: number; wholeTurns?: boolean }): Promise<TimelinePage> };
      refresh(): Promise<{ agent: FoundAgent } | null>;
    };
    list(options: { filter: { labels?: Record<string, string>; includeArchived?: boolean; includeBackground?: boolean }; page?: { limit: number; cursor?: string } }): Promise<{ entries: readonly { agent: { id: string; title?: string | null; archivedAt?: string | null; background?: boolean; cwd?: string; status?: string; pendingPermissions?: readonly unknown[]; labels?: Record<string, string> } }[]; pageInfo?: { hasMore: boolean; nextCursor: string | null } }>;
    create(options: { config: { provider: string; modeId?: string; options?: Record<string, unknown>; mcpServers?: Record<string, never> }; env?: Record<string, string>; cwd: string; prompt: string; background: boolean; title: string; metadata: Record<string, true> }): Promise<HelperHandle>;
  };
  config: { get(): Promise<{ config: { providers?: unknown } }> };
}

const isPrompt = (entry: Entry) => promptText(entry.item) !== null;
const enoughRead = (entries: readonly unknown[]) => newestTurnWhole(entries as readonly Entry[], isPrompt);
/** The rows before the first prompt: the end of a turn that began on an older page. */
const beforePrompt = (entries: readonly Entry[]) => { const at = entries.findIndex(isPrompt); return entries.slice(0, at < 0 ? entries.length : at); };

export interface BriefDeps {
  dir(): string;
  now(): number;
  helperOn(): Promise<boolean>;
  log(message: string): void;
  gh(args: string[]): Promise<string>;
  git: Git;
  gitOutput: GitOutput;
  trash(path: string): Promise<TrashOutcome>;
}

const git: Git = (cwd, args) => execCommand("git", args, { cwd, timeout: 10_000 }).then(() => 0, (error: { code?: unknown }) => (typeof error.code === "number" ? error.code : null));

export const defaultBriefDeps = (helperOn: () => Promise<boolean>): BriefDeps => ({ dir: briefDir, now: Date.now, helperOn, log: (message) => console.log(`[morphise] activities: ${message}`), gh: (args) => prDeps.gh(homedir(), args), git, gitOutput, trash: moveToTrash });

/** Hooks leave these alone: hidden helpers, and Morphise's own title and brief helpers. */
export function skipped(agent: { background?: boolean; metadata?: Record<string, unknown> }) {
  return agent.background === true || agent.metadata?.[TITLE_HELPER] === true || agent.metadata?.[BRIEF_HELPER] === true;
}

export function createBriefStore(deps: BriefDeps) {
  let paseo: BriefPaseo | null = null;
  let stopped = false;
  const live = new Map<string, LiveState>();
  const outcomes = new Map<string, Map<string, "completed" | "failed" | "canceled">>();
  const running = new Map<string, Promise<unknown>>();
  const pending = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  const helping = new Set<string>();
  // What reading a chat's older messages gave, for the next rebuild to join; the chats being read, and those whose read
  // failed, which wait for their next turn.
  const histories = new Map<string, { brief: Brief; complete: boolean }>();
  const reading = new Map<string, number>();
  const generations = new Map<string, number>();
  const resetting = new Set<string>();
  const unread = new Set<string>();
  const opened = new Set<string>();
  const prs = createPrStatus(deps);
  const lineListeners = new Set<() => void>();

  const file = (id: string, kind: "brief" | "dismissed") => { if (!SAFE_ID.test(id)) throw new Error("Not an agent id"); return join(deps.dir(), `${id}.${kind}.json`); };
  async function write(path: string, value: unknown) {
    await mkdir(deps.dir(), { recursive: true, mode: 0o700 });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
    await rename(temporary, path);
  }
  async function readBrief(id: string): Promise<Brief | null> {
    // Older derived caches lack task provenance and need a fresh history reconstruction.
    try { const stored = JSON.parse(await readFile(file(id, "brief"), "utf8")), parsed = briefSchema.safeParse(stored); return parsed.success ? { ...parsed.data, whole: parsed.data.whole && "worktrees" in stored && "stepsSource" in stored } : null; }
    catch { return null; }
  }
  async function readDismissed(id: string): Promise<Set<string>> {
    try { const value = JSON.parse(await readFile(file(id, "dismissed"), "utf8")); return new Set(Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []); }
    catch { return new Set(); }
  }
  const emit = (id: string) => { for (const listener of listeners.get(id) ?? []) listener(); };
  const api = () => { if (!paseo) throw new Error("Paseo is not connected yet"); return paseo; };
  const stateOf = (id: string): LiveState => live.get(id) ?? { running: false, outcome: null, since: null, permissions: [] };
  const setLive = (id: string, patch: Partial<LiveState>) => live.set(id, { ...stateOf(id), ...patch });

  // Each chat's sidebar line, read once from the stored briefs and then kept in step with every write.
  let lines: Promise<Map<string, ChatLine>> | null = null;
  const lineOf = async (id: string) => { const brief = await readBrief(id); return brief && chatLine(visibleBrief(brief, await readDismissed(id))); };
  function allLines() {
    return lines ??= (async () => {
      const names = await readdir(deps.dir()).catch(() => [] as string[]);
      const ids = names.flatMap((name) => (name.endsWith(".brief.json") ? [name.slice(0, -".brief.json".length)] : []));
      const found = await Promise.all(ids.map((id) => lineOf(id).catch(() => null)));
      return new Map(found.flatMap((line) => (line ? [[line.agentId, line] as const] : [])));
    })();
  }
  const linesChanged = () => { for (const listener of lineListeners) listener(); };
  async function updateLine(id: string) {
    const all = await allLines(), before = all.get(id);
    // Read last, so two updates at once both end on what is stored now.
    const line = await lineOf(id);
    if (line) all.set(id, line); else all.delete(id);
    if (JSON.stringify(before ?? null) !== JSON.stringify(line)) linesChanged();
  }
  function refreshPrs(id: string, list: Brief["prs"], why: Parameters<typeof prs.refresh>[1]) {
    if (list.length) void prs.refresh(list, why).then((changed) => { if (changed && !stopped) emit(id); });
  }

  type HelperResult = { answer: HelperAnswer; reply: NonNullable<ReturnType<typeof latestReply>> };
  const archivedIds = new Set<string>();
  const helperAnswers = new Map<string, HelperResult>();

  /** One rebuild per agent at a time; a newer request while one runs makes it run once more after. Every write goes through here. */
  function rebuild(agent: Pick<BriefAgent, "id" | "parentAgentId" | "title">): Promise<Brief | null> {
    if (running.has(agent.id)) { pending.add(agent.id); return running.get(agent.id) as Promise<Brief | null>; }
    const run = (async () => {
      try { return await build(agent); }
      finally {
        running.delete(agent.id);
        if (pending.delete(agent.id) && !stopped && !archivedIds.has(agent.id)) void rebuild(agent);
      }
    })();
    running.set(agent.id, run);
    return run;
  }

  async function build(agent: Pick<BriefAgent, "id" | "parentAgentId" | "title">): Promise<Brief | null> {
    if (stopped || archivedIds.has(agent.id)) return null;
    const generation = generations.get(agent.id) ?? 0;
    const handle = api().agents.ref(agent.id);
    const page = await readBack(handle.timeline, enoughRead, LATEST_PAGES);
    const { entries } = page;
    const stored = await readBrief(agent.id);
    const earlier = resetting.has(agent.id) || !opened.has(agent.id) ? null : stored;
    let brief = buildBrief(agent, entries as Entry[], stateOf(agent.id), outcomes.get(agent.id) ?? new Map(), deps.now(), earlier);
    const history = histories.get(agent.id);
    if (page.hasOlder) brief = withOlder(brief, earlier, history);
    else brief.whole = true;
    const latest = latestReply(entries as Entry[]);
    const fresh = helperAnswers.get(agent.id);
    const kept = stored && (stored.helperRead || stored.goal?.source === "model") && (await deps.helperOn().catch(() => false)) ? stored : null;
    // What the chat is for outlives the reply it was read from. The questions and text to paste belong to that reply:
    // they go once a newer one arrives, and the questions already when the chat gets its next message.
    if (kept?.goal?.source === "model") brief = { ...brief, goal: kept.goal };
    if (fresh && latest && fresh.reply.key === latest.key) brief = withHelper(brief, fresh.answer, fresh.reply);
    else if (kept?.helperRead && latest && kept.helperRead === latest.key) brief = { ...brief, questions: kept.questions, paste: kept.paste, helperRead: kept.helperRead };
    if (latest?.answered) brief = { ...brief, questions: [] };
    helperAnswers.delete(agent.id);
    if (stopped || archivedIds.has(agent.id) || generation !== (generations.get(agent.id) ?? 0)) return null;
    await allLines();
    await write(file(agent.id, "brief"), brief);
    if (!stored) opened.add(agent.id);
    resetting.delete(agent.id);
    if (history) histories.delete(agent.id);
    if (!brief.whole && page.startCursor) void readOlder(agent, page.startCursor, beforePrompt(entries as Entry[]));
    await updateLine(agent.id);
    emit(agent.id);
    if (agent.parentAgentId) emit(agent.parentAgentId);
    return brief;
  }

  /** The brief of the latest messages with what is known of the chat before them. */
  function withOlder(brief: Brief, stored: Brief | null, history: { brief: Brief; complete: boolean } | undefined): Brief {
    if (history) {
      // Turns that ended while the older messages were read are in the stored brief only.
      const newest = Date.parse(history.brief.activity[0]?.at ?? "");
      const since = stored && { ...stored, activity: stored.activity.filter((turn) => turn.at !== null && Date.parse(turn.at) > newest) };
      return { ...joinBriefs(since ? joinBriefs(history.brief, since) : history.brief, brief), whole: history.complete };
    }
    return stored ? { ...joinBriefs(stored, brief), whole: stored.whole && reaches(stored, brief) } : brief;
  }

  /** Reads the chat's messages before `start`, page by page, and rebuilds with them. `rest` is what was read of the turn
   *  that goes on past `start`: a page can begin in the middle of a long turn, so its rows wait for the page with its prompt.
   *  Never awaited by a hook: a long chat takes a while. */
  async function readOlder(agent: Pick<BriefAgent, "id" | "parentAgentId" | "title">, start: Cursor, rest: Entry[]) {
    const generation = generations.get(agent.id) ?? 0;
    if (reading.get(agent.id) === generation || unread.has(agent.id)) return;
    reading.set(agent.id, generation);
    try {
      let cursor = start, history: Brief | null = null, complete = false;
      for (let count = 0; count < MOST_PAGES && !complete; count++) {
        const page = await api().agents.ref(agent.id).timeline.refetch({ direction: "before", cursor, limit: PAGE_LIMIT, wholeTurns: true });
        if (stopped || archivedIds.has(agent.id) || generation !== (generations.get(agent.id) ?? 0)) return;
        if (page.staleCursor || page.gap) throw new Error("the chat's history changed while it was read");
        const rows = [...(page.entries as Entry[]), ...rest];
        rest = page.hasOlder ? beforePrompt(rows) : [];
        const older = rest.length === rows.length ? null : buildBrief(agent, rows.slice(rest.length), { running: false, outcome: null, since: null, permissions: [] }, outcomes.get(agent.id) ?? new Map(), deps.now());
        if (older) history = history ? joinBriefs(older, history) : older;
        complete = !page.hasOlder;
        if (complete) break;
        if (!page.startCursor || page.startCursor.seq >= cursor.seq) throw new Error("the chat's older messages could not be reached");
        cursor = page.startCursor;
      }
      if (!history) return;
      histories.set(agent.id, { brief: history, complete });
      if (!complete) unread.add(agent.id);
      await rebuild(agent);
    } catch (error) { if (generation === (generations.get(agent.id) ?? 0)) { unread.add(agent.id); deps.log(`${agent.id}: older messages: ${error instanceof Error ? error.message : String(error)}`); } }
    finally { if (reading.get(agent.id) === generation) reading.delete(agent.id); }
  }

  /** Runs the helper once per new reply; on any failure the rule fields stay. Its answer is merged by the next locked rebuild. */
  async function help(agent: BriefAgent) {
    if (agent.parentAgentId || helping.has(agent.id) || !(await deps.helperOn().catch(() => false))) return;
    helping.add(agent.id);
    let helper: HelperHandle | null = null;
    let workdir: Awaited<ReturnType<typeof emptyWorkdir>> | null = null;
    try {
      const { entries } = await readBack(api().agents.ref(agent.id).timeline, enoughRead, LATEST_PAGES);
      const reply = latestReply(entries as Entry[]);
      const first = (entries as Entry[]).find((entry) => promptText(entry.item) !== null);
      if (!reply) return;
      const brief = await readBrief(agent.id);
      if (brief?.helperRead === reply.key) return;
      const providers = await api().config.get().then(({ config }) => config.providers, () => undefined);
      const providerName = agent.provider.split("/")[0]!;
      const base = baseProvider(providerName, providers);
      const lean = LEAN[base];
      // The chat's own model: the hook payload names the provider only.
      const model = (await api().agents.ref(agent.id).refresh().catch(() => null))?.agent.model ?? null;
      workdir = await emptyWorkdir("brief-");
      helper = await api().agents.create({
        config: { provider: model ? `${providerName}/${model}` : agent.provider, ...(ASKING_MODE[base] && { modeId: ASKING_MODE[base] }), ...(lean && { options: lean.options, mcpServers: {} }) },
        ...(lean && { env: lean.env }),
        cwd: workdir.path,
        prompt: helperPrompt((brief?.whole && brief.source?.text) || (first ? promptText(first.item) ?? "" : ""), reply.text),
        background: true,
        title: "Morphise Activities helper",
        metadata: { [BRIEF_HELPER]: true },
      });
      const result = await helper.waitForFinish(HELPER_TIMEOUT_MS);
      const answer = result.status === "idle" ? parseHelperAnswer(result.lastMessage ?? "") : null;
      if (!answer) { deps.log(`${agent.id}: the helper gave no usable answer (${result.status})`); return; }
      if (stopped || archivedIds.has(agent.id)) return;
      helperAnswers.set(agent.id, { answer, reply });
      await rebuild(agent);
      // A rebuild already running when the answer arrived merges it on its follow-up run.
    } catch (error) { deps.log(`${agent.id}: helper failed: ${error instanceof Error ? error.message : String(error)}`); }
    finally {
      helping.delete(agent.id);
      await helper?.archive().catch(() => undefined);
      await workdir?.remove().catch(() => undefined);
    }
  }

  const openPrompts = (found: FoundAgent): LiveState["permissions"] => (found.pendingPermissions ?? []).map((request) => ({ id: request.id, title: request.title || request.name || "Permission" }));

  // After a daemon restart the in-memory state is empty: a brief stored as working or waiting is checked against Paseo once.
  async function settle(id: string, brief: Brief | null): Promise<Brief | null> {
    if (!brief || live.has(id) || (brief.state !== "working" && brief.state !== "waiting") || !paseo) return brief;
    const found = (await paseo.agents.ref(id).refresh().catch(() => null))?.agent;
    if (!found) return brief;
    live.set(id, { running: found.status === "running", outcome: null, since: brief.stateSince, permissions: openPrompts(found) });
    return (await rebuild({ id, parentAgentId: brief.parentAgentId, title: brief.title }).catch(() => null)) ?? brief;
  }

  /** Reopening validates cached history because timeline resets may have happened without an observer. */
  async function readWhenOpened(id: string, brief: Brief | null) {
    if (opened.has(id) || archivedIds.has(id) || !paseo) return;
    opened.add(id);
    const found = (await paseo.agents.ref(id).refresh().catch(() => null))?.agent;
    if (!found || found.archivedAt) return;
    // The rebuild keeps the state the stored brief had.
    if (!live.has(id)) live.set(id, { running: found.status === "running", outcome: brief?.state === "failed" ? "failed" : brief?.state === "done" ? "completed" : null, since: brief?.stateSince ?? null, permissions: openPrompts(found) });
    generations.set(id, (generations.get(id) ?? 0) + 1);
    resetting.add(id);
    histories.delete(id); unread.delete(id);
    await running.get(id);
    await rebuild({ id, parentAgentId: found.labels?.["paseo.parent-agent-id"] ?? null, title: found.title ?? null });
  }

  async function view(id: string): Promise<BriefView> {
    const helper = await deps.helperOn().catch(() => false);
    let brief = await settle(id, await readBrief(id));
    if (brief) { await readWhenOpened(id, brief); brief = await readBrief(id); }
    else void readWhenOpened(id, brief).catch(error => deps.log(`${id}: ${String(error)}`));
    const dismissed = await readDismissed(id);
    const members: BriefView["members"] = [];
    let cleanupBlocked = !paseo;
    if (paseo) {
      const seen = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = await paseo.agents.list({ filter: { labels: { "paseo.parent-agent-id": id }, includeArchived: false, includeBackground: true }, page: { limit: 50, ...(cursor ? { cursor } : {}) } }).catch(() => null);
        if (!page) { cleanupBlocked = true; break; }
        for (const { agent } of page.entries) {
          if (agent.archivedAt) continue;
          const active = agent.status === "running" || agent.status === "initializing";
          if (active || !agent.status || agent.pendingPermissions?.length) cleanupBlocked = true;
          if (agent.background) continue;
          const child = await settle(agent.id, await readBrief(agent.id));
          if (child) members.push(memberOf({ ...child, title: agent.title ?? child.title }, await readDismissed(agent.id)));
          else members.push({ agentId: agent.id, title: agent.title ?? null, state: active ? "working" : agent.status === "error" ? "failed" : "idle", goal: null, needsYou: 0 });
        }
        if (!page.pageInfo?.hasMore) break;
        cursor = page.pageInfo.nextCursor ?? undefined;
        if (!cursor || seen.has(cursor) || seen.size >= 9) { cleanupBlocked = true; break; }
        seen.add(cursor);
      } while (cursor);
    }
    if (!brief) return { brief: null, members, helper };
    // A chat renamed since the last rebuild shows its new title.
    const parent = (await paseo?.agents.ref(id).refresh().catch(() => null))?.agent;
    if (!parent || parent.status === "running" || parent.status === "initializing" || parent.pendingPermissions?.length) cleanupBlocked = true;
    const title = parent?.title ?? brief.title;
    const shown = { ...visibleBrief(brief, dismissed), title };
    // The brief is shown at once; a status GitHub has yet to give follows as a change.
    const listed = { ...shown, prs: prs.attach(shown.prs), files: offersCleanUp({ brief: shown, members, helper, cleanupBlocked }) ? (await planFiles(id, shown)).slice(-FILES_OFFERED) : [] };
    refreshPrs(id, shown.prs, "auto");
    return { brief: withoutOldReplies(listed), members, helper, ...(cleanupBlocked ? { cleanupBlocked } : {}) };
  }

  async function planFiles(id: string, brief: Brief) {
    if (!paseo || !brief.files.some((entry) => entry.created)) return [];
    const cwd = (await paseo.agents.ref(id).refresh().catch(() => null))?.agent.cwd;
    return cwd ? ownPlanFiles(brief.files, cwd, deps.git) : [];
  }

  // Items being done now, by the chat they were pressed in, and why the last try of one failed.
  interface Closing { id: string; item: CloseOutItem | null; work: Promise<void> }
  const closing = new Map<string, Closing>();
  const closeOutFailures = new Map<string, string>();

  async function otherChats(id: string): Promise<OtherChat[]> {
    const found: OtherChat[] = [];
    for (let cursor: string | undefined, more = true; more;) {
      const page = await api().agents.list({ filter: { includeArchived: false, includeBackground: true }, page: { limit: 200, ...(cursor ? { cursor } : {}) } });
      for (const { agent } of page.entries) if (agent.id !== id && !agent.archivedAt && agent.cwd) found.push({ cwd: agent.cwd, running: agent.status === "running" || agent.status === "initializing", child: agent.labels?.["paseo.parent-agent-id"] === id });
      cursor = page.pageInfo?.nextCursor ?? undefined;
      more = page.pageInfo?.hasMore === true && !!cursor;
    }
    return found;
  }

  /** What the chat may be offered to tidy in git now, by the item's id. */
  async function closeOutNow(id: string) {
    const shown = await view(id), { brief } = shown;
    if (!brief || !offersCleanUp(shown) || (!brief.worktrees.length && !brief.prs.length)) return [];
    const cwd = (await api().agents.ref(id).refresh())?.agent.cwd;
    return cwd ? closeOutActions(brief.worktrees, { cwd, shipped: brief.prs.length > 0 }, await otherChats(id), deps.gitOutput, (message) => deps.log(`${id}: ${message}`)) : [];
  }

  async function closeOut(id: string): Promise<CloseOutItem[]> {
    const [actions, dismissed] = [await closeOutNow(id), await readDismissed(id)];
    const busy = [...closing.values()].flatMap((entry) => (entry.id === id && entry.item ? [{ ...entry.item, blocked: null, running: true }] : []));
    return [...busy, ...actions.flatMap(({ item }) => {
      if (closing.has(item.id) || dismissed.has(item.id)) return [];
      const failure = closeOutFailures.get(item.id);
      return [failure ? { ...item, notes: [`The last try failed: ${failure}`, ...item.notes] } : item];
    })];
  }

  /** Does one item, worked out again first: the chat, its folders and other chats may have moved on since it was drawn. */
  async function runCloseOut(id: string, itemId: string): Promise<{ done: boolean }> {
    let entry = closing.get(itemId);
    if (!entry) {
      const started: Closing = { id, item: null, work: Promise.resolve() };
      entry = started;
      closing.set(itemId, started);
      started.work = (async () => {
        const action = (await closeOutNow(id)).find((found) => found.item.id === itemId);
        if (!action) throw new Error("This is no longer offered: it is done, it changed, or the chat is working again");
        if (action.item.blocked) throw new Error(action.item.blocked);
        started.item = action.item;
        await deps.gitOutput(action.cwd, action.args, CLOSE_OUT_MS);
        closeOutFailures.delete(itemId);
      })().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (started.item) closeOutFailures.set(itemId, message);
        deps.log(`${id}: ${itemId}: ${message}`);
        throw error;
      }).finally(() => { closing.delete(itemId); emit(id); });
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<{ done: boolean }>((resolve) => { timer = setTimeout(() => resolve({ done: false }), CLOSE_OUT_ANSWER_MS); });
    try { return await Promise.race([entry.work.then(() => ({ done: true })), late]); }
    finally { clearTimeout(timer); }
  }

  async function dismiss(id: string, itemId: string) {
    const dismissed = await readDismissed(id);
    dismissed.add(itemId);
    await allLines();
    await write(file(id, "dismissed"), [...dismissed].slice(-500));
    await updateLine(id);
    emit(id);
  }

  return {
    use(next: BriefPaseo) { paseo = next; },
    async turnStarted(agent: BriefAgent) {
      if (skipped(agent)) return;
      setLive(agent.id, { running: true, since: new Date(deps.now()).toISOString() });
      await rebuild(agent).catch((error: unknown) => deps.log(`${agent.id}: ${String(error)}`));
    },
    async turnEnded(agent: BriefAgent, turnId: string | null, outcome: "completed" | "failed" | "canceled") {
      if (skipped(agent)) return;
      // A prompt still open when its turn ends is gone with the turn, whether or not its own hook fired.
      setLive(agent.id, { running: false, outcome, permissions: [], since: new Date(deps.now()).toISOString() });
      unread.delete(agent.id);
      if (turnId) { const known = outcomes.get(agent.id) ?? new Map(); known.set(turnId, outcome); if (known.size > 50) known.delete(known.keys().next().value!); outcomes.set(agent.id, known); }
      const brief = await rebuild(agent).catch((error: unknown) => { deps.log(`${agent.id}: ${String(error)}`); return null; });
      // The turn may have pushed or merged; only a chat someone is looking at is worth a call.
      if (brief && listeners.has(agent.id)) refreshPrs(agent.id, brief.prs, "turn");
      void help(agent);
    },
    async permissionOpened(agent: BriefAgent, request: { id: string; title?: string; name: string }) {
      if (skipped(agent)) return;
      const permissions = stateOf(agent.id).permissions.filter((entry) => entry.id !== request.id);
      setLive(agent.id, { permissions: [...permissions, { id: request.id, title: request.title || request.name }], since: new Date(deps.now()).toISOString() });
      await rebuild(agent).catch((error: unknown) => deps.log(`${agent.id}: ${String(error)}`));
    },
    async permissionClosed(agent: BriefAgent, requestId: string) {
      if (skipped(agent)) return;
      setLive(agent.id, { permissions: stateOf(agent.id).permissions.filter((entry) => entry.id !== requestId) });
      await rebuild(agent).catch((error: unknown) => deps.log(`${agent.id}: ${String(error)}`));
    },
    async archived(id: string) {
      // No write after this: a rebuild in flight finishes first, and later ones and helper answers are refused.
      archivedIds.add(id);
      await running.get(id)?.catch(() => undefined);
      live.delete(id); outcomes.delete(id); pending.delete(id); helperAnswers.delete(id); histories.delete(id); listeners.delete(id);
      await Promise.all([rm(file(id, "brief"), { force: true }), rm(file(id, "dismissed"), { force: true })]).catch(() => undefined);
      await updateLine(id);
    },
    view,
    async rebuildNow(id: string, fresh = false, reset = false) {
      if (reset) {
        generations.set(id, (generations.get(id) ?? 0) + 1);
        resetting.add(id);
        histories.delete(id); unread.delete(id); opened.delete(id);
        await running.get(id);
      }
      const found = await api().agents.ref(id).refresh();
      if (!found) throw new Error("Paseo does not know this agent");
      await rebuild({ id, parentAgentId: found.agent.labels?.["paseo.parent-agent-id"] ?? null, title: found.agent.title ?? null });
      const next = await view(id);
      if (fresh && next.brief) refreshPrs(id, next.brief.prs, "press");
      return next;
    },
    dismiss,
    /** One turn's reply, by when it was asked. */
    async reply(id: string, at: string) { return (await readBrief(id))?.activity.find((turn) => turn.at === at)?.reply ?? null; },
    async findTurns(id: string, matches: (text: string) => boolean) {
      return ((await readBrief(id))?.activity ?? []).flatMap((turn) => turn.at && matches([turn.request, turn.text, turn.reply ?? ""].join("\n")) ? [turn.at] : []);
    },
    async trashFile(id: string, itemId: string, identity?: string) {
      // Only what the panel would be offered now: the chat may have started again since it was drawn.
      const found = (await view(id)).brief?.files.find((entry) => entry.id === itemId);
      if (!found) throw new Error("This plan file is no longer offered: it is gone, git tracks it now, or the chat is working again");
      if (!identity || identity !== found.identity) throw new Error("The plan file changed. Refresh Activities and review it again.");
      const outcome = await deps.trash(found.path);
      if (!outcome.ok) throw new Error(outcome.message ?? "The file could not be moved to the Trash");
      await dismiss(id, itemId);
    },
    closeOut,
    runCloseOut,
    /** The sidebar lines of every chat; none while the helper that finds questions is off. */
    async lines() { return (await deps.helperOn().catch(() => false)) ? [...(await allLines()).values()] : []; },
    listenLines(listener: () => void) { lineListeners.add(listener); return () => { lineListeners.delete(listener); }; },
    listen(id: string, listener: () => void) {
      const set = listeners.get(id) ?? new Set();
      set.add(listener); listeners.set(id, set);
      return () => { set.delete(listener); if (!set.size) { listeners.delete(id); opened.delete(id); } };
    },
    linesChanged,
    readBrief,
    notify: emit,
    stop() { stopped = true; listeners.clear(); lineListeners.clear(); },
  };
}
export type BriefStore = ReturnType<typeof createBriefStore>;
