import type { PluginServerContext } from "@getpaseo/plugin/server";
import { quickChatArchive, quickChatContinue, quickChatDelete, quickChatList, quickChatPrepare, quickChatRecover, quickChatSettings, quickChatStart, quickChatTargets } from "../../shared/quick-chat";
import { findCli, isExecutable, spawnCli } from "../agent-actions";
import { moveToTrash } from "../machine-cleaner/trash";
import { QuickChatService } from "./service";

const DELETE_MS = 20_000;
const withHome = (args: string[], home: string | undefined) => (home ? [...args, "--home", home] : args);

// `paseo agent delete <id>`: the agent's record and history, removed for good (the plugin SDK has archive but no delete).
async function deleteAgent(agentId: string) {
  const cli = findCli(process.env, isExecutable);
  if (!cli) return { ok: false as const, error: "the paseo command was not found on the daemon's machine" };
  const outcome = await spawnCli(cli, withHome(["agent", "delete", agentId, "--json"], process.env.PASEO_HOME || undefined), DELETE_MS);
  if (outcome.timedOut) return { ok: false as const, error: "paseo agent delete took too long" };
  return deleteOutcome(agentId, outcome);
}

// The CLI exits 0 even when the daemon refused one agent's delete (it only warns), so success is the agent's id in
// `agentIds`; anything else reports the CLI's own message.
export function deleteOutcome(agentId: string, outcome: { code: number | null; stdout: string; stderr: string }): { ok: true } | { ok: false; error: string } {
  let json: { agentIds?: unknown; error?: { message?: unknown } } = {};
  try { json = JSON.parse(outcome.stdout) as typeof json; } catch { /* reported below */ }
  if (outcome.code === 0 && Array.isArray(json.agentIds) && json.agentIds.includes(agentId)) return { ok: true };
  const message = typeof json.error?.message === "string" ? json.error.message : outcome.stderr.trim() || (outcome.code === 0 ? "Paseo deleted nothing" : outcome.stdout.trim()) || `paseo agent delete exited with code ${outcome.code}`;
  return { ok: false, error: message };
}

export function registerQuickChat(server: PluginServerContext) {
  const settings = server.registerSettings(quickChatSettings);
  const service = new QuickChatService(undefined, { deleteAgent, trash: async (path) => { const outcome = await moveToTrash(path); return { ok: outcome.ok, message: outcome.message }; } });
  const enabled = async () => {
    const state = await settings.read();
    return state.status === "ready" && state.values.enabled;
  };
  const requireEnabled = async () => { if (!(await enabled())) throw new Error("Enable Quick Chat in Morphise settings first."); };
  server.handle(quickChatList, async ({ includeArchived }, { paseo }) => ({ enabled: await enabled(), directory: service.root, archiveSupported: true, deleteSupported: true, chats: await service.list(paseo, includeArchived) }));
  server.handle(quickChatArchive, async ({ agentId, archived }, { paseo }) => { if (archived) await requireEnabled(); return service.setArchived(paseo, agentId, archived); });
  server.handle(quickChatDelete, async ({ agentId }, { paseo }) => service.remove(paseo, agentId));
  server.handle(quickChatStart, async ({ operationId, provider }, { paseo }) => { await requireEnabled(); return service.start(paseo, operationId, provider); });
  server.handle(quickChatTargets, async ({ agentId }, { paseo }) => { await requireEnabled(); return { targets: await service.targets(paseo), projects: await service.projects(paseo), ...(agentId ? { blockedReason: await service.readiness(paseo, agentId) } : {}) }; });
  server.handle(quickChatPrepare, async ({ agentId, workspaceId, newWorkspace }, { paseo }) => { await requireEnabled(); return service.prepare(paseo, agentId, workspaceId, newWorkspace); });
  server.handle(quickChatContinue, async ({ previewId, text }, { paseo }) => { await requireEnabled(); return service.continue(paseo, previewId, text); });
  server.handle(quickChatRecover, async ({ operationId }, { paseo }) => service.recover(paseo, operationId));
  return () => {};
}
