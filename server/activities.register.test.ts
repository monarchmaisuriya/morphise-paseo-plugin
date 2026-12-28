import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { briefLinesChanged } from "../shared/chat-brief";
import { OPEN_ACTIVITIES_ON_FIRST_VISIT } from "../shared/activities-workspace";
import { registerActivities } from "./activities.register";

it("marks new workspaces for Activities without replacing their metadata and unregisters on stop", async () => {
  const hooks = new Map<string, (payload: unknown) => Promise<unknown>>();
  const server = {
    registerSettings: () => ({ subscribe: () => () => {} }),
    addHook: (name: string, handler: (payload: unknown) => Promise<unknown>) => {
      hooks.set(name, handler);
      return () => { hooks.delete(name); };
    },
    handle: () => {},
  };
  const stop = registerActivities(server as unknown as PluginServerContext);
  const request = { source: { kind: "directory", path: "/new-workspace" }, metadata: { existing: "keep" } };
  expect(await hooks.get("workspace.create.before")!({ request })).toEqual({
    ...request,
    metadata: { existing: "keep", [OPEN_ACTIVITIES_ON_FIRST_VISIT]: true },
  });
  stop();
  expect(hooks.has("workspace.create.before")).toBe(false);
});

it("tells the sidebar to read again when it connects and when the helper is turned on or off, until it leaves", async () => {
  let settingsChanged: () => void = () => {};
  const handlers = new Map<unknown, (input: unknown, context: unknown) => unknown>();
  const server = {
    registerSettings: () => ({ read: async () => ({ status: "ready", values: { helper: false } }), subscribe: (listener: () => void) => { settingsChanged = listener; return () => { settingsChanged = () => {}; }; } }),
    addHook: () => () => {},
    handle: (contract: unknown, handler: never) => { handlers.set(contract, handler); },
  };
  const stop = registerActivities(server as unknown as PluginServerContext);
  const push = vi.fn(), left = new AbortController();
  const open = handlers.get(briefLinesChanged)!({}, { push, signal: left.signal, paseo: {} });
  await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  settingsChanged();
  expect(push).toHaveBeenCalledTimes(2);
  left.abort();
  await open;
  settingsChanged();
  expect(push).toHaveBeenCalledTimes(2);
  stop();
});
