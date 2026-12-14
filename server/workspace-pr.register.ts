import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createWorkspacePrRecorder, type WorkspacePrPaseo } from "./workspace-pr";

/** Keeps each workspace's newest pull request on its metadata, for the sidebar row and status bar. */
export function registerWorkspacePr(server: PluginServerContext) {
  const recorder = createWorkspacePrRecorder();
  const connect = (paseo: unknown) => recorder.use(paseo as WorkspacePrPaseo);
  const stops = [
    server.addHook("agent.turn.after", async ({ agent, turnId }, { paseo }) => { void connect(paseo); await recorder.turnEnded(agent, turnId); }),
    server.addHook("agent.open.before", async (_request, { paseo }) => { void connect(paseo); return undefined; }),
    server.addHook("workspace.archive.after", async ({ workspace }) => { recorder.workspaceArchived(workspace.id); }),
  ];
  return () => { stops.forEach((stop) => stop()); recorder.stop(); };
}
