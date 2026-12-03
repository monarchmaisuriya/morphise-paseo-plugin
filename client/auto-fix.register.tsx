// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginButton, PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { createAutoFixSurfaces } from "./auto-fix/panel";
import { AutofixSettingsScreen } from "./auto-fix/settings";
import { createAutoFixState } from "./auto-fix/state";
import { AutofixEventCard } from "./auto-fix/timeline";
import { changesSubscription, checkNowRpc, disableRpc, enableRpc, listRpc } from "../shared/auto-fix/rpc";
import { TIMELINE_KIND, TIMELINE_VERSION, TimelineDataSchema } from "../shared/auto-fix/timeline";
import { PrUrlSchema } from "../shared/auto-fix/types";
import { visibleQuickChatAgent } from "../shared/quick-chat";
import { withSettingsDirectory } from "./settings-directory";
import { createValueStore } from "./profile-store";
import { statusHint } from "./auto-fix/format";
import { reduceWorkspaceInfo, type WorkspaceList } from "./workspaces";

export function autoFixGitWorkspace(workspace: { projectKind: string | null } | undefined): boolean {
  return workspace?.projectKind === "git";
}

export function registerAutoFixClient(client: PluginClientContext) {
  const store = createAutoFixState();
  const { Panel } = createAutoFixSurfaces(store);
  const lifetime = new AbortController();
  const removers: (() => void)[] = [];
  const agents = createValueStore<ReadonlyMap<string, { id: string; workspaceId: string; title?: string | null }>>(new Map());
  const headers = new Map<string, PluginButtonRegistration>();
  let workspaces: WorkspaceList = new Map();
  const syncHeaders = () => {
    const eligible = new Set([...agents.get().values()].filter((agent) => autoFixGitWorkspace(workspaces.get(agent.workspaceId))).map((agent) => agent.workspaceId));
    for (const [id, header] of headers) if (!eligible.has(id)) { header.remove(); headers.delete(id); }
    for (const workspaceId of eligible) {
      const button: PluginButton = { title: "Auto-fix: open chat controls", label: "Auto-fix", icon: "Wrench", behavior: { kind: "menu", items: [...agents.get().values()].filter((agent) => agent.workspaceId === workspaceId).map((agent) => {
        const state = store.get(agent.id);
        const title = agent.title || "Untitled chat";
        return { kind: "item", id: agent.id, title: `${title.length > 52 ? `${title.slice(0, 51)}…` : title} · ${statusHint(state)}`, icon: state?.enabled ? "CircleCheck" : "Wrench", behavior: { kind: "action", onPress: () => client.openPanel("auto-fix", { workspaceId, agentId: agent.id }) } };
      }) } };
      const existing = headers.get(workspaceId);
      if (existing) existing.update(button);
      else headers.set(workspaceId, client.addHeaderButton({ id: "auto-fix", workspaceId, button }));
    }
  };
  removers.push(store.subscribe(syncHeaders));
  let stopWorkspaces: (() => void) | undefined;
  void client.paseo.workspaces.list({ subscribe: {} }).then(({ subscription }) => {
    if (lifetime.signal.aborted) { void subscription.release(); return; }
    const stop = subscription.subscribe({
      snapshot: (snapshot) => { workspaces = reduceWorkspaceInfo(workspaces, { snapshot: snapshot.entries }); syncHeaders(); },
      update: (message) => { workspaces = reduceWorkspaceInfo(workspaces, { message }); syncHeaders(); },
    });
    stopWorkspaces = () => { stop(); void subscription.release().catch((error) => console.error("[morphise:auto-fix] workspace observation release failed", error)); };
  }).catch((error) => { if (!lifetime.signal.aborted) console.error("[morphise:auto-fix] Git workspace observation failed", error); });
  const removeAgent = (id: string) => { const next = new Map(agents.get()); next.delete(id); agents.set(next); syncHeaders(); };
  const upsertAgent = (agent: { id: string; title?: string | null; workspaceId?: string | null; archivedAt?: string | null; background?: boolean; internal?: boolean; metadata?: Record<string, unknown>; labels?: Record<string, unknown> }) => {
    if (lifetime.signal.aborted) return;
    if (!agent.workspaceId || agent.archivedAt || !visibleQuickChatAgent(agent)) return removeAgent(agent.id);
    agents.set(new Map(agents.get()).set(agent.id, { id: agent.id, workspaceId: agent.workspaceId, title: agent.title }));
    syncHeaders();
  };
  let stopAgents: (() => void) | undefined;
  let agentGeneration = 0;
  const changedAgents = new Set<string>();
  const loadOlderAgents = async (cursor: string | null | undefined, generation: number) => {
    const seen = new Set<string>();
    while (cursor && !lifetime.signal.aborted && generation === agentGeneration) {
      if (seen.has(cursor)) throw new Error("Auto-fix agent listing repeated its pagination cursor");
      seen.add(cursor);
      const page = await client.paseo.agents.list({ filter: { includeBackground: true }, page: { limit: 200, cursor }, signal: lifetime.signal });
      if (lifetime.signal.aborted || generation !== agentGeneration) return;
      for (const { agent } of page.entries) if (!changedAgents.has(agent.id)) upsertAgent(agent);
      cursor = page.pageInfo.nextCursor;
    }
  };
  void client.paseo.agents.list({ subscribe: {}, filter: { includeBackground: true }, page: { limit: 200 }, signal: lifetime.signal }).then(({ subscription }) => {
    if (lifetime.signal.aborted) { void subscription.release(); return; }
    const stop = subscription.subscribe({
      snapshot: ({ entries, pageInfo }) => { const generation = ++agentGeneration; changedAgents.clear(); agents.set(new Map()); for (const { agent } of entries) upsertAgent(agent); syncHeaders(); void loadOlderAgents(pageInfo?.nextCursor, generation).catch((error) => { if (!lifetime.signal.aborted) console.error("[morphise:auto-fix] agent pagination failed", error); }); },
      update: (message) => { if (message.type === "agent_update") { const update = message.payload; changedAgents.add(update.kind === "remove" ? update.agentId : update.agent.id); if (update.kind === "remove") removeAgent(update.agentId); else upsertAgent(update.agent); } },
    });
    stopAgents = () => { stop(); void subscription.release().catch((error) => console.error("[morphise:auto-fix] agent observation release failed", error)); };
  }).catch((error) => { if (!lifetime.signal.aborted) console.error("[morphise:auto-fix] agent observation failed", error); });
  let receivedChange = false;
  const changes = client.subscribe(changesSubscription, {}, (state) => { receivedChange = true; store.put(state); }, { signal: lifetime.signal, onClosed: ({ error }) => { if (error && !lifetime.signal.aborted) console.error("[morphise:auto-fix] state subscription closed", error); } });
  void changes.ready.catch((error) => { if (!lifetime.signal.aborted) console.error("[morphise:auto-fix] state subscription failed", error); });
  void client.rpc(listRpc, {}).then((states) => { if (!lifetime.signal.aborted && !receivedChange) store.replace(states); }).catch((error) => console.error("[morphise:auto-fix] state load failed", error));
  removers.push(client.addSlashCommand({
    name: "autofix", description: "Watch this agent's PR for CI, reviews and conflicts", argumentHint: "[off | now | GitHub PR URL]", context: "agent",
    async onSubmit({ args, agent, rpc }) {
      const arg = args.trim();
      if (arg === "off") { store.put(await rpc(disableRpc, { agentId: agent.id })); return; }
      if (arg === "now") { store.put(await rpc(checkNowRpc, { agentId: agent.id })); return; }
      if (arg && !PrUrlSchema.safeParse(arg).success) throw new Error("Usage: /autofix, /autofix off, /autofix now or /autofix https://github.com/owner/repo/pull/number");
      store.put(await rpc(enableRpc, { agentId: agent.id, ...(arg ? { prUrl: arg } : {}) }));
    },
  }));
  removers.push(client.addCommandCenterItem({ id: "toggle-auto-fix", title: "Toggle Auto-fix", icon: "Wrench", keywords: ["autofix", "pull request", "ci", "review"], context: "agent", async onSelect({ agent, rpc }) {
    if (store.get(agent.id)?.enabled) store.put(await rpc(disableRpc, { agentId: agent.id }));
    else store.put(await rpc(enableRpc, { agentId: agent.id }));
  } }));
  removers.push(client.addAgentPanel({ id: "auto-fix", title: "Auto-fix", icon: "Wrench", Component: Panel }));
  removers.push(client.addTimelineRenderer({ kind: TIMELINE_KIND, version: TIMELINE_VERSION, schema: TimelineDataSchema, Component: AutofixEventCard }));
  removers.push(client.addSettingsScreen({ id: "auto-fix", title: "Auto-fix", icon: "Wrench", Component: withSettingsDirectory(AutofixSettingsScreen, "auto-fix", (id) => client.openSettings(id)) }));
  return () => {
    lifetime.abort(); changes(); stopAgents?.(); stopWorkspaces?.(); removers.forEach((remove) => remove());
    headers.forEach((header) => header.remove()); headers.clear(); agents.set(new Map());
    store.clear();
  };
}
