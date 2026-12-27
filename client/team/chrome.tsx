import { registerTeamParts } from "../../shared/team/register";
import { useEffect, useState } from "react";
import { type PluginText, settingsRpc } from "@getpaseo/plugin";
import type {
  PluginButton,
  PluginButtonMenuEntry,
  PluginButtonRegistration,
  PluginClientContext,
  PluginPanelLocation,
  PluginWorkspaceRowBadgeItemProps,
} from "@getpaseo/plugin/client";
import { WorkspaceRowBadge, type WorkspaceRowBadgeTone } from "@getpaseo/plugin/client/ui";
import { messages, useI18n } from "./i18n";
import {
  swarmStatusBatchRpc,
  type SwarmSnapshot,
  type SwarmStatusSummary,
} from "../../shared/team/contracts";
import {
  DEFAULT_SWARM_SETTINGS,
  SWARM_SETTINGS,
  SWARM_SETTINGS_SCHEMA,
  type SwarmSettings,
} from "../../shared/team/settings";

export const SWARM_PANEL_ID = "swarm-board";
export type SwarmTabKey = "overview" | "board" | "members" | "graph" | "raw";

const STATUS_POLL_INTERVAL_MS = 4000;

// ---------------------------------------------------------------------------
// Cached plugin settings (keeps chrome, settings screen, and panels in sync)
// ---------------------------------------------------------------------------

type SettingsListener = (settings: SwarmSettings) => void;

let cachedSettings: SwarmSettings = { ...DEFAULT_SWARM_SETTINGS };
const settingsListeners = new Set<SettingsListener>();

export function getCachedSwarmSettings(): SwarmSettings {
  return cachedSettings;
}

export function updateCachedSwarmSettings(patch: Partial<SwarmSettings>): void {
  const next: SwarmSettings = { ...cachedSettings, ...patch };
  const keys = Object.keys(next) as (keyof SwarmSettings)[];
  if (keys.every((key) => next[key] === cachedSettings[key])) return;
  cachedSettings = next;
  for (const listener of settingsListeners) {
    listener(cachedSettings);
  }
}

export function subscribeSwarmSettings(listener: SettingsListener): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export function loadSwarmSettingsAtStartup(client: PluginClientContext): () => void {
  let cancelled = false;
  const rpc = settingsRpc(SWARM_SETTINGS.id);
  void client
    .rpc(rpc.read, {})
    .then((result) => {
      if (cancelled || result.status !== "ready") return;
      const parsed = SWARM_SETTINGS_SCHEMA.safeParse(result.values);
      if (parsed.success) {
        updateCachedSwarmSettings(parsed.data);
      }
    })
    .catch(() => {
      // Defaults apply until SettingsScreen mounts or host responds.
    });

  return () => {
    cancelled = true;
  };
}

// ---------------------------------------------------------------------------
// One-shot tab hint
// ---------------------------------------------------------------------------

const pendingTabByAgent = new Map<string, SwarmTabKey>();
const pendingTabListeners = new Set<(agentId: string, tab: SwarmTabKey) => void>();

export function setPendingSwarmTab(agentId: string, tab: SwarmTabKey): void {
  pendingTabByAgent.set(agentId, tab);
  for (const listener of pendingTabListeners) {
    listener(agentId, tab);
  }
}

export function consumePendingSwarmTab(agentId: string): SwarmTabKey | null {
  const tab = pendingTabByAgent.get(agentId) ?? null;
  if (tab !== null) {
    pendingTabByAgent.delete(agentId);
  }
  return tab;
}

export function subscribePendingSwarmTab(
  listener: (agentId: string, tab: SwarmTabKey) => void,
): () => void {
  pendingTabListeners.add(listener);
  return () => {
    pendingTabListeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Shared Swarm status store + Chrome Controller
// ---------------------------------------------------------------------------

interface TrackedAgent {
  id: string;
  workspaceId: string;
  provider: string;
  title: string | null;
}

export interface WorkspaceSwarmAggregate {
  workspaceId: string;
  swarmCount: number;
  activeCount: number;
  waitingCount: number;
  killedCount: number;
  attentionCount: number;
  primaryAgentId: string;
  primaryTitle: string;
  agents: Array<{
    agentId: string;
    agentTitle: string | null;
    summary: SwarmStatusSummary;
  }>;
}

type StatusListener = () => void;

const trackedAgents = new Map<string, TrackedAgent>();
const statusByAgentId = new Map<string, SwarmStatusSummary>();
const statusListeners = new Set<StatusListener>();
let activeReconcileHook: (() => void) | null = null;

function notifyStatusListeners(): void {
  for (const listener of statusListeners) {
    listener();
  }
}

export function subscribeSwarmStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function getAgentSwarmStatus(agentId: string): SwarmStatusSummary | null {
  return statusByAgentId.get(agentId) ?? null;
}

export function getWorkspaceSwarmAggregate(workspaceId: string): WorkspaceSwarmAggregate | null {
  // Every member of a Paseo swarm is a session here. One entry per swarm: its coordinator, if present.
  const bySwarm = new Map<string, WorkspaceSwarmAggregate["agents"][number]>();
  for (const agent of trackedAgents.values()) {
    if (agent.workspaceId !== workspaceId) continue;
    const summary = statusByAgentId.get(agent.id);
    if (!summary?.hasSwarm || summary.state === "stopped") continue;
    const key = summary.swarmId ?? agent.id;
    if (bySwarm.has(key) && summary.member !== "coordinator") continue;
    bySwarm.set(key, {
      agentId: agent.id,
      agentTitle: agent.title,
      summary,
    });
  }
  const agents = [...bySwarm.values()];
  if (agents.length === 0) return null;

  agents.sort((a, b) => {
    if (b.summary.attentionCount !== a.summary.attentionCount) {
      return b.summary.attentionCount - a.summary.attentionCount;
    }
    if (b.summary.activeCount !== a.summary.activeCount) {
      return b.summary.activeCount - a.summary.activeCount;
    }
    return b.summary.head - a.summary.head;
  });

  const primary = agents[0];
  let activeCount = 0;
  let waitingCount = 0;
  let killedCount = 0;
  let attentionCount = 0;
  for (const item of agents) {
    activeCount += item.summary.activeCount;
    waitingCount += item.summary.waitingCount;
    killedCount += item.summary.killedCount;
    attentionCount += item.summary.attentionCount;
  }

  return {
    workspaceId,
    swarmCount: agents.length,
    activeCount,
    waitingCount,
    killedCount,
    attentionCount,
    primaryAgentId: primary.agentId,
    primaryTitle: primary.summary.title,
    agents,
  };
}

function summaryEquals(a: SwarmStatusSummary | undefined, b: SwarmStatusSummary): boolean {
  if (!a) return false;
  return (
    a.hasSwarm === b.hasSwarm &&
    a.swarmId === b.swarmId &&
    a.state === b.state &&
    a.title === b.title &&
    a.activeCount === b.activeCount &&
    a.waitingCount === b.waitingCount &&
    a.killedCount === b.killedCount &&
    a.attentionCount === b.attentionCount &&
    a.head === b.head &&
    a.member === b.member && a.backend === b.backend && a.outcome === b.outcome && a.acceptedTasks === b.acceptedTasks && a.totalTasks === b.totalTasks && a.nextAction === b.nextAction && a.error === b.error
  );
}

function extractViewAttentionCount(snapshot: SwarmSnapshot): number {
  const raw = snapshot.view?.json?.attention;
  return Array.isArray(raw) ? raw.length : 0;
}

export function updateAgentSwarmStatusFromSnapshot(
  agentId: string,
  workspaceId: string,
  snapshot: SwarmSnapshot,
): void {
  if (!trackedAgents.has(agentId)) {
    if (!snapshot.hasSwarm || !workspaceId || !activeReconcileHook) {
      return;
    }
    trackedAgents.set(agentId, {
      id: agentId,
      workspaceId,
      provider: "",
      title: snapshot.title || null,
    });
  }
  const next: SwarmStatusSummary = {
    hasSwarm: snapshot.hasSwarm,
    swarmId: snapshot.swarmId,
    state: snapshot.state,
    title: snapshot.title,
    activeCount: snapshot.activeCount,
    waitingCount: snapshot.waitingCount,
    killedCount: snapshot.killedCount,
    attentionCount: snapshot.systemAttention.length + extractViewAttentionCount(snapshot),
    head: snapshot.head,
    member: snapshot.member,
  };
  if (summaryEquals(statusByAgentId.get(agentId), next)) {
    return;
  }
  statusByAgentId.set(agentId, next);
  activeReconcileHook?.();
  notifyStatusListeners();
}

export function openSwarmPanel(
  client: PluginClientContext,
  options: {
    workspaceId: string;
    agentId: string;
    location?: PluginPanelLocation;
  },
): void {
  const location = options.location ?? getCachedSwarmSettings().defaultPanelLocation;
  try {
    client.openPanel(SWARM_PANEL_ID, {
      workspaceId: options.workspaceId,
      agentId: options.agentId,
      location,
    });
  } catch {
    // Host may have closed the workspace concurrently.
  }
}

function formatSwarmRatio(activeCount: number, waitingCount: number): string {
  const liveTotal = activeCount + waitingCount;
  if (liveTotal <= 0) return "";
  return `${activeCount}/${liveTotal}`;
}

function goalDetail(summary: SwarmStatusSummary): string {
  if (summary.error || summary.outcome === "unknown") return "Status unknown";
  const labels = { accepted: "Complete", blocked: "Blocked", paused: "Paused", stopped: "Stopped", working: "Working" };
  return `${labels[summary.outcome ?? "working"]} · ${summary.acceptedTasks}/${summary.totalTasks} accepted`;
}

function swarmButtonText(detail: string, title: string): { label: PluginText; title: PluginText } {
  return {
    label: detail ? messages.message("chrome.label", { detail }) : messages.message("swarm"),
    title: title ? messages.message("chrome.title", { title }) : messages.message("openBoard"),
  };
}

function buildHeaderButtonSpec(
  client: PluginClientContext,
  aggregate: WorkspaceSwarmAggregate,
): { signature: string; button: PluginButton<PluginText> } {
  const ratio = formatSwarmRatio(aggregate.activeCount, aggregate.waitingCount);
  const goal = aggregate.agents.length === 1 && aggregate.agents[0].summary.backend === "goal" ? aggregate.agents[0].summary : null;
  const hasAttention = aggregate.attentionCount > 0;
  const icon = hasAttention ? "AlertTriangle" : "Network";
  const detail = goal ? goalDetail(goal) : [ratio, hasAttention ? `${aggregate.attentionCount}!` : ""].filter(Boolean).join(" · ");

  const { label, title } = swarmButtonText(detail, aggregate.primaryTitle);

  if (aggregate.agents.length <= 1) {
    const agentId = aggregate.primaryAgentId;
    const workspaceId = aggregate.workspaceId;
    const signature = `action|${icon}|${detail}|${aggregate.primaryTitle}|${agentId}`;
    return {
      signature,
      button: {
        title,
        label,
        icon,
        behavior: {
          kind: "action",
          onPress: () => {
            openSwarmPanel(client, { workspaceId, agentId });
          },
        },
      },
    };
  }

  const items: PluginButtonMenuEntry<PluginText>[] = aggregate.agents.map((item) => {
    const itemRatio = formatSwarmRatio(item.summary.activeCount, item.summary.waitingCount);
    const name = item.summary.title || item.agentTitle || item.agentId.slice(0, 8);
    const { attentionCount, head } = item.summary;
    let title: PluginText = item.summary.backend === "goal" ? `${name}: ${goalDetail(item.summary)}` : `${name} (${itemRatio})`;
    if (attentionCount > 0 && item.summary.backend !== "goal") {
      const prefix = itemRatio ? `${itemRatio} · ` : "";
      title = messages.message("chrome.menuAlerts", { name, prefix, count: attentionCount });
    } else if (!itemRatio && item.summary.backend !== "goal") {
      title = messages.message("chrome.menuPosts", { name, count: head });
    }
    return {
      kind: "item",
      id: `swarm-agent-${item.agentId}`,
      title,
      icon: item.summary.attentionCount > 0 ? "AlertTriangle" : "Network",
      behavior: {
        kind: "action",
        onPress: () => {
          openSwarmPanel(client, {
            workspaceId: aggregate.workspaceId,
            agentId: item.agentId,
          });
        },
      },
    };
  });

  const itemSig = aggregate.agents
    .map(
      (i) =>
        `${i.agentId}:${i.summary.title}:${i.summary.activeCount}/${i.summary.waitingCount}:${i.summary.attentionCount}:${i.summary.head}:${i.summary.backend}:${i.summary.outcome}:${i.summary.acceptedTasks}/${i.summary.totalTasks}`,
    )
    .join(",");
  const signature = `menu|${icon}|${detail}|${aggregate.primaryTitle}|${itemSig}`;
  return {
    signature,
    button: {
      title,
      label,
      icon,
      behavior: {
        kind: "menu",
        items,
      },
    },
  };
}

function buildComposerPillSpec(
  client: PluginClientContext,
  agent: TrackedAgent,
  summary: SwarmStatusSummary,
): { signature: string; button: PluginButton<PluginText> } {
  const ratio =
    summary.state === "stopped" ? "" : formatSwarmRatio(summary.activeCount, summary.waitingCount);
  const hasAttention = summary.attentionCount > 0;
  const icon = hasAttention ? "AlertTriangle" : "Network";
  const detail = summary.backend === "goal" ? goalDetail(summary) : [ratio, hasAttention ? `${summary.attentionCount}!` : ""].filter(Boolean).join(" · ");
  const { label, title } = swarmButtonText(detail, summary.title);
  const signature = `pill|${icon}|${detail}|${summary.title}|${agent.workspaceId}|${agent.id}`;
  return {
    signature,
    button: {
      title,
      label,
      icon,
      behavior: {
        kind: "action",
        onPress: () => {
          openSwarmPanel(client, {
            workspaceId: agent.workspaceId,
            agentId: agent.id,
          });
        },
      },
    },
  };
}

interface ManagedButton {
  registration: PluginButtonRegistration<PluginText>;
  signature: string;
}

export function startSwarmChromeController(client: PluginClientContext): () => void {
  let disposed = false;
  const lifetime = new AbortController();
  const headerButtons = new Map<string, ManagedButton>();
  const composerPills = new Map<string, ManagedButton>();

  let releaseAgentSub: (() => void) | null = null;
  let agentSubEstablished = false;
  let agentSubConnecting = false;
  let pollInFlight = false;
  let pollQueued = false;

  const reconcileChrome = () => {
    if (disposed) return;
    const settings = getCachedSwarmSettings();

    // 1. Reconcile workspace header buttons
    const desiredWorkspaces = new Map<string, WorkspaceSwarmAggregate>();
    if (settings.showHeaderButton) {
      const workspaceIds = new Set<string>();
      for (const agent of trackedAgents.values()) {
        workspaceIds.add(agent.workspaceId);
      }
      for (const workspaceId of workspaceIds) {
        const agg = getWorkspaceSwarmAggregate(workspaceId);
        if (agg) {
          desiredWorkspaces.set(workspaceId, agg);
        }
      }
    }

    for (const [workspaceId, managed] of headerButtons.entries()) {
      if (!desiredWorkspaces.has(workspaceId)) {
        managed.registration.remove();
        headerButtons.delete(workspaceId);
      }
    }

    for (const [workspaceId, aggregate] of desiredWorkspaces.entries()) {
      const spec = buildHeaderButtonSpec(client, aggregate);
      const existing = headerButtons.get(workspaceId);
      if (!existing) {
        try {
          const registration = client.addHeaderButton({
            id: `swarm-header-${workspaceId}`,
            workspaceId,
            button: spec.button,
          });
          headerButtons.set(workspaceId, { registration, signature: spec.signature });
        } catch {
          // Ignore if workspace disappeared mid-reconcile.
        }
      } else if (existing.signature !== spec.signature) {
        existing.registration.update(spec.button);
        existing.signature = spec.signature;
      }
    }

    // 2. Reconcile agent composer pills
    const desiredPills = new Map<string, { agent: TrackedAgent; summary: SwarmStatusSummary }>();
    if (settings.showComposerPill) {
      for (const agent of trackedAgents.values()) {
        const summary = statusByAgentId.get(agent.id);
        if (summary?.hasSwarm) {
          desiredPills.set(agent.id, { agent, summary });
        }
      }
    }

    for (const [agentId, managed] of composerPills.entries()) {
      if (!desiredPills.has(agentId)) {
        managed.registration.remove();
        composerPills.delete(agentId);
      }
    }

    for (const [agentId, { agent, summary }] of desiredPills.entries()) {
      const spec = buildComposerPillSpec(client, agent, summary);
      const existing = composerPills.get(agentId);
      if (!existing) {
        try {
          const registration = client.addComposerPill({
            id: `swarm-pill-${agentId}`,
            workspaceId: agent.workspaceId,
            agentId,
            button: spec.button,
          });
          composerPills.set(agentId, { registration, signature: spec.signature });
        } catch {
          // Ignore if agent disappeared mid-reconcile.
        }
      } else if (existing.signature !== spec.signature) {
        existing.registration.update(spec.button);
        existing.signature = spec.signature;
      }
    }
  };


  const pollStatuses = async () => {
    if (disposed) return;
    if (pollInFlight) {
      pollQueued = true;
      return;
    }

    const agentIds = Array.from(trackedAgents.keys());
    if (agentIds.length === 0) {
      if (statusByAgentId.size > 0) {
        statusByAgentId.clear();
        reconcileChrome();
        notifyStatusListeners();
      }
      return;
    }

    pollInFlight = true;
    try {
      const response = await client.rpc(swarmStatusBatchRpc, { agentIds });
      if (disposed) return;

      let changed = false;
      const activeSet = new Set(trackedAgents.keys());
      for (const existingId of Array.from(statusByAgentId.keys())) {
        if (!activeSet.has(existingId)) {
          statusByAgentId.delete(existingId);
          changed = true;
        }
      }

      for (const agentId of agentIds) {
        if (!trackedAgents.has(agentId)) continue;
        const summary = response.byAgentId[agentId];
        if (!summary) {
          if (statusByAgentId.has(agentId)) {
            statusByAgentId.delete(agentId);
            changed = true;
          }
          continue;
        }
        if (!summaryEquals(statusByAgentId.get(agentId), summary)) {
          statusByAgentId.set(agentId, summary);
          changed = true;
        }
      }

      if (changed) {
        reconcileChrome();
        notifyStatusListeners();
      }
    } catch (error) {
      if (disposed) return;
      for (const agentId of agentIds) {
        const previous = statusByAgentId.get(agentId);
        if (previous?.hasSwarm) statusByAgentId.set(agentId, { ...previous, outcome: "unknown", attentionCount: Math.max(1, previous.attentionCount), acceptedTasks: undefined, totalTasks: undefined, error: error instanceof Error ? error.message : String(error) });
      }
      reconcileChrome();
      notifyStatusListeners();
    } finally {
      pollInFlight = false;
      if (pollQueued && !disposed) {
        pollQueued = false;
        void pollStatuses();
      }
    }
  };

  const upsertAgent = (agent: {
    id: string;
    workspaceId?: string;
    provider: string;
    status: string;
    title: string | null;
    archivedAt?: string | null;
    background?: boolean;
  }): boolean => {
    const eligible =
      !agent.archivedAt &&
      !agent.background &&
      agent.status !== "closed" &&
      Boolean(agent.workspaceId);

    if (!eligible || !agent.workspaceId) {
      const removedAgent = trackedAgents.delete(agent.id);
      const removedStatus = statusByAgentId.delete(agent.id);
      return removedAgent || removedStatus;
    }

    const prev = trackedAgents.get(agent.id);
    const changed =
      !prev ||
      prev.workspaceId !== agent.workspaceId ||
      prev.provider !== agent.provider ||
      prev.title !== agent.title;
    trackedAgents.set(agent.id, {
      id: agent.id,
      workspaceId: agent.workspaceId,
      provider: agent.provider,
      title: agent.title,
    });
    return changed;
  };

  const replaceAgents = (
    entries: ReadonlyArray<{
      agent: {
        id: string;
        workspaceId?: string;
        provider: string;
        status: string;
        title: string | null;
        archivedAt?: string | null;
        background?: boolean;
      };
    }>,
  ) => {
    const nextIds = new Set<string>();
    for (const entry of entries) {
      const a = entry.agent;
      if (
        !a.archivedAt &&
        !a.background &&
        a.status !== "closed" &&
        a.workspaceId
      ) {
        nextIds.add(a.id);
        trackedAgents.set(a.id, {
          id: a.id,
          workspaceId: a.workspaceId,
          provider: a.provider,
          title: a.title,
        });
      }
    }
    for (const id of Array.from(trackedAgents.keys())) {
      if (!nextIds.has(id)) {
        trackedAgents.delete(id);
        statusByAgentId.delete(id);
      }
    }
    reconcileChrome();
    notifyStatusListeners();
    void pollStatuses();
  };

  const ensureAgentSubscription = () => {
    if (disposed || agentSubEstablished || agentSubConnecting) return;
    agentSubConnecting = true;
    void client.paseo.agents
      .list({ subscribe: {}, signal: lifetime.signal })
      .then(({ entries, subscription }) => {
        agentSubConnecting = false;
        if (disposed || lifetime.signal.aborted) {
          void subscription.release();
          return;
        }
        agentSubEstablished = true;
        replaceAgents(entries);
        let unsubscribeObserver: (() => void) | null = null;
        unsubscribeObserver = subscription.subscribe({
          snapshot: ({ entries: snapshotEntries }) => {
            if (disposed) return;
            replaceAgents(snapshotEntries);
          },
          update: (message) => {
            if (disposed || message.type !== "agent_update") return;
            const payload = message.payload;
            if (payload.kind === "remove") {
              const hadAgent = trackedAgents.delete(payload.agentId);
              const hadStatus = statusByAgentId.delete(payload.agentId);
              if (hadAgent || hadStatus) {
                reconcileChrome();
                notifyStatusListeners();
              }
            } else if (payload.kind === "upsert") {
              const changed = upsertAgent(payload.agent);
              if (changed) {
                reconcileChrome();
                notifyStatusListeners();
                void pollStatuses();
              }
            }
          },
          error: () => {
            if (disposed) return;
            unsubscribeObserver?.();
            unsubscribeObserver = null;
            void subscription.release().catch(() => {});
            agentSubEstablished = false;
            releaseAgentSub = null;
          },
        });
        releaseAgentSub = () => {
          unsubscribeObserver?.();
          unsubscribeObserver = null;
          void subscription.release().catch(() => {});
        };
      })
      .catch(() => {
        agentSubConnecting = false;
        // Host may still be connecting; the poll timer will retry cleanly.
      });
  };

  return registerTeamParts((track) => {
    track(() => {
      disposed = true;
      if (activeReconcileHook === reconcileChrome) {
        activeReconcileHook = null;
      }
      lifetime.abort();
      releaseAgentSub?.();
      releaseAgentSub = null;
      for (const managed of headerButtons.values()) {
        managed.registration.remove();
      }
      headerButtons.clear();
      for (const managed of composerPills.values()) {
        managed.registration.remove();
      }
      composerPills.clear();
      trackedAgents.clear();
      statusByAgentId.clear();
      notifyStatusListeners();
    });
    activeReconcileHook = reconcileChrome;
    ensureAgentSubscription();
    track(subscribeSwarmSettings(() => {
      reconcileChrome();
      notifyStatusListeners();
    }));
    const pollTimer = setInterval(() => {
      if (!agentSubEstablished) ensureAgentSubscription();
      void pollStatuses();
    }, STATUS_POLL_INTERVAL_MS);
    track(() => clearInterval(pollTimer));
  });
}

// ---------------------------------------------------------------------------
// Sidebar Workspace Row Badge
// ---------------------------------------------------------------------------

export function SwarmWorkspaceRowBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const { t } = useI18n();
  const [showBadge, setShowBadge] = useState(
    () => getCachedSwarmSettings().showWorkspaceBadge,
  );
  const [aggregate, setAggregate] = useState<WorkspaceSwarmAggregate | null>(() =>
    getWorkspaceSwarmAggregate(workspaceId),
  );

  useEffect(() => {
    setAggregate(getWorkspaceSwarmAggregate(workspaceId));
    const unsubStatus = subscribeSwarmStatus(() => {
      setAggregate(getWorkspaceSwarmAggregate(workspaceId));
    });
    const unsubSettings = subscribeSwarmSettings((next) => {
      setShowBadge(next.showWorkspaceBadge);
    });
    return () => {
      unsubStatus();
      unsubSettings();
    };
  }, [workspaceId]);

  if (!showBadge || !aggregate) {
    return null;
  }

  let tone: WorkspaceRowBadgeTone = "muted";
  let icon = "Network";
  let detail = "";
  const goal = aggregate.agents.length === 1 && aggregate.agents[0].summary.backend === "goal" ? aggregate.agents[0].summary : null;

  if (aggregate.attentionCount > 0) {
    tone = "warning";
    icon = "AlertTriangle";
    detail =
      aggregate.activeCount > 0
        ? `${t("countActive", { count: aggregate.activeCount })} · ${aggregate.attentionCount}!`
        : t("chrome.alerts", { count: aggregate.attentionCount });
  } else if (aggregate.activeCount > 0) {
    tone = "success";
    detail = t("countActive", { count: aggregate.activeCount });
  } else if (aggregate.waitingCount > 0) {
    tone = "info";
    detail = t("chrome.idle", { count: aggregate.waitingCount });
  }
  if (goal) {
    detail = goalDetail(goal);
    tone = goal.outcome === "accepted" ? "success" : goal.outcome === "blocked" || goal.outcome === "unknown" ? "warning" : "info";
  }
  const label = detail ? t("chrome.label", { detail }) : t("swarm");

  return (
    <WorkspaceRowBadge
      icon={icon}
      label={label}
      tone={tone}
      accessibilityLabel={
        aggregate.primaryTitle ? `${aggregate.primaryTitle}: ${label}` : label
      }
    />
  );
}
