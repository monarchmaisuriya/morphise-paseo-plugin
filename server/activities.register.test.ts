import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { briefLinesChanged } from "../shared/chat-brief";
import { registerActivities } from "./activities.register";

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
