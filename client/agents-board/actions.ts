import type { PluginClientContext } from "@getpaseo/plugin/client";

/** Reload is the public host operation that restores an archived agent's durable session. */
export async function restoreBoardAgent(client: PluginClientContext, agentId: string): Promise<void> {
  const handle = client.paseo.agents.ref(agentId);
  const before = await handle.refresh();
  if (!before) throw new Error("The archived agent is no longer available");
  if (!before.agent.archivedAt) return;
  await handle.reload();
  const after = await handle.refresh();
  if (!after || after.agent.archivedAt) throw new Error("The host did not confirm this agent was restored; refresh before trying again");
}

export function descendantStopTargets(parentId: string, agents: readonly { id: string; parentId: string | null; archivedAt: string | null }[]): string[] {
  const found = new Set([parentId]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const agent of agents) if (!agent.archivedAt && agent.parentId && found.has(agent.parentId)) found.add(agent.id);
  }
  return [...found];
}

export function boardDetailsWidth(requested: number, viewport: number): number {
  return Math.max(0, Math.min(requested, viewport - 320));
}

/**
 * What pressing a sub-agent row does: a child in another workspace opens in Paseo, whose own sub-agent view shows its pull request,
 * checks and changes; a child in the same workspace (or with no way to open chats) is shown here.
 */
export function subAgentPress(parentWorkspaceId: string | null, child: { workspaceId: string | null }, canOpen: boolean): "open" | "show" {
  return canOpen && child.workspaceId !== null && child.workspaceId !== parentWorkspaceId ? "open" : "show";
}
