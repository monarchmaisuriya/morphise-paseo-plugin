// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { checkSummary, statusHint } from "./auto-fix/format";
import { createAutoFixSurfaces } from "./auto-fix/panel";
import { AutofixSettingsScreen } from "./auto-fix/settings";
import { createAutoFixState } from "./auto-fix/state";
import { AutofixEventCard } from "./auto-fix/timeline";
import { changesSubscription, checkNowRpc, disableRpc, enableRpc, listRpc } from "../shared/auto-fix/rpc";
import { TIMELINE_KIND, TIMELINE_VERSION, TimelineDataSchema } from "../shared/auto-fix/timeline";
import { PrUrlSchema } from "../shared/auto-fix/types";
import { withSettingsDirectory } from "./settings-directory";

export function registerAutoFixClient(client: PluginClientContext) {
  const store = createAutoFixState();
  const { Panel, PillIcon } = createAutoFixSurfaces(store);
  const lifetime = new AbortController();
  const removers: (() => void)[] = [];
  const pills = new Map<string, { workspaceId: string; pill: PluginButtonRegistration }>();
  const title = (id: string) => { const state = store.get(id); return `Auto-fix: ${statusHint(state)}${state?.pr ? `, PR #${state.pr.number}` : ""}, checks: ${checkSummary(state?.lastSnapshot ?? null)}`; };
  const removePill = (id: string) => { pills.get(id)?.pill.remove(); pills.delete(id); };
  const addPill = (agent: { id: string; workspaceId?: string | null; archivedAt?: string | null; background?: boolean }) => {
    if (lifetime.signal.aborted) return;
    if (!agent.workspaceId || agent.archivedAt || agent.background) return removePill(agent.id);
    if (pills.get(agent.id)?.workspaceId === agent.workspaceId) return;
    removePill(agent.id);
    const target = { workspaceId: agent.workspaceId, agentId: agent.id };
    const pill = client.addComposerPill({ id: "auto-fix", ...target, button: { title: title(agent.id), icon: PillIcon, label: "Auto-fix", behavior: { kind: "action", onPress: () => client.openPanel("auto-fix", target) } } });
    pills.set(agent.id, { workspaceId: agent.workspaceId, pill });
  };
  removers.push(store.subscribe(() => { for (const [id, { pill }] of pills) pill.update({ title: title(id) }); }));
  let stopAgents: (() => void) | undefined;
  void client.paseo.agents.list({ subscribe: {}, signal: lifetime.signal }).then(({ subscription }) => {
    if (lifetime.signal.aborted) { void subscription.release(); return; }
    const stop = subscription.subscribe({
      snapshot: ({ entries }) => { for (const id of pills.keys()) removePill(id); for (const { agent } of entries) addPill(agent); },
      update: (message) => { if (message.type === "agent_update") { const update = message.payload; if (update.kind === "remove") removePill(update.agentId); else addPill(update.agent); } },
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
    lifetime.abort(); changes(); stopAgents?.(); removers.forEach((remove) => remove());
    for (const id of pills.keys()) removePill(id);
    store.clear();
  };
}
