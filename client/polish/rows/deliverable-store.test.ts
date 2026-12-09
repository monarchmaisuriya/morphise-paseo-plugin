import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { AgentTimelineItem } from "../agent-types";
import { createDeliverableStore } from "./deliverable-store";

type Paseo = PluginClientContext["paseo"];
type Timeline = ReturnType<Paseo["agents"]["ref"]>["timeline"];
type Page = Awaited<ReturnType<Timeline["refetch"]>>;
type Event = Parameters<Parameters<Timeline["subscribe"]>[0]>[0];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const reply = (text: string): AgentTimelineItem => ({ type: "assistant_message", text });
const page = (text: string, turnId = "turn-a") => ({
  entries: [{ item: reply(text), turnId, timestamp: "2026-01-01T00:00:00.000Z" }],
}) as unknown as Page;

function history(text: string, seq: number, hasOlder = true): Page {
  return {
    ...page(text, `turn-${seq}`),
    entries: [
      { item: { type: "user_message", text: `prompt-${seq}` }, turnId: `turn-${seq}`, timestamp: "2026-01-01T00:00:00.000Z" },
      ...page(text, `turn-${seq}`).entries,
    ],
    startCursor: { epoch: "history", seq },
    hasOlder,
  } as Page;
}

async function flush() {
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await new Promise<void>((resolve) => queueMicrotask(resolve));
}

function timeline(ready: Promise<void> = Promise.resolve()) {
  let handler: (event: Event) => void = () => {};
  const stop = vi.fn();
  const refetch = vi.fn<Timeline["refetch"]>().mockResolvedValue(page("initial"));
  const subscribe = vi.fn((listener: (event: Event) => void) => {
    handler = listener;
    return Object.assign(stop, { ready });
  });
  return { refetch, subscribe, stop, send: (event: Event["event"], agentId = "agent-a") => handler({ agentId, event } as Event) };
}

function client(first: ReturnType<typeof timeline>, second = timeline()) {
  const ref = vi.fn((agentId: string) => ({ timeline: agentId === "agent-a" ? first : second }));
  return { paseo: { agents: { ref } } as unknown as Paseo, ref };
}

describe("deliverable timeline store", () => {
  it("recovers a mounted target outside the tail without retaining skipped history or reading past it", async () => {
    const source = timeline();
    source.refetch.mockResolvedValueOnce(history("latest", 3000))
      .mockResolvedValueOnce(history("unrelated", 2000))
      .mockResolvedValueOnce(history("old answer", 1000));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    expect(store.snapshot("agent-a")).toEqual([
      { item: { type: "user_message", text: "prompt-1000" }, turnId: "turn-1000" },
      { item: reply("old answer"), turnId: "turn-1000" },
      { item: { type: "user_message", text: "prompt-3000" }, turnId: "turn-3000", contiguous: false },
      { item: reply("latest"), turnId: "turn-3000" },
    ]);
    expect(source.refetch.mock.calls).toEqual([
      [{ direction: "tail", limit: 1000, projection: "projected", wholeTurns: true }],
      [{ direction: "before", cursor: { epoch: "history", seq: 3000 }, limit: 1000, projection: "projected", wholeTurns: true }],
      [{ direction: "before", cursor: { epoch: "history", seq: 2000 }, limit: 1000, projection: "projected", wholeTurns: true }],
    ]);
  });

  it("keeps a stable empty snapshot without observing an agent", () => {
    const store = createDeliverableStore();
    expect(store.snapshot("agent-a")).toEqual([]);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("agent-a"));
    expect(store.snapshot("agent-b")).toBe(store.snapshot("agent-a"));
  });

  it("recovers a requested answer again when the latest tail shifts", async () => {
    const source = timeline();
    source.refetch.mockResolvedValueOnce(history("old answer", 1000));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    source.refetch.mockResolvedValueOnce(history("latest", 3000)).mockResolvedValueOnce(history("old answer", 1000));
    source.send({ type: "turn_completed", provider: "claude" });
    await flush();
    expect(store.snapshot("agent-a").map(({ item }) => "text" in item ? item.text : item.type)).toEqual(["prompt-1000", "old answer", "prompt-3000", "latest"]);
    expect(source.refetch).toHaveBeenCalledTimes(3);
  });

  it("marks a discontinuity instead of joining target windows across skipped history without turn identifiers", async () => {
    const source = timeline();
    const latest = history("latest", 3000);
    const oldest = history("old answer", 1000);
    source.refetch.mockResolvedValueOnce({ ...latest, entries: latest.entries.map((entry) => ({ ...entry, turnId: undefined })) })
      .mockResolvedValueOnce(history("skipped", 2000))
      .mockResolvedValueOnce({ ...oldest, entries: oldest.entries.map((entry) => ({ ...entry, turnId: undefined })) });
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    expect(store.snapshot("agent-a")[0]!.contiguous).toBeUndefined();
    expect(store.snapshot("agent-a")[2]!.contiguous).toBe(false);
    expect(store.snapshot("agent-a")).toHaveLength(4);
  });

  it("discards historical pages invalidated by rewind before publishing them", async () => {
    const source = timeline();
    const pending = deferred<Page>();
    source.refetch.mockResolvedValueOnce(history("latest", 3000)).mockReturnValueOnce(pending.promise)
      .mockResolvedValue(history("replacement", 4000, false));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    source.send({ type: "rewind", epoch: "new", seq: 4, retireFromSeq: 1 });
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    pending.resolve(history("old answer", 1000));
    await flush();
    expect(store.snapshot("agent-a").map(({ item }) => "text" in item ? item.text : item.type)).toEqual(["prompt-4000", "replacement"]);
  });

  it("clears history and active turn if an older-page read fails without retrying", async () => {
    const source = timeline();
    source.refetch.mockResolvedValueOnce(history("old answer", 1000));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    source.refetch.mockResolvedValueOnce(history("latest", 3000)).mockRejectedValueOnce(new Error("older page offline"));
    source.send({ type: "turn_completed", provider: "claude" });
    await flush();
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    expect(store.activeTurn("agent-a")).toBeUndefined();
    expect(source.refetch).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("releases unmounted historical windows and recovers a remounted target with shared listener identity", async () => {
    const source = timeline();
    source.refetch.mockImplementation(async (options) => options?.direction === "before" ? history("old answer", 1000) : history("latest", 3000));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    const tail = store.observe(paseo, "agent-a", listener);
    const first = store.observe(paseo, "agent-a", listener, "text:old answer");
    const second = store.observe(paseo, "agent-a", listener, "text:old answer");
    await flush();
    first();
    await flush();
    expect(store.snapshot("agent-a")).toHaveLength(4);
    second();
    await flush();
    expect(store.snapshot("agent-a")).toHaveLength(2);
    const remount = store.observe(paseo, "agent-a", listener, "text:old answer");
    await flush();
    expect(store.snapshot("agent-a")).toHaveLength(4);
    tail();
    remount();
    expect(source.stop).toHaveBeenCalledTimes(1);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
  });

  it("continues to the enclosing prompt when the host splits a target turn", async () => {
    const source = timeline();
    const target = history("old answer", 1000);
    source.refetch.mockResolvedValueOnce(history("latest", 3000))
      .mockResolvedValueOnce({ ...target, entries: target.entries.slice(1) })
      .mockResolvedValueOnce({ ...history("boundary", 500), entries: [target.entries[0]!] });
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    await flush();
    expect(store.snapshot("agent-a").map(({ item }) => "text" in item ? item.text : item.type)).toEqual(["prompt-1000", "old answer", "prompt-3000", "latest"]);
    expect(source.refetch).toHaveBeenCalledTimes(3);
  });

  it("searches only exact requested keys and stops at exhausted history", async () => {
    const source = timeline();
    source.refetch.mockResolvedValueOnce(history("answer suffix", 3000))
      .mockResolvedValueOnce(history("unrelated", 1000, false));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:answer"));
    await flush();
    expect(store.snapshot("agent-a")).toHaveLength(2);
    expect(source.refetch).toHaveBeenCalledTimes(2);
  });

  it("recovers multiple answer and tool targets in historical order without duplicating their shared page", async () => {
    const source = timeline();
    const old = history("old answer", 1000);
    const tool = { type: "tool_call", callId: "page-call", name: "html_render" } as AgentTimelineItem;
    source.refetch.mockResolvedValueOnce(history("latest", 3000)).mockResolvedValueOnce({ ...old, entries: [...old.entries, { ...old.entries[1]!, item: tool }] });
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "text:old answer"));
    onTestFinished(store.observe(paseo, "agent-a", vi.fn(), "tool:page-call"));
    await flush();
    expect(store.snapshot("agent-a")).toHaveLength(5);
    expect(store.snapshot("agent-a")[2]!.item).toEqual(tool);
    expect(source.refetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["idle", undefined, null],
    ["running", undefined, undefined],
    ["running", { turnId: "active", startedAt: null }, "active"],
  ] as const)("reads active-turn metadata for %s agents", async (status, activeTurn, expected) => {
    const source = timeline();
    source.refetch.mockResolvedValue({ ...page("initial"), agent: { status, activeTurn } } as Page);
    const { paseo } = client(source);
    const store = createDeliverableStore();
    expect(store.activeTurn("agent-a")).toBeUndefined();
    const stop = store.observe(paseo, "agent-a", vi.fn());
    await flush();
    expect(store.activeTurn("agent-a")).toBe(expected);
    stop();
    expect(store.activeTurn("agent-a")).toBeUndefined();
  });

  it("publishes lifecycle changes synchronously and does not overwrite them with an older read", async () => {
    const source = timeline();
    const pending = deferred<Page>();
    source.refetch.mockReturnValueOnce(pending.promise);
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    onTestFinished(store.observe(paseo, "agent-a", listener));
    await flush();
    const empty = store.snapshot("agent-a");
    source.send({ type: "turn_started", provider: "claude", turnId: "active" });
    expect(store.activeTurn("agent-a")).toBe("active");
    expect(store.snapshot("agent-a")).not.toBe(empty);
    expect(listener).toHaveBeenCalledTimes(1);
    source.send({ type: "turn_completed", provider: "claude", turnId: "active" });
    expect(store.activeTurn("agent-a")).toBeNull();
    pending.resolve({ ...page("initial"), agent: { status: "running", activeTurn: { turnId: "stale", startedAt: null } } } as Page);
    await flush();
    expect(store.activeTurn("agent-a")).toBeNull();
  });

  it("subscribes before loading and waits for readiness for a projected whole-turn tail", async () => {
    const ready = deferred<void>();
    const source = timeline(ready.promise);
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    onTestFinished(store.subscribe(paseo, "agent-a", listener));
    expect(source.subscribe).toHaveBeenCalledTimes(1);
    expect(source.refetch).not.toHaveBeenCalled();
    ready.resolve();
    await flush();
    expect(source.refetch).toHaveBeenCalledWith({ direction: "tail", limit: 1000, projection: "projected", wholeTurns: true });
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("initial"), turnId: "turn-a" }]);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("agent-a"));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("shares one observation and releases its snapshot only after the last cleanup", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    const first = store.observe(paseo, "agent-a", listener);
    const second = store.subscribe(paseo, "agent-a", listener);
    await flush();
    const snapshot = store.snapshot("agent-a");
    first();
    first();
    expect(source.stop).not.toHaveBeenCalled();
    expect(store.snapshot("agent-a")).toBe(snapshot);
    second();
    expect(source.subscribe).toHaveBeenCalledTimes(1);
    expect(source.refetch).toHaveBeenCalledTimes(1);
    expect(source.stop).toHaveBeenCalledTimes(1);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
  });

  it("keeps identical source text scoped to actual agent keys", async () => {
    const first = timeline();
    const second = timeline();
    const { paseo, ref } = client(first, second);
    const store = createDeliverableStore();
    const other = vi.fn();
    const stop = store.subscribe(paseo, "agent-a", vi.fn());
    onTestFinished(store.subscribe(paseo, "agent-b", other));
    await flush();
    const snapshot = store.snapshot("agent-b");
    first.send({ type: "replacement", epoch: "new" }, "agent-b");
    await flush();
    expect(first.refetch).toHaveBeenCalledTimes(1);
    expect(ref.mock.calls).toEqual([["agent-a"], ["agent-b"]]);
    stop();
    expect(store.snapshot("agent-a")).toEqual([]);
    expect(store.snapshot("agent-b")).toBe(snapshot);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it("does not follow provider-only panes", async () => {
    const source = timeline();
    const { paseo, ref } = client(source);
    const store = createDeliverableStore();
    store.subscribe(paseo, "provider:parent:child", vi.fn())();
    await flush();
    expect(ref).not.toHaveBeenCalled();
    expect(store.snapshot("provider:parent:child")).toEqual([]);
  });

  it("does not fetch when released before subscription readiness", async () => {
    const ready = deferred<void>();
    const source = timeline(ready.promise);
    const { paseo } = client(source);
    const store = createDeliverableStore();
    store.subscribe(paseo, "agent-a", vi.fn())();
    ready.resolve();
    await flush();
    expect(source.refetch).not.toHaveBeenCalled();
    expect(source.stop).toHaveBeenCalledTimes(1);
  });

  it("ignores a released generation's response after the agent is observed again", async () => {
    const pending = deferred<Page>();
    const source = timeline();
    source.refetch.mockReturnValueOnce(pending.promise).mockResolvedValue(page("new"));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const stop = store.subscribe(paseo, "agent-a", vi.fn());
    await flush();
    stop();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    pending.resolve(page("stale"));
    await flush();
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("new"), turnId: "turn-a" }]);
  });

  it("coalesces events and follows an in-flight initial fetch with one dirty reload", async () => {
    const pending = deferred<Page>();
    const source = timeline();
    source.refetch.mockReturnValueOnce(pending.promise).mockResolvedValue(page("caught up"));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    source.send({ type: "timeline", provider: "claude", item: reply("racing chunk") });
    source.send({ type: "timeline", provider: "claude", item: { type: "user_message", text: "next" } } as Event["event"]);
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(1);
    pending.resolve(page("old"));
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(2);
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("caught up"), turnId: "turn-a" }]);
  });

  it.each([
    { type: "replacement", epoch: "new" },
    { type: "subscription_restored" },
    { type: "rewind", epoch: "same", seq: 8, retireFromSeq: 3 },
  ] as Event["event"][])("discards an in-flight page invalidated by $type", async (event) => {
    const pending = deferred<Page>();
    const source = timeline();
    source.refetch.mockReturnValueOnce(pending.promise).mockResolvedValue(page("replacement"));
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const observed: unknown[] = [];
    onTestFinished(store.subscribe(paseo, "agent-a", () => observed.push(store.snapshot("agent-a"))));
    await flush();
    source.send(event);
    pending.resolve(page("invalidated"));
    await flush();
    expect(observed).toEqual([[{ item: reply("replacement"), turnId: "turn-a" }]]);
    expect(source.refetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    { type: "turn_completed", provider: "claude" },
    { type: "turn_failed", provider: "claude", error: "failed" },
    { type: "turn_canceled", provider: "claude", reason: "canceled" },
  ] as Event["event"][])("reloads authoritative entries on $type", async (event) => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    source.refetch.mockResolvedValue(page("finished", "turn-b"));
    source.send(event);
    source.send(event);
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(2);
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("finished"), turnId: "turn-b" }]);
  });

  it("does not refetch each assistant or reasoning chunk after the initial load", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    const snapshot = store.snapshot("agent-a");
    source.send({ type: "timeline", provider: "claude", item: reply("chunk") });
    source.send({ type: "timeline", provider: "claude", item: { type: "reasoning", text: "thought" } });
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(1);
    expect(store.snapshot("agent-a")).toBe(snapshot);
  });

  it("coalesces non-text timeline events into a reload", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    source.refetch.mockResolvedValue(page("new prompt"));
    const event = { type: "timeline", provider: "claude", item: { type: "user_message", text: "next" } } as Event["event"];
    source.send(event);
    source.send(event);
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(2);
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("new prompt"), turnId: "turn-a" }]);
  });

  it("warns on a failed load without a retry loop and recovers on the next event", async () => {
    const pending = deferred<Page>();
    const source = timeline();
    source.refetch.mockReturnValueOnce(pending.promise);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    source.send({ type: "turn_completed", provider: "claude" });
    const error = new Error("offline");
    pending.reject(error);
    await flush();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("agent-a"), error);
    expect(source.refetch).toHaveBeenCalledTimes(1);
    source.send({ type: "turn_completed", provider: "claude" });
    await flush();
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("initial"), turnId: "turn-a" }]);
    expect(source.refetch).toHaveBeenCalledTimes(2);
  });

  it("warns if subscription establishment fails without fetching", async () => {
    const ready = deferred<void>();
    const source = timeline(ready.promise);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    const { paseo } = client(source);
    const store = createDeliverableStore();
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    const error = new Error("cannot subscribe");
    ready.reject(error);
    await flush();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("agent-a"), error);
    expect(source.refetch).not.toHaveBeenCalled();
    expect(store.snapshot("agent-a")).toEqual([]);
  });

  it("uses the stable empty snapshot when authoritative history becomes empty", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const empty = store.snapshot("agent-a");
    onTestFinished(store.subscribe(paseo, "agent-a", vi.fn()));
    await flush();
    source.refetch.mockResolvedValue({ entries: [] } as unknown as Page);
    source.send({ type: "rewind", epoch: "same", seq: 8, retireFromSeq: 0 });
    await flush();
    expect(store.snapshot("agent-a")).toBe(empty);
  });

  it("cancels a queued reload on final release", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    const stop = store.subscribe(paseo, "agent-a", listener);
    await flush();
    source.send({ type: "turn_completed", provider: "claude" });
    expect(store.activeTurn("agent-a")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    await flush();
    source.send({ type: "replacement", epoch: "late" });
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.snapshot("agent-a")).toEqual([]);
  });

  it("clears the last committed snapshot and notifies when a later reload fails", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    const listener = vi.fn();
    onTestFinished(store.subscribe(paseo, "agent-a", listener));
    await flush();
    source.refetch.mockRejectedValueOnce(new Error("offline"));
    source.send({ type: "turn_completed", provider: "claude" });
    expect(store.activeTurn("agent-a")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    await flush();
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    expect(listener).toHaveBeenCalledTimes(3);
    expect(source.refetch).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("reports subscription errors without refetching a released observation", async () => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    const listener = vi.fn();
    onTestFinished(store.subscribe(paseo, "agent-a", listener));
    await flush();
    source.send({ type: "error", error: "observation released" });
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    expect(listener).toHaveBeenCalledTimes(2);
    source.send({ type: "turn_completed", provider: "claude" });
    await flush();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("agent-a"), "observation released");
    expect(source.refetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { type: "replacement", epoch: "new" },
    { type: "subscription_restored" },
    { type: "rewind", epoch: "same", seq: 8, retireFromSeq: 3 },
  ] as Event["event"][])("immediately clears published entries on $type until refreshed", async (event) => {
    const source = timeline();
    const { paseo } = client(source);
    const store = createDeliverableStore();
    const listener = vi.fn();
    onTestFinished(store.subscribe(paseo, "agent-a", listener));
    await flush();
    const pending = deferred<Page>();
    source.refetch.mockReturnValueOnce(pending.promise);
    source.send(event);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    expect(listener).toHaveBeenCalledTimes(2);
    await flush();
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    pending.resolve(page("refreshed"));
    await flush();
    expect(store.snapshot("agent-a")).toEqual([{ item: reply("refreshed"), turnId: "turn-a" }]);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
