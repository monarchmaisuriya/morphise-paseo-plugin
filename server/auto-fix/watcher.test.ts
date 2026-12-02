import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { DEFAULT_SETTINGS } from "../../shared/auto-fix/settings";
import { CONSENT_METADATA_KEY, WATCH_STATE_METADATA_KEY, type PrSnapshot, type WatchState } from "../../shared/auto-fix/types";
import type { PaseoApi } from "./store";
import { createWatcher } from "./watcher";

vi.mock("@getpaseo/plugin/server", () => ({ execCommand: () => { throw new Error("Real GitHub access forbidden in tests"); } }));
const PR = { owner: "dummy", repo: "app", number: 7, url: "https://github.com/dummy/app/pull/7", headRef: "feature", baseRef: "main" };
const snapshot = (headSha = "head1"): PrSnapshot => ({ state: "OPEN", isDraft: false, headSha, mergeable: "MERGEABLE", mergeStateStatus: "BLOCKED", reviewDecision: null, checks: [{ id: "check", name: "test", status: "completed", conclusion: "failure", detailsUrl: null }], reviews: [], threads: [], issueComments: [], fetchedAt: "2026-12-02T00:00:00Z" });
const cleanups: (() => Promise<void>)[] = [];
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-02T00:00:00Z")); });
afterEach(async () => { await Promise.all(cleanups.splice(0).map((stop) => stop())); vi.useRealTimers(); });

function harness() {
  const metadata: Record<string, Record<string, unknown>> = { owner: {}, outsider: {} };
  const sent: { id: string; text: string; options?: { activeTurnBehavior?: string }; running: boolean }[] = [];
  const hooks = new Map<string, (payload: any, ctx: any) => Promise<unknown>>();
  let failSave = false;
  let saveCount = 0;
  let failAt = -1;
  let failList = false;
  let snap = snapshot();
  let agentStatus = "idle";
  let blockSnapshot: (() => Promise<void>) | undefined;
  let onSave: ((patch: Record<string, unknown>) => Promise<void>) | undefined;
  let onLogs: (() => void) | undefined;
  let onSettings: (() => Promise<void>) | undefined;
  const settings = structuredClone(DEFAULT_SETTINGS);
  const paseo = { agents: {
    ref: (id: string) => ({
      status: null as string | null, cwd: null as string | null, workspaceId: null as string | null, metadata: null as Record<string, unknown> | null,
      async refresh() { this.status = agentStatus; this.cwd = "/dummy/repo"; this.workspaceId = "workspace"; this.metadata = metadata[id]; return { agent: { id, background: false, archivedAt: null } }; },
      async setMetadata(patch: Record<string, unknown>) { saveCount++; if (failSave || saveCount === failAt) throw new Error("metadata disk full"); await onSave?.(patch); metadata[id] = { ...metadata[id], ...structuredClone(patch) }; },
      async send(text: string, options?: { activeTurnBehavior?: string }) { sent.push({ id, text, options, running: agentStatus === "running" }); },
      timeline: { append: async () => ({ seq: 1, epoch: "epoch" }) },
    }),
    async list() { if (failList) throw new Error("agent listing unavailable"); return { entries: Object.entries(metadata).map(([id, value]) => ({ agent: { id, metadata: value, archivedAt: null, background: false } })), pageInfo: { hasMore: false, nextCursor: null } }; },
  } } as unknown as PaseoApi;
  const server = {
    registerSettings: () => ({ read: async () => { await onSettings?.(); return { status: "ready", values: settings }; } }),
    addHook: (name: string, fn: (payload: any, ctx: any) => Promise<unknown>) => { hooks.set(name, fn); return () => hooks.delete(name); },
    notifications: { send: async () => ({ status: "sent", notificationId: "notification" }) },
  } as unknown as PluginServerContext;
  const watcher = createWatcher(server, { resolvePr: async () => PR, fetchSnapshot: async () => { await blockSnapshot?.(); return snap; }, currentLogin: async () => "self", fetchFailedLogs: async () => { onLogs?.(); return "dummy failure"; } });
  cleanups.push(() => watcher.dispose());
  const turn = (name: string, id = "owner") => hooks.get(name)!({ agent: { id, cwd: "/dummy/repo", background: false, metadata: metadata[id] }, outcome: { kind: "completed" } }, { paseo });
  return { watcher, paseo, sent, metadata, settings, hooks, turn,
    failSave: () => { failSave = true; }, recoverSave: () => { failSave = false; }, failList: () => { failList = true; },
    recoverList: () => { failList = false; }, onSave: (fn: (patch: Record<string, unknown>) => Promise<void>) => { onSave = fn; },
    onLogs: (fn: () => void) => { onLogs = fn; },
    onSettings: (fn: () => Promise<void>) => { onSettings = fn; },
    failReservation: () => { failAt = saveCount + 2; },
    snapshot: (value: PrSnapshot) => { snap = value; }, running: () => { agentStatus = "running"; },
    block: (fn: () => Promise<void>) => { blockSnapshot = fn; },
  };
}

it("dispose during the final settings read prevents prompt submission", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  let release!: () => void;
  let entered!: () => void;
  const reading = new Promise<void>((resolve) => { entered = resolve; });
  h.onSave(async (patch) => {
    if ((patch[WATCH_STATE_METADATA_KEY] as WatchState)?.status === "fixing") {
      h.onSettings(() => new Promise<void>((resolve) => { release = resolve; entered(); }));
    }
  });
  const poll = h.watcher.checkNow("owner");
  await reading;
  const stopped = h.watcher.dispose();
  release();
  await Promise.all([poll, stopped]);
  expect(h.sent).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});

it("failed enable persistence rejects and starts no poll", async () => {
  const h = harness(); await h.watcher.use(h.paseo); h.failSave();
  await expect(h.watcher.enable("owner")).rejects.toThrow("metadata disk full");
  expect(h.sent).toEqual([]); expect(vi.getTimerCount()).toBe(0);
  expect(h.metadata.owner[WATCH_STATE_METADATA_KEY]).toBeUndefined();
});

it("restoration retries after a transient directory failure", async () => {
  const h = harness(); h.failList();
  await expect(h.watcher.use(h.paseo)).rejects.toThrow("agent listing unavailable");
  h.recoverList(); await expect(h.watcher.use(h.paseo)).resolves.toBeUndefined();
  expect((await h.watcher.enable("owner")).enabled).toBe(true);
});

it("an off action during directory restoration cannot be overwritten by its stale snapshot", async () => {
  const source = harness(); await source.watcher.use(source.paseo); const stored = await source.watcher.enable("owner");
  const h = harness(); h.metadata.owner[WATCH_STATE_METADATA_KEY] = stored; h.metadata.owner[CONSENT_METADATA_KEY] = true;
  let release!: () => void;
  let entered!: () => void;
  const reading = new Promise<void>((resolve) => { entered = resolve; });
  const original = h.paseo.agents.list;
  h.paseo.agents.list = (async () => {
    const stale = structuredClone(await original.call(h.paseo.agents));
    entered(); await new Promise<void>((resolve) => { release = resolve; }); return stale;
  }) as typeof h.paseo.agents.list;
  const restore = h.watcher.use(h.paseo); await reading;
  await h.watcher.use(h.paseo, { restore: false }); await h.watcher.disable("owner");
  release(); await restore;
  expect((await h.watcher.status("owner"))?.enabled).toBe(false);
  expect(h.metadata.owner[CONSENT_METADATA_KEY]).toBe(false);
  // The source harness has an enabled timer; only that unrelated timer may remain.
  await source.watcher.dispose(); expect(vi.getTimerCount()).toBe(0);
});

it("quarantines malformed metadata visibly without blocking unrelated watches or off", async () => {
  const h = harness(); h.metadata.outsider[WATCH_STATE_METADATA_KEY] = { broken: true };
  await expect(h.watcher.use(h.paseo)).resolves.toBeUndefined();
  expect((await h.watcher.status("outsider"))?.status).toBe("error");
  expect((await h.watcher.status("outsider"))?.enabled).toBe(false);
  expect((await h.watcher.enable("owner")).enabled).toBe(true);
  await h.watcher.disable("outsider");
  expect(h.metadata.outsider[CONSENT_METADATA_KEY]).toBe(false);
  expect(h.metadata.outsider[WATCH_STATE_METADATA_KEY]).toBeNull();
});

it("drops queued CI events when their trigger is switched off", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner"); await h.turn("agent.turn.before");
  await h.watcher.checkNow("owner"); h.settings.triggers.ci = false;
  await h.turn("agent.turn.after");
  expect(h.sent).toEqual([]); expect((await h.watcher.status("owner"))?.attempts).toEqual({});
  expect((await h.watcher.status("owner"))?.pendingEvents).toEqual([]);
});

it("drops queued bot reviews and comments when bot policy changes", async () => {
  const h = harness(); h.settings.triggers.issueComments = true; await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  h.snapshot({ ...snapshot(), checks: [] }); await h.watcher.checkNow("owner");
  await h.turn("agent.turn.before");
  h.snapshot({ ...snapshot(), checks: [], reviews: [{ id: "review", author: "bot", authorIsBot: true, state: "CHANGES_REQUESTED", body: "fix", submittedAt: "now" }], issueComments: [{ id: "comment", author: "bot", authorIsBot: true, body: "fix", createdAt: "now" }] });
  expect((await h.watcher.checkNow("owner")).pendingEvents).toHaveLength(2);
  h.settings.ignoreBotComments = true; await h.turn("agent.turn.after");
  expect(h.sent).toEqual([]); expect((await h.watcher.status("owner"))?.pendingEvents).toEqual([]);
});

it("rechecks settings after slow logs before reserving attempts", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  h.onLogs(() => { h.settings.triggers.ci = false; });
  await h.watcher.checkNow("owner");
  expect(h.sent).toEqual([]); expect((await h.watcher.status("owner"))?.attempts).toEqual({});
});

it("uses host queue admission when a turn starts during the reservation write without a hook", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  h.onSave(async (patch) => { if ((patch[WATCH_STATE_METADATA_KEY] as WatchState)?.status === "fixing") h.running(); });
  await h.watcher.checkNow("owner");
  expect(h.sent).toHaveLength(1);
  expect(h.sent[0].running).toBe(true);
  expect(h.sent[0].options).toEqual({ activeTurnBehavior: "queue" });
});

it("does not submit a reserved event when its trigger is disabled during persistence", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  h.onSave(async (patch) => { if ((patch[WATCH_STATE_METADATA_KEY] as WatchState)?.status === "fixing") h.settings.triggers.ci = false; });
  await h.watcher.checkNow("owner");
  expect(h.sent).toEqual([]);
  expect((await h.watcher.status("owner"))?.status).toBe("watching");
});

it("reserves an attempt durably before sending and sends nothing after reservation failure", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner"); h.failReservation();
  await expect(h.watcher.checkNow("owner")).rejects.toThrow("metadata disk full");
  expect(h.sent).toEqual([]); expect(vi.getTimerCount()).toBe(0);
});

it("queues while running and checks fresh facts at turn end", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner"); await h.turn("agent.turn.before");
  expect((await h.watcher.checkNow("owner")).status).toBe("queued"); expect(h.sent).toEqual([]);
  h.snapshot({ ...snapshot(), checks: [] }); await h.turn("agent.turn.after");
  expect(h.sent).toEqual([]); expect((await h.watcher.status("owner"))?.pendingEvents).toEqual([]);
});

it("deduplicates one head and pauses repeated failures at the attempt limit", async () => {
  const h = harness(); h.settings.maxAttemptsPerSignature = 1; await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  await h.watcher.checkNow("owner"); await h.watcher.checkNow("owner"); expect(h.sent).toHaveLength(1);
  h.snapshot(snapshot("head2")); await h.turn("agent.turn.after");
  expect((await h.watcher.status("owner"))?.status).toBe("paused"); expect(h.sent).toHaveLength(1);
  expect(h.sent[0].id).toBe("owner"); expect(h.metadata.outsider).toEqual({});
});

it("restores a durable watch with its attempts rather than enabling other agents", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner"); await h.watcher.checkNow("owner");
  await h.watcher.dispose();
  const next = harness(); next.metadata.owner = h.metadata.owner;
  await next.watcher.use(next.paseo); await vi.advanceTimersByTimeAsync(0);
  expect(next.sent).toEqual([]); expect((await next.watcher.status("owner"))?.attempts).toEqual({ "ci_failed:test": 1 });
  expect(await next.watcher.status("outsider")).toBeNull();
});

it("refuses foreign persisted ownership and propagates restore failures", async () => {
  const h = harness(); await h.watcher.use(h.paseo); const state = await h.watcher.enable("owner");
  h.metadata.outsider[WATCH_STATE_METADATA_KEY] = state;
  await expect(h.watcher.status("outsider")).rejects.toThrow("different agent");
  const other = harness(); other.failList(); await expect(other.watcher.use(other.paseo)).rejects.toThrow("agent listing unavailable");
});

it("disabled agents revoke consent and archive persists disabled state", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  expect(h.metadata.owner[CONSENT_METADATA_KEY]).toBe(true);
  await h.turn("agent.archive.after");
  expect((h.metadata.owner[WATCH_STATE_METADATA_KEY] as WatchState).enabled).toBe(false);
  expect(h.metadata.owner[CONSENT_METADATA_KEY]).toBe(false); expect(vi.getTimerCount()).toBe(0);
});

it("automatic detection cannot enable a never-consented agent", async () => {
  const h = harness(); h.settings.autoEnableOnPrDetected = true; await h.watcher.use(h.paseo);
  await h.turn("agent.turn.after", "outsider"); expect(h.metadata.outsider).toEqual({}); expect(h.sent).toEqual([]);
});

it("dispose blocks a poll already awaiting GitHub from sending", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  let release!: () => void;
  let entered!: () => void;
  const reading = new Promise<void>((resolve) => { entered = resolve; });
  h.block(() => new Promise<void>((resolve) => { release = resolve; entered(); }));
  const poll = h.watcher.checkNow("owner"); await reading;
  const stop = h.watcher.dispose();
  release();
  await Promise.all([poll, stop]); expect(h.sent).toEqual([]); expect(vi.getTimerCount()).toBe(0);
});

it("a merged PR stops polling and records the terminal state", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  h.snapshot({ ...snapshot(), state: "MERGED" });
  expect((await h.watcher.checkNow("owner")).status).toBe("done");
  expect(vi.getTimerCount()).toBe(0); expect(h.sent).toEqual([]);
});

it("rejects invalid live settings instead of silently applying defaults", async () => {
  const h = harness(); await h.watcher.use(h.paseo); await h.watcher.enable("owner"); h.settings.pollIntervalSeconds = 0;
  await expect(h.watcher.checkNow("owner")).rejects.toThrow();
  expect((await h.watcher.status("owner"))?.status).toBe("error"); expect(h.sent).toEqual([]); expect(vi.getTimerCount()).toBe(0);
});

it("a pause resumes only after its underlying CI problem clears", async () => {
  const h = harness(); h.settings.maxAttemptsPerSignature = 1; await h.watcher.use(h.paseo); await h.watcher.enable("owner");
  await h.watcher.checkNow("owner"); h.snapshot(snapshot("head2")); await h.turn("agent.turn.after");
  expect((await h.watcher.status("owner"))?.status).toBe("paused");
  h.snapshot({ ...snapshot("head3"), checks: [{ id: "check3", name: "test", status: "completed", conclusion: "success", detailsUrl: null }] });
  expect((await h.watcher.checkNow("owner")).attempts).toEqual({});
  h.snapshot(snapshot("head4")); await h.watcher.checkNow("owner"); expect(h.sent).toHaveLength(2);
});
