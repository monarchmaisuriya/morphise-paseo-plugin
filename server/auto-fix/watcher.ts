// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { autofixSettings, AutofixSettingsSchema, type AutofixSettings } from "../../shared/auto-fix/settings";
import { TIMELINE_KIND, TIMELINE_VERSION } from "../../shared/auto-fix/timeline";
import { CONSENT_METADATA_KEY, HISTORY_LIMIT, type AutofixEvent, type HistoryAction, type PrRef, type PrSnapshot, type WatchState } from "../../shared/auto-fix/types";
import { detectEvents, FAILED, signatureOf } from "./diff";
import { currentLogin, fetchFailedLogs, fetchSnapshot, GhUnavailableError, resolvePr } from "./github";
import { buildPrompt } from "./prompts";
import { InvalidWatchStateError, listStates, loadState, revokeState, saveState, type PaseoApi } from "./store";

export interface Watcher {
  use(paseo: PaseoApi, options?: { restore?: boolean }): Promise<void>;
  status(agentId: string): Promise<WatchState | null>;
  findPr(agentId: string): Promise<PrRef | null>;
  enable(agentId: string, prUrl?: string): Promise<WatchState>;
  disable(agentId: string): Promise<WatchState | null>;
  checkNow(agentId: string): Promise<WatchState>;
  list(): Promise<WatchState[]>;
  onChange(listener: (state: WatchState) => void, agentId?: string): () => void;
  dispose(): Promise<void>;
}
export interface WatcherDeps {
  resolvePr: typeof resolvePr;
  fetchSnapshot: typeof fetchSnapshot;
  fetchFailedLogs: typeof fetchFailedLogs;
  currentLogin: typeof currentLogin;
}
const defaultDeps: WatcherDeps = { resolvePr, fetchSnapshot, fetchFailedLogs, currentLogin };
const actionable = new Set(["ci_failed", "changes_requested", "review_threads", "issue_comments", "merge_conflict"]);
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

function valid(event: AutofixEvent, snap: PrSnapshot): boolean {
  if (snap.state !== "OPEN") return false;
  switch (event.kind) {
    case "ci_failed": return event.headSha === snap.headSha && snap.checks.every((c) => c.status === "completed") && snap.checks.some((c) => FAILED.has(c.conclusion) && event.checks.some((e) => e.name === c.name));
    case "merge_conflict": return snap.mergeable === "CONFLICTING";
    case "review_threads": return event.threadIds.some((id) => snap.threads.some((t) => t.id === id && !t.isResolved && !t.isOutdated));
    case "changes_requested": return snap.reviews.filter((r) => r.author === event.reviewer && r.state !== "COMMENTED").at(-1)?.state === "CHANGES_REQUESTED";
    case "issue_comments": return event.commentIds.some((id) => snap.issueComments.some((c) => c.id === id));
    default: return false;
  }
}
function cleared(event: AutofixEvent, snap: PrSnapshot): boolean {
  if (event.kind === "ci_failed") return snap.checks.length > 0 && snap.checks.every((c) => c.status === "completed") && !snap.checks.some((c) => event.checks.some((e) => e.name === c.name) && FAILED.has(c.conclusion));
  if (event.kind === "merge_conflict") return snap.mergeable === "MERGEABLE";
  if (event.kind === "review_threads" || event.kind === "changes_requested") return !valid(event, snap);
  return false;
}
function summary(event: AutofixEvent, action: HistoryAction): string {
  if (event.kind === "merged" || event.kind === "closed") return `PR ${event.kind}; Auto-fix stopped`;
  if (event.kind === "checks_passed") return "All checks passed";
  const what = { ci_failed: "failing CI", changes_requested: "requested changes", review_threads: "review threads", issue_comments: "PR comments", merge_conflict: "merge conflict" }[event.kind];
  if (action === "paused") return `Paused: ${what} reached the attempt limit`;
  if (action === "resumed") return `Resumed: ${what} cleared`;
  return `${action === "prompted" ? "Prompted agent for" : "Skipped"} ${what}`;
}

export function createWatcher(server: PluginServerContext, deps: WatcherDeps = defaultDeps): Watcher {
  const settingsHandle = server.registerSettings(autofixSettings);
  const states = new Map<string, WatchState>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const locks = new Map<string, Promise<unknown>>();
  const busy = new Map<string, boolean>();
  const failures = new Map<string, number>();
  const quarantined = new Set<string>();
  const revoked = new Set<string>();
  const listeners = new Set<{ fn: (state: WatchState) => void; agentId?: string }>();
  const removers: (() => void)[] = [];
  let paseo: PaseoApi | null = null;
  let restoring: Promise<void> | null = null;
  let disposed = false;
  let selfLogin: string | null = null;
  // A fixed worker permit bounds every CLI operation, including log reads.
  let active = 0;
  const waiting: (() => void)[] = [];
  async function gh<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= 2) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      if (disposed) throw new Error("Auto-fix stopped");
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next(); else active--;
    }
  }
  function api() { if (!paseo) throw new Error("Auto-fix has not connected to Paseo"); return paseo; }
  function assertActive() { if (disposed) throw new Error("Auto-fix stopped"); }
  function exclusive<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const run = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(fn);
    locks.set(id, run);
    void run.then(() => { if (locks.get(id) === run) locks.delete(id); }, () => { if (locks.get(id) === run) locks.delete(id); });
    return run;
  }
  async function settings(): Promise<AutofixSettings> {
    const result = await settingsHandle.read();
    if (result.status !== "ready") throw new Error(`Auto-fix settings unavailable: ${result.error}`);
    return AutofixSettingsSchema.parse(result.values);
  }
  function stopTimer(id: string) { clearTimeout(timers.get(id)); timers.delete(id); }
  function emit(state: WatchState) {
    for (const l of listeners) if (!l.agentId || l.agentId === state.agentId) {
      try { l.fn(structuredClone(state)); } catch (error) { console.error("[morphise:auto-fix] state listener failed", error); }
    }
  }
  async function commit(state: WatchState, consent?: boolean): Promise<WatchState> {
    try { await saveState(api(), state, consent); }
    catch (error) {
      stopTimer(state.agentId);
      const failed = { ...state, status: "error" as const, statusDetail: "State could not be saved; Auto-fix stopped. Free storage and explicitly check or enable again.", lastError: errorText(error) };
      states.set(state.agentId, failed); emit(failed);
      console.error(`[morphise:auto-fix] persistence failed for ${state.agentId}; polling stopped`, error);
      throw error;
    }
    states.set(state.agentId, structuredClone(state)); emit(state);
    return structuredClone(state);
  }
  async function notify(config: AutofixSettings, state: WatchState, title: string) {
    if (!config.notify || disposed) return;
    try { await server.notifications.send({ title, body: state.statusDetail, key: `autofix:${state.agentId}:${state.status}`, open: { type: "agent", agentId: state.agentId } }); }
    catch (error) { console.error("[morphise:auto-fix] notification failed", error); }
  }
  function history(state: WatchState, event: AutofixEvent, action: HistoryAction) {
    state.history = [...state.history, { event, action, at: new Date().toISOString() }].slice(-HISTORY_LIMIT);
    state.handledKeys = [...new Set([...state.handledKeys, event.key])].slice(-500);
  }
  async function row(state: WatchState, event: AutofixEvent, action: HistoryAction) {
    if (disposed) return;
    try { await api().agents.ref(state.agentId).timeline.append({ type: "plugin", id: `autofix:${action}:${event.key}`, kind: TIMELINE_KIND, version: TIMELINE_VERSION, data: { event, action, summary: summary(event, action), prUrl: state.pr?.url ?? "" } }); }
    catch (error) { console.error("[morphise:auto-fix] timeline append failed", error); }
  }
  async function idle(id: string): Promise<boolean> {
    if (busy.get(id) === true) return false;
    const ref = api().agents.ref(id);
    await ref.refresh();
    return !busy.get(id) && ref.status === "idle";
  }
  async function schedule(id: string, delay?: number) {
    stopTimer(id);
    const state = states.get(id);
    if (disposed || !state?.enabled || state.status === "done" || state.status === "error") return;
    let config: AutofixSettings;
    try { config = await settings(); }
    catch (error) { stopTimer(id); throw error; }
    if (disposed) return;
    const interval = config.pollIntervalSeconds * 1000;
    const count = failures.get(id) ?? 0;
    const wait = delay ?? (count ? Math.min(5000 * 2 ** Math.min(count - 1, 10), interval) : interval);
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      void exclusive(id, async () => { await poll(id); await schedule(id); }).catch((error) => console.error(`[morphise:auto-fix] poll stopped for ${id}`, error));
    }, wait));
  }
  function paused(state: WatchState, config: AutofixSettings) {
    const result = new Map<string, AutofixEvent>();
    for (const h of [...state.history].reverse()) {
      const sig = signatureOf(h.event);
      if (h.action === "paused" && (state.attempts[sig] ?? 0) >= config.maxAttemptsPerSignature && !result.has(sig)) result.set(sig, h.event);
    }
    return result;
  }
  function rest(state: WatchState, config: AutofixSettings) {
    const first = [...paused(state, config).values()][0];
    state.status = first ? "paused" : "watching";
    state.statusDetail = first ? `${summary(first, "paused")}. Re-enable to retry.` : "";
  }
  function eligible(event: AutofixEvent, state: WatchState, config: AutofixSettings): boolean {
    const snap = state.lastSnapshot;
    if (!snap || !state.pr || !valid(event, snap)) return false;
    // Reuse detection policy for CI/reviews/threads. Conversation comments need a synthetic empty
    // baseline because they are already queued, not newly discovered in this poll.
    const baseline = event.kind === "issue_comments" ? { ...snap, issueComments: [] } : null;
    return detectEvents(baseline, snap, { selfLogin: selfLogin ?? "", settings: config, handledKeys: [], baseRef: state.pr.baseRef }).some((current) => current.key === event.key);
  }
  async function deliver(state: WatchState, config: AutofixSettings): Promise<void> {
    // Log reads can take minutes. Read policy after them, immediately before reserving delivery.
    const failing = state.pendingEvents.flatMap((e) => e.kind === "ci_failed" ? e.checks : []);
    const failedLogs = failing.length && state.pr ? await gh(() => deps.fetchFailedLogs(state.cwd, state.pr!, failing, 12000)) : "";
    if (disposed) return;
    if (!(await idle(state.agentId))) { state.status = "queued"; await commit(state); return; }
    const ref = api().agents.ref(state.agentId);
    await ref.refresh();
    if (ref.metadata?.[CONSENT_METADATA_KEY] !== true) throw new Error("Auto-fix consent was revoked; re-enable explicitly to continue");
    if (disposed || busy.get(state.agentId)) return;
    config = await settings();
    state.pendingEvents = state.pendingEvents.filter((event) => eligible(event, state, config));
    const allowed: AutofixEvent[] = [];
    const newlyPaused: AutofixEvent[] = [];
    for (const event of state.pendingEvents) {
      if ((state.attempts[signatureOf(event)] ?? 0) >= config.maxAttemptsPerSignature) { history(state, event, "paused"); newlyPaused.push(event); }
      else allowed.push(event);
    }
    state.pendingEvents = allowed;
    if (!allowed.length) {
      rest(state, config); await commit(state);
      for (const event of newlyPaused) await row(state, event, "paused");
      if (state.status === "paused") await notify(config, state, "Auto-fix paused");
      return;
    }
    // Reserve before the external send. A crash may spend an attempt without delivery, never the reverse.
    for (const sig of new Set(allowed.map(signatureOf))) state.attempts = { ...state.attempts, [sig]: (state.attempts[sig] ?? 0) + 1 };
    state.pendingEvents = [];
    state.status = "fixing";
    state.statusDetail = summary(allowed[0], "prompted");
    for (const event of allowed) history(state, event, "prompted");
    await commit(state);
    for (const event of newlyPaused) await row(state, event, "paused");
    if (disposed) return;
    config = await settings();
    if (disposed) return;
    const delivering = allowed.filter((event) => eligible(event, state, config));
    if (!delivering.length) { rest(state, config); await commit(state); return; }
    if (busy.get(state.agentId)) {
      // The reservation is consumed but the event remains pending for a later idle boundary.
      state.pendingEvents = allowed; state.status = "queued";
      await commit(state); return;
    }
    if (disposed) return;
    busy.set(state.agentId, true);
    // Idle observations are not atomic with send. The host owns admission and queues if a turn won
    // the race. Non-agent queue admission requires Paseo 0.18.2; older hosts reject, never steer.
    try { await ref.send(buildPrompt(delivering, state, config, { failedLogs }), { activeTurnBehavior: "queue" }); }
    catch (error) {
      busy.delete(state.agentId);
      state.status = "error"; state.statusDetail = "Prompt delivery failed; check the agent and re-enable to retry."; state.lastError = errorText(error);
      await commit(state); throw error;
    }
    for (const event of delivering) await row(state, event, "prompted");
    console.log(`[morphise:auto-fix] submitted ${state.agentId} for ${delivering.length} PR updates with host queue admission`);
  }
  async function poll(id: string): Promise<WatchState> {
    const current = states.get(id);
    if (!current) throw new Error("Auto-fix is not enabled for this agent");
    if (disposed || !current.enabled || !current.pr || current.status === "done") return structuredClone(current);
    const state = structuredClone(current);
    let config: AutofixSettings;
    try { config = await settings(); }
    catch (error) {
      stopTimer(id);
      state.status = "error"; state.statusDetail = "Auto-fix settings are unavailable; fix or reset them, then check again."; state.lastError = errorText(error);
      await commit(state); throw error;
    }
    let snap: PrSnapshot;
    try {
      selfLogin ??= await gh(() => deps.currentLogin(state.cwd));
      snap = await gh(() => deps.fetchSnapshot(state.cwd, state.pr!));
    } catch (error) {
      if (disposed) return current;
      state.lastError = errorText(error);
      if (error instanceof GhUnavailableError) { state.status = "error"; state.statusDetail = error.fix; stopTimer(id); }
      else failures.set(id, (failures.get(id) ?? 0) + 1);
      await commit(state);
      if (state.status === "error") await notify(config, state, "Auto-fix needs attention");
      return state;
    }
    if (disposed) return current;
    failures.delete(id); state.lastError = null;
    const events = detectEvents(state.lastSnapshot, snap, { selfLogin, settings: config, handledKeys: state.handledKeys, baseRef: state.pr!.baseRef });
    state.lastSnapshot = snap; state.lastPolledAt = snap.fetchedAt;
    if (snap.state !== "OPEN") {
      state.status = "done"; state.statusDetail = `PR ${snap.state.toLowerCase()}`; state.pendingEvents = [];
      const end = events.find((e) => e.kind === "merged" || e.kind === "closed");
      if (end) history(state, end, "skipped");
      stopTimer(id); await commit(state);
      if (end) await row(state, end, "skipped");
      await notify(config, state, "Auto-fix stopped"); return state;
    }
    for (const [sig, event] of paused(state, config)) if (cleared(event, snap)) {
      delete state.attempts[sig]; history(state, event, "resumed"); await row(state, event, "resumed");
    }
    for (const e of events) if (e.kind === "checks_passed") { history(state, e, "skipped"); await row(state, e, "skipped"); }
    const freshKeys = new Set(events.map((e) => e.key));
    // Existing queued review replies are only retained while still present in current actionable facts.
    state.pendingEvents = state.pendingEvents.filter((e) => eligible(e, state, config) && (e.kind !== "review_threads" || freshKeys.has(e.key)));
    const queued = new Set(state.pendingEvents.map((e) => e.key));
    state.pendingEvents.push(...events.filter((e) => actionable.has(e.kind) && !queued.has(e.key)));
    if (!state.pendingEvents.length) { rest(state, config); return commit(state); }
    state.status = "queued"; state.statusDetail = `${state.pendingEvents.length} PR updates waiting for the agent`;
    await commit(state);
    if (await idle(id)) await deliver(state, config);
    return structuredClone(states.get(id)!);
  }
  function quarantine(agent: { id: string; cwd: string; workspaceId: string | null }, error: InvalidWatchStateError) {
    if (revoked.has(agent.id) || states.has(agent.id)) return;
    stopTimer(agent.id); quarantined.add(agent.id);
    const state: WatchState = { agentId: agent.id, cwd: agent.cwd || "(unavailable)", workspaceId: agent.workspaceId, pr: null, enabled: false, status: "error", statusDetail: "Saved Auto-fix state is invalid and quarantined. Turn off to clear it, then explicitly re-enable.", pendingEvents: [], handledKeys: [], attempts: {}, lastSnapshot: null, lastPolledAt: null, lastError: error.message, history: [] };
    states.set(agent.id, state); emit(state);
    console.error(`[morphise:auto-fix] quarantined state for ${agent.id}: ${error.message}`);
  }
  async function use(next: PaseoApi, options?: { restore?: boolean }): Promise<void> {
    assertActive(); paseo ??= next;
    if (options?.restore === false) return;
    const attempt = restoring ??= (async () => {
      const stored = await listStates(api(), quarantine);
      if (disposed) return;
      for (const state of stored) if (!revoked.has(state.agentId) && !states.has(state.agentId)) states.set(state.agentId, state);
      for (const state of stored) await schedule(state.agentId, 0);
    })();
    try { await attempt; }
    catch (error) { if (restoring === attempt) restoring = null; throw error; }
  }
  async function status(id: string) { return structuredClone(states.get(id) ?? await loadState(api(), id)); }
  async function enable(id: string, prUrl?: string): Promise<WatchState> {
    return exclusive(id, async () => {
      assertActive();
      const ref = api().agents.ref(id); const result = await ref.refresh();
      if (!result || !ref.cwd) throw new Error(`Agent ${id} is unavailable or has no working directory`);
      if (result.agent?.background || result.agent?.archivedAt) throw new Error("Auto-fix cannot watch an archived or background agent");
      const pr = await gh(() => deps.resolvePr(ref.cwd!, prUrl));
      if (!pr) throw new Error("No pull request found for this agent's branch");
      if (quarantined.has(id)) throw new Error("Auto-fix state is quarantined; turn off to clear it before re-enabling");
      const previous = await status(id);
      const same = previous?.pr?.url === pr.url;
      const lastAction = new Map(previous?.history.map((h) => [h.event.key, h.action]));
      const state: WatchState = { agentId: id, workspaceId: ref.workspaceId, cwd: ref.cwd, pr, enabled: true, status: "idle", statusDetail: "", pendingEvents: [], handledKeys: same ? previous.handledKeys.filter((key) => lastAction.get(key) !== "paused") : [], attempts: {}, lastSnapshot: same ? previous.lastSnapshot : null, lastPolledAt: same ? previous.lastPolledAt : null, lastError: null, history: previous?.history ?? [] };
      assertActive(); await commit(state, true); revoked.delete(id); await schedule(id, 0); return state;
    });
  }
  async function disable(id: string): Promise<WatchState | null> {
    return exclusive(id, async () => {
      assertActive(); revoked.add(id); stopTimer(id);
      if (quarantined.has(id)) {
        await revokeState(api(), id);
        const previous = states.get(id)!;
        quarantined.delete(id);
        const off = { ...previous, enabled: false, status: "idle" as const, statusDetail: "Auto-fix is off; invalid saved state cleared", lastError: null };
        states.set(id, off); emit(off); return off;
      }
      let current: WatchState | null;
      try { current = await status(id); }
      catch (error) {
        if (!(error instanceof InvalidWatchStateError)) throw error;
        console.error(`[morphise:auto-fix] clearing invalid state for ${id}: ${error.message}`);
        await revokeState(api(), id); states.delete(id); return null;
      }
      if (!current) { await api().agents.ref(id).setMetadata({ [CONSENT_METADATA_KEY]: false }); return null; }
      return commit({ ...current, enabled: false, status: "idle", statusDetail: "Auto-fix is off", pendingEvents: [] }, false);
    });
  }
  removers.push(
    server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
      if (("background" in agent && agent.background) || disposed) return;
      busy.set(agent.id, true); await use(paseo);
    }),
    server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
      if (("background" in agent && agent.background) || disposed) return;
      busy.delete(agent.id); await use(paseo);
      if (outcome.kind !== "completed") return;
      await exclusive(agent.id, async () => {
        const current = states.get(agent.id);
        if (current?.enabled && current.status !== "done" && current.status !== "error") { await poll(agent.id); await schedule(agent.id); }
        // Automatic detection requires this agent's independently persisted consent as well as the host switch.
      });
      if (!states.has(agent.id) && agent.metadata[CONSENT_METADATA_KEY] === true && (await settings()).autoEnableOnPrDetected) await enable(agent.id);
    }),
    server.addHook("agent.archive.after", async ({ agent }, { paseo }) => {
      if (("background" in agent && agent.background) || disposed) return;
      await use(paseo, { restore: false }); await disable(agent.id);
      states.delete(agent.id); busy.delete(agent.id); failures.delete(agent.id);
    }),
  );
  return {
    use, status, enable, disable,
    async findPr(id) {
      const bound = (await status(id))?.pr; if (bound) return bound;
      const ref = api().agents.ref(id); await ref.refresh();
      if (!ref.cwd) throw new Error(`Agent ${id} has no working directory`);
      return gh(() => deps.resolvePr(ref.cwd!));
    },
    checkNow(id) { return exclusive(id, async () => {
      assertActive(); const current = states.get(id);
      if (!current?.enabled) throw new Error("Auto-fix is not enabled for this agent");
      const state = await poll(id); await schedule(id); return state;
    }); },
    async list() { return structuredClone([...states.values()]); },
    onChange(fn, agentId) { const listener = { fn, agentId }; listeners.add(listener); return () => listeners.delete(listener); },
    async dispose() {
      disposed = true; for (const id of timers.keys()) stopTimer(id);
      removers.forEach((remove) => remove()); listeners.clear();
      await Promise.allSettled([...locks.values(), ...(restoring ? [restoring] : [])]);
    },
  };
}
