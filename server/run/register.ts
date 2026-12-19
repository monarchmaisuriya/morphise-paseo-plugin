// Ported from Shell Yeah (stevecastaneda/paseo-plugins, MIT, see NOTICE.md): shell-yeah/index.server.ts (the run handlers; the folder rule is Morphise's)
import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { RUN_KIND, RUN_VERSION, cardIdOf } from "../../shared/run/row";
import { fullOutput, input, send, start, stop, tail } from "../../shared/run/rpc";
import { errorMessage } from "../../shared/run/text";
import { createLogStore, defaultLogRoot } from "./logs";
import { createRunRegistry } from "./runs";
import { activeProfile } from "../../shared/document";
import { polishPrefs } from "../../shared/polish/prefs";
import type { ProfileReader } from "../polish/profile-reader";
import { agentOf, sendToAgent, sendVia } from "./send";

// A command as a warning names it: one line, at most 80 characters.
const shortCommand = (command: string) => {
  const line = command.trim().split("\n")[0] ?? "";
  return line.length > 80 ? `${line.slice(0, 79)}…` : line;
};
type WorkspaceLookup = { agents: { ref(agentId: string): { refresh(): Promise<{ agent: { workspaceId?: string | null } } | null> } } };
type AgentLookup = { agents: { ref(agentId: string): { refresh(): Promise<{ agent: { cwd: string | null } } | null> } } };

// The folder a run starts in is always the agent's own, read from the daemon here; the client
// never names it. An agent the daemon doesn't know, or one with no folder, runs nothing.
export async function agentFolder(paseo: AgentLookup, agentId: string): Promise<string> {
  const found = await paseo.agents
    .ref(agentId)
    .refresh()
    .catch((error: unknown) => {
      throw new Error(`Paseo doesn't know this chat, so nothing ran (${errorMessage(error)}).`);
    });
  if (!found) throw new Error("Paseo doesn't know this chat, so nothing ran.");
  if (!found.agent.cwd) throw new Error("This chat has no folder, so nothing ran.");
  return found.agent.cwd;
}

// Whether a run that just ended goes to its agent on its own (Settings, Chat, Commands). An unreadable
// profile counts as off, so nothing is sent that the user did not choose.
async function autoSendOn(profile: ProfileReader | undefined): Promise<boolean> {
  if (!profile) return false;
  try {
    const state = await profile.read();
    return state.status === "ready" && polishPrefs(activeProfile(state.values).chat).runAutoSend;
  } catch (error) {
    console.error("[morphise] Could not read the profile to decide whether to send a run's output", error);
    return false;
  }
}

// Commands run as the user from /run, the Run buttons and Rerun, each as a "run" row in
// the chat. Returns cleanup: running commands are marked interrupted and their processes ended.
export function registerRun(server: PluginServerContext, profile?: ProfileReader): () => Promise<void> {
  // `paseo` exists only inside handler and hook contexts; every one of them hands over the
  // same object, so the first call remembers it for the process events that fire later.
  let paseo: PluginHandlerContext["paseo"] | null = null;
  const bind = (context: PluginHandlerContext) => (paseo = context.paseo);

  const runs = createRunRegistry({
    publish: async (agentId, row) => {
      if (!paseo) throw new Error("Paseo isn't connected yet.");
      await paseo.agents.ref(agentId).timeline.append({ type: "plugin", id: cardIdOf(row), kind: RUN_KIND, version: RUN_VERSION, data: row });
    },
    now: Date.now,
    env: process.env,
    onEnded: (agentId, runId, phase) => void autoSend(agentId, runId, phase.kind),
  });
  const sendCounts = new Map<string, number>();
  const logs = createLogStore({ root: defaultLogRoot() });
  // A run that ended on its own goes to the agent as Send sends it: steered into a running turn, refused while a
  // permission waits (the card keeps its Send button), and never twice.
  const autoSend = async (agentId: string, runId: string, phase: string) => {
    if (!paseo || (phase !== "ok" && phase !== "failed")) return;
    if (runs.snapshot(runId, 0)?.sentAt != null || !(await autoSendOn(profile))) return;
    const connected = paseo;
    await sendToAgent({ runs, logs, agent: agentOf(connected), send: sendVia(connected), sendCounts }, { agentId, runId }).catch((error: unknown) =>
      console.error(`[morphise] Could not send the output of run ${runId} to its agent: ${errorMessage(error)}`),
    );
  };
  void logs.prune().catch(() => undefined);

  server.handle(start, async ({ agentId, command, shell, rerunOf }, context) => {
    bind(context);
    const cwd = await agentFolder(context.paseo, agentId);
    return runs.start({ agentId, cwd, command, shell, rerunOf });
  });
  server.handle(stop, ({ runId, force }, context) => (bind(context), runs.stop(runId, force), { ok: true as const }));
  server.handle(input, ({ runId, keys }) => (runs.input(runId, keys), { ok: true as const }));
  server.handle(tail, ({ runId, lines, since, waitMs }, context) => (bind(context), runs.tail(runId, lines, since, waitMs)));
  server.handle(fullOutput, ({ runId }) => runs.fullText(runId));
  server.handle(send, (params, context) =>
    (bind(context), sendToAgent({ runs, logs, agent: agentOf(context.paseo), send: sendVia(context.paseo), sendCounts }, params)),
  );
  // An archived chat is done with: its running commands stop and its saved logs go with it (its folder
  // may be a worktree that archiving deletes). Archiving a workspace archives its chats.
  const stopArchive = server.addHook("agent.archive.after", async ({ agent }) => {
    runs.stopAgent(agent.id);
    await logs.forget(agent.id);
  });
  // Before Paseo archives a workspace, each command still running in one of its chats is named: archiving stops it.
  const stopArchiveCheck = server.addHook("workspace.archive.before", async ({ workspace }, context) => {
    const running = runs.running();
    if (running.length === 0) return undefined;
    const lookup = context.paseo as unknown as WorkspaceLookup;
    const warnings = [];
    for (const run of running) {
      const found = await lookup.agents.ref(run.agentId).refresh().catch(() => null);
      if (found?.agent.workspaceId !== workspace.id) continue;
      warnings.push({ code: "morphise.run.running", message: `The command \`${shortCommand(run.command)}\` is still running in a chat here and will be stopped.` });
    }
    return warnings.length ? { warnings } : undefined;
  });

  return async () => {
    stopArchive();
    stopArchiveCheck();
    await runs.shutdown();
  };
}
