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
  it("keeps a stable empty snapshot without observing an agent", () => {
    const store = createDeliverableStore();
    expect(store.snapshot("agent-a")).toEqual([]);
    expect(store.snapshot("agent-a")).toBe(store.snapshot("agent-a"));
    expect(store.snapshot("agent-b")).toBe(store.snapshot("agent-a"));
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
    stop();
    await flush();
    source.send({ type: "replacement", epoch: "late" });
    await flush();
    expect(source.refetch).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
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
    await flush();
    expect(store.snapshot("agent-a")).toBe(store.snapshot("absent"));
    expect(listener).toHaveBeenCalledTimes(2);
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
