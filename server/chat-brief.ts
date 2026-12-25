/// <reference types="node" />
// Activities on the daemon: each chat's brief, kept in a file per agent and rebuilt from its timeline after each turn and
// on permission prompts. The optional helper (off by default) adds the goal, questions and text to paste for top-level
// chats only. Background agents and Morphise's title helper are left out, so the helper's own turns never trigger it.
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { briefSchema, buildBrief, promptText, type HelperAnswer, helperPrompt, latestReply, memberOf, parseHelperAnswer, visibleBrief, withHelper, type Brief, type BriefView, type LiveState } from "../shared/chat-brief";
import { ASKING_MODE, emptyWorkdir, LEAN, TITLE_HELPER } from "./titles";
import { baseProvider } from "./polish/pages/html-tool";

export const BRIEF_HELPER = "morphise.briefHelper";
const HELPER_TIMEOUT_MS = 120_000;
const READ_LIMIT = 200;
const SAFE_ID = /^[A-Za-z0-9._:-]{1,200}$/;

export const briefDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "activities");

interface Entry { turnId?: string | null; timestamp?: string | null; item?: unknown }
export interface BriefAgent { id: string; parentAgentId: string | null; title: string | null; provider: string; background: boolean; metadata: Record<string, unknown> }
interface HelperHandle { waitForFinish(timeoutMs?: number): Promise<{ status: string; error: string | null; lastMessage: string | null }>; archive(): Promise<unknown> }
export interface BriefPaseo {
  agents: {
    ref(id: string): {
      timeline: { refetch(options: { direction: "tail"; limit: number; wholeTurns?: boolean }): Promise<{ entries: readonly unknown[] }> };
      refresh(): Promise<{ agent: { title?: string | null; labels?: Record<string, string>; status?: string; pendingPermissions?: readonly { id: string; title?: string; name?: string }[]; model?: string | null; provider?: string; archivedAt?: string | null } } | null>;
    };
    list(options: { filter: { labels?: Record<string, string>; includeArchived?: boolean; includeBackground?: boolean }; page?: { limit: number } }): Promise<{ entries: readonly { agent: { id: string; archivedAt?: string | null; background?: boolean } }[] }>;
    create(options: { config: { provider: string; modeId?: string; options?: Record<string, unknown>; mcpServers?: Record<string, never> }; env?: Record<string, string>; cwd: string; prompt: string; background: boolean; title: string; metadata: Record<string, true> }): Promise<HelperHandle>;
  };
  config: { get(): Promise<{ config: { providers?: unknown } }> };
}

export interface BriefDeps {
  dir(): string;
  now(): number;
  helperOn(): Promise<boolean>;
  log(message: string): void;
}

export const defaultBriefDeps = (helperOn: () => Promise<boolean>): BriefDeps => ({ dir: briefDir, now: Date.now, helperOn, log: (message) => console.log(`[morphise] activities: ${message}`) });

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

  const file = (id: string, kind: "brief" | "dismissed") => { if (!SAFE_ID.test(id)) throw new Error("Not an agent id"); return join(deps.dir(), `${id}.${kind}.json`); };
  async function write(path: string, value: unknown) {
    await mkdir(deps.dir(), { recursive: true, mode: 0o700 });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
    await rename(temporary, path);
  }
  async function readBrief(id: string): Promise<Brief | null> {
    try { const parsed = briefSchema.safeParse(JSON.parse(await readFile(file(id, "brief"), "utf8"))); return parsed.success ? parsed.data : null; }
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
    const handle = api().agents.ref(agent.id);
    const { entries } = await handle.timeline.refetch({ direction: "tail", limit: READ_LIMIT, wholeTurns: true });
    const earlier = await readBrief(agent.id);
    let brief = buildBrief(agent, entries as Entry[], stateOf(agent.id), outcomes.get(agent.id) ?? new Map(), deps.now());
    const latest = latestReply(entries as Entry[])?.key ?? null;
    const fresh = helperAnswers.get(agent.id);
    // The helper's fields belong to the reply it read: kept while that is still the latest reply and the helper is on,
    // dropped once a newer reply arrives (answering a question makes one) or the helper is turned off.
    if (fresh && fresh.reply.key === latest) brief = withHelper(brief, fresh.answer, fresh.reply);
    else if (earlier?.helperRead && earlier.helperRead === latest && (await deps.helperOn().catch(() => false))) brief = { ...brief, goal: earlier.goal?.source === "model" ? earlier.goal : brief.goal, questions: earlier.questions, paste: earlier.paste, helperRead: earlier.helperRead };
    helperAnswers.delete(agent.id);
    if (stopped || archivedIds.has(agent.id)) return null;
    await write(file(agent.id, "brief"), brief);
    emit(agent.id);
    if (agent.parentAgentId) emit(agent.parentAgentId);
    return brief;
  }

  /** Runs the helper once per new reply; on any failure the rule fields stay. Its answer is merged by the next locked rebuild. */
  async function help(agent: BriefAgent) {
    if (agent.parentAgentId || helping.has(agent.id) || !(await deps.helperOn().catch(() => false))) return;
    helping.add(agent.id);
    let helper: HelperHandle | null = null;
    let workdir: Awaited<ReturnType<typeof emptyWorkdir>> | null = null;
    try {
      const { entries } = await api().agents.ref(agent.id).timeline.refetch({ direction: "tail", limit: READ_LIMIT, wholeTurns: true });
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
        prompt: helperPrompt(first ? promptText(first.item) ?? "" : "", reply.text),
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

  // After a daemon restart the in-memory state is empty: a brief stored as working or waiting is checked against Paseo once.
  async function settle(id: string, brief: Brief | null): Promise<Brief | null> {
    if (!brief || live.has(id) || (brief.state !== "working" && brief.state !== "waiting") || !paseo) return brief;
    const found = (await paseo.agents.ref(id).refresh().catch(() => null))?.agent;
    if (!found) return brief;
    live.set(id, { running: found.status === "running", outcome: null, since: brief.stateSince, permissions: (found.pendingPermissions ?? []).map((request) => ({ id: request.id, title: request.title || request.name || "Permission" })) });
    return (await rebuild({ id, parentAgentId: brief.parentAgentId, title: brief.title }).catch(() => null)) ?? brief;
  }

  async function view(id: string): Promise<BriefView> {
    const helper = await deps.helperOn().catch(() => false);
    const brief = await settle(id, await readBrief(id));
    const dismissed = await readDismissed(id);
    const members: BriefView["members"] = [];
    if (paseo) {
      const { entries } = await paseo.agents.list({ filter: { labels: { "paseo.parent-agent-id": id }, includeArchived: false }, page: { limit: 50 } }).catch(() => ({ entries: [] as const }));
      for (const { agent } of entries) {
        if (agent.archivedAt || agent.background) continue;
        const child = await settle(agent.id, await readBrief(agent.id));
        if (child) members.push(memberOf(child, await readDismissed(agent.id)));
      }
    }
    return { brief: brief ? visibleBrief(brief, dismissed) : null, members, helper };
  }

  return {
    use(next: BriefPaseo) { paseo ??= next; },
    async turnStarted(agent: BriefAgent) {
      if (skipped(agent)) return;
      setLive(agent.id, { running: true, since: new Date(deps.now()).toISOString() });
      await rebuild(agent).catch((error: unknown) => deps.log(`${agent.id}: ${String(error)}`));
    },
    async turnEnded(agent: BriefAgent, turnId: string | null, outcome: "completed" | "failed" | "canceled") {
      if (skipped(agent)) return;
      // A prompt still open when its turn ends is gone with the turn, whether or not its own hook fired.
      setLive(agent.id, { running: false, outcome, permissions: [], since: new Date(deps.now()).toISOString() });
      if (turnId) { const known = outcomes.get(agent.id) ?? new Map(); known.set(turnId, outcome); if (known.size > 50) known.delete(known.keys().next().value!); outcomes.set(agent.id, known); }
      await rebuild(agent).catch((error: unknown) => deps.log(`${agent.id}: ${String(error)}`));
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
      live.delete(id); outcomes.delete(id); pending.delete(id); helperAnswers.delete(id); listeners.delete(id);
      await Promise.all([rm(file(id, "brief"), { force: true }), rm(file(id, "dismissed"), { force: true })]).catch(() => undefined);
    },
    view,
    async rebuildNow(id: string) {
      const found = await api().agents.ref(id).refresh();
      if (!found) throw new Error("Paseo does not know this agent");
      await rebuild({ id, parentAgentId: found.agent.labels?.["paseo.parent-agent-id"] ?? null, title: found.agent.title ?? null });
      return view(id);
    },
    async dismiss(id: string, itemId: string) {
      const dismissed = await readDismissed(id);
      dismissed.add(itemId);
      await write(file(id, "dismissed"), [...dismissed].slice(-500));
      emit(id);
    },
    listen(id: string, listener: () => void) {
      const set = listeners.get(id) ?? new Set();
      set.add(listener); listeners.set(id, set);
      return () => { set.delete(listener); if (!set.size) listeners.delete(id); };
    },
    readBrief,
    notify: emit,
    stop() { stopped = true; listeners.clear(); },
  };
}
export type BriefStore = ReturnType<typeof createBriefStore>;
