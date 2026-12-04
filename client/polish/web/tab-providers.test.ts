import { expect, it, vi } from "vitest";
import type { PluginClientContext } from "@getpaseo/plugin/client";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
import { observeTabProviders } from "./tab-provider-colors";

function directory() {
  let observer: { snapshot(value: unknown): void; update(value: unknown): void };
  let provider: string | null = "claude";
  const release = vi.fn(async () => {});
  const unsubscribe = vi.fn();
  const refresh = vi.fn(async () => ({ agent: provider ? { id: "a1", provider } : null }));
  const list = vi.fn(async () => ({ subscription: { release, subscribe: (value: typeof observer) => { observer = value; return unsubscribe; } } }));
  const paseo = { agents: { list, ref: () => ({ refresh }) } } as unknown as PluginClientContext["paseo"];
  return { paseo, list, release, unsubscribe, refresh, update: (value: unknown) => observer.update(value), snapshot: () => observer.snapshot({ entries: [] }), provider: (value: string | null) => { provider = value; } };
}

it("follows directory provider changes and removals without another feature's subscription", async () => {
  const source = directory();
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1", "a1"]);
  await vi.waitFor(() => expect(lookup.providerOf("a1")).toBe("claude"));
  expect(source.list).toHaveBeenCalledWith({ subscribe: {}, filter: { includeBackground: true, includeInternal: true } });
  source.update({ type: "agent_update", payload: { kind: "upsert", agent: { id: "a1", provider: "codex" } } });
  expect(lookup.providerOf("a1")).toBe("codex");
  source.update({ type: "agent_update", payload: { kind: "remove", agentId: "a1" } });
  expect(lookup.providerOf("a1")).toBeUndefined();
  lookup.reconcile([]);
  expect(source.release).toHaveBeenCalledOnce();
  expect(source.unsubscribe).toHaveBeenCalledOnce();
});

it("reconciles reconnect snapshots even when the directory page omits the visible agent", async () => {
  const source = directory();
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1"]);
  await vi.waitFor(() => expect(lookup.providerOf("a1")).toBe("claude"));
  source.provider("opencode");
  source.snapshot();
  await vi.waitFor(() => expect(lookup.providerOf("a1")).toBe("opencode"));
  lookup.stop();
  expect(source.release).toHaveBeenCalledOnce();
});

it("does not overwrite a live update with an older refresh", async () => {
  const source = directory();
  let resolve!: (value: { agent: { id: string; provider: string } }) => void;
  source.refresh.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1"]);
  await vi.waitFor(() => expect(source.refresh).toHaveBeenCalledOnce());
  source.update({ type: "agent_update", payload: { kind: "upsert", agent: { id: "a1", provider: "codex" } } });
  resolve({ agent: { id: "a1", provider: "claude" } });
  await Promise.resolve();
  expect(lookup.providerOf("a1")).toBe("codex");
  lookup.stop();
});

it("releases a directory acquired after the last tab closes", async () => {
  const source = directory();
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1"]);
  lookup.reconcile([]);
  await vi.waitFor(() => expect(source.release).toHaveBeenCalledOnce());
  expect(source.refresh).not.toHaveBeenCalled();
  expect(lookup.providerOf("a1")).toBeUndefined();
  lookup.stop();
});

it("clears a failed refresh and ignores updates for agents without tabs", async () => {
  const source = directory();
  source.refresh.mockRejectedValueOnce(new Error("offline"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1"]);
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  source.update({ type: "agent_update", payload: { kind: "upsert", agent: { id: "unseen", provider: "codex" } } });
  expect(lookup.providerOf("a1")).toBeUndefined();
  expect(lookup.providerOf("unseen")).toBeUndefined();
  lookup.stop();
  warn.mockRestore();
});

it("does not reuse refresh revisions when one tab closes and reopens beside another", async () => {
  const source = directory();
  let old!: (value: { agent: { id: string; provider: string } }) => void;
  source.refresh.mockImplementationOnce(() => new Promise((resolve) => { old = resolve; }));
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1", "a2"]);
  await vi.waitFor(() => expect(source.refresh).toHaveBeenCalledTimes(2));
  lookup.reconcile(["a2"]);
  source.provider("codex");
  lookup.reconcile(["a1", "a2"]);
  await vi.waitFor(() => expect(lookup.providerOf("a1")).toBe("codex"));
  old({ agent: { id: "a1", provider: "claude" } });
  await Promise.resolve();
  expect(lookup.providerOf("a1")).toBe("codex");
  lookup.stop();
});

it("acquires again on a new tab after directory acquisition failed", async () => {
  const source = directory();
  source.list.mockRejectedValueOnce(new Error("offline"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const lookup = observeTabProviders(source.paseo, vi.fn());
  lookup.reconcile(["a1"]);
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  lookup.reconcile(["a1"]);
  expect(source.list).toHaveBeenCalledOnce();
  lookup.reconcile(["a1", "a2"]);
  await vi.waitFor(() => expect(lookup.providerOf("a1")).toBe("claude"));
  expect(source.list).toHaveBeenCalledTimes(2);
  lookup.stop();
  warn.mockRestore();
});
