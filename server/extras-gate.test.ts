import type { PluginServerContext } from "@getpaseo/plugin/server";
import { expect, it } from "vitest";
import { gatedServer } from "./extras-gate";

it("runs a ported plugin's hooks only while its switch is on, and passes everything else through", async () => {
  const hooks: ((...args: unknown[]) => Promise<unknown>)[] = [];
  const handled: string[] = [];
  const server = { addHook: (_name: string, handler: (...args: unknown[]) => Promise<unknown>) => (hooks.push(handler), () => {}), handle: (contract: { name: string }) => void handled.push(contract.name) } as unknown as PluginServerContext;
  let on = false;
  const gated = gatedServer(server, async () => on);
  gated.addHook("agent.turn.after", (async () => "ran") as never);
  gated.handle({ name: "x.y" } as never, (() => undefined) as never);
  expect(await hooks[0]!()).toBeUndefined();
  on = true;
  expect(await hooks[0]!()).toBe("ran");
  expect(handled).toEqual(["x.y"]);
});
