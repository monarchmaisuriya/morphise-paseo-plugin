import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { calendarRead } from "../shared/work-calendar";
import { WorkStore } from "./work-store";

export function registerWork(server: PluginServerContext) {
  const store = new WorkStore(join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "work", "records.json"));
  server.handle(calendarRead, ({ from, to }) => store.calendar(from, to));
  const visible = (agent: { metadata: Record<string, unknown>; background?: boolean }) => !agent.background && !agent.metadata["morphise.titleHelper"];
  const stops = [
    server.addHook("agent.turn.before", async ({ agent, turnId }) => { if (visible(agent)) await store.start(agent, turnId); }),
    server.addHook("agent.turn.after", async ({ agent, turnId, outcome }) => { if (visible(agent)) await store.end(agent.id, turnId, outcome.kind, agent.title); }),
    server.addHook("agent.close.after", async ({ agent }) => { await store.close(agent.id); }),
    server.addHook("agent.archive.after", async ({ agent }) => { await store.close(agent.id); }),
  ];
  return () => stops.forEach((stop) => stop());
}
