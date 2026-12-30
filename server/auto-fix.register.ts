// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { CONSENT_METADATA_KEY } from "../shared/auto-fix/types";
import { changesSubscription, checkNowRpc, disableRpc, enableRpc, findPrRpc, listRpc, statusRpc } from "../shared/auto-fix/rpc";
import { createAgentTools } from "./auto-fix/tools";
import { createWatcher } from "./auto-fix/watcher";
import { deliverableTools } from "./open-capabilities";

export function registerAutoFixServer(server: PluginServerContext) {
  const watcher = createWatcher(server);
  const tools = createAgentTools(watcher);
  let stopped = false;
  const closeStreams = new Set<() => void>();
  // The watcher keeps its API for polling, so calls give it the plugin's own: theirs stops working when they return.
  server.handle(statusRpc, async ({ agentId }) => { await watcher.use(server.paseo); return watcher.status(agentId); });
  server.handle(findPrRpc, async ({ agentId }) => { await watcher.use(server.paseo); return watcher.findPr(agentId); });
  server.handle(enableRpc, async ({ agentId, prUrl }) => { await watcher.use(server.paseo); return watcher.enable(agentId, prUrl); });
  server.handle(disableRpc, async ({ agentId }) => { await watcher.use(server.paseo, { restore: false }); return watcher.disable(agentId); });
  server.handle(checkNowRpc, async ({ agentId }) => { await watcher.use(server.paseo); return watcher.checkNow(agentId); });
  server.handle(listRpc, async (_input) => { await watcher.use(server.paseo); return watcher.list(); });
  // A settled promise closes a host subscription. Keep it pending until abort; reject initialization errors.
  server.handle(changesSubscription, async ({ agentId }, { push, signal }) => {
    await watcher.use(server.paseo);
    if (signal.aborted || stopped) return;
    await new Promise<void>((resolve, reject) => {
      const finish = () => { stop(); closeStreams.delete(finish); signal.removeEventListener("abort", finish); resolve(); };
      const fail = (error: unknown) => { stop(); closeStreams.delete(finish); signal.removeEventListener("abort", finish); reject(error); };
      const stop = watcher.onChange((state) => { void push(state).catch(fail); }, agentId);
      closeStreams.add(finish);
      signal.addEventListener("abort", finish, { once: true });
      void (async () => {
        const current = agentId ? [await watcher.status(agentId)] : await watcher.list();
        for (const state of current) if (state && !signal.aborted) await push(state);
      })().catch(fail);
    });
  });
  const stopOpen = server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    if (("background" in request && request.background) || stopped) return;
    // Never await restoration here: it may persist metadata on this same opening agent.
    void watcher.use(paseo).catch((error) => console.error("[morphise:auto-fix] restore failed", error));
    if (request.metadata[CONSENT_METADATA_KEY] !== true) return;
    const added = deliverableTools(request.capabilities, tools);
    return added.length ? { ...request, tools: [...request.tools, ...added] } : undefined;
  });
  return async () => { stopped = true; stopOpen(); for (const close of closeStreams) close(); await watcher.dispose(); };
}
