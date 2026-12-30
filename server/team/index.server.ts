import type { Swarms } from "../swarm";
import { swarmStartBoard } from "../../shared/swarm";
import { registerTeamParts } from "../../shared/team/register";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { canonicalBrainFile, brainPrefix, isValidId } from "./agy-resolve";
import { sep, join } from "node:path";
import { boardResolver } from "./board";
import { COORDINATOR, DATA_ROOT, validSessionId } from "./store";
import { SwarmRuntime } from "./runtime";
import {
  buildSwarmSnapshot,
  readBrainImage,
  readMessagesPage,
  readRawSwarmFiles,
  readSwarmStatusSummary,
} from "./swarm-engine";
import { swarmTools } from "./tools";
import { STOPPED_COORDINATOR } from "./protocol";
import { watchMemberTranscript, watchSwarm } from "./watchers";
import {
  swarmFrameImageRpc,
  swarmMemberTranscriptSub,
  swarmMessagesPageRpc,
  swarmRawRpc,
  swarmStatusBatchRpc,
  type SwarmStatusSummary,
  swarmWatchSub,
} from "../../shared/team/contracts";
import { startNewSwarmRpc, startSwarmRpc, stopSwarmRpc } from "../../shared/team/control";
import { SWARM_SETTINGS } from "../../shared/team/settings";
import { GOAL_KEY, GOAL_MEMBER_KEY, goalSummary, startGoal, stopGoal, resumeGoal } from "../../shared/team/goal";
import { goalTools } from "./goal-tools";
import { ID_KEY } from "../../shared/team/identity";

function requestedGoal(task: string) {
  const separator = task.indexOf("|");
  const goal = (separator < 0 ? task : task.slice(0, separator)).trim();
  const criteria = (separator < 0 ? `Verify the requested outcome with relevant evidence: ${task}` : task.slice(separator + 1)).trim();
  if (!goal || !criteria) throw new Error("A goal and its completion criteria cannot be empty.");
  return { goal, criteria };
}

const NO_SWARM: SwarmStatusSummary = {
  hasSwarm: false,
  swarmId: null,
  state: "running",
  title: "",
  activeCount: 0,
  waitingCount: 0,
  killedCount: 0,
  attentionCount: 0,
  head: 0,
  member: null,
};

export default function contribute(server: PluginServerContext, proposals: Pick<Swarms, "launchTeam"> & Partial<Pick<Swarms, "registerGoalStarter">>) {
  const settings = server.registerSettings(SWARM_SETTINGS);
  const enabled = async (key: "mixedProviders" | "externalHistory") => {
    const state = await settings.read();
    return state.status === "ready" && state.values[key] === true;
  };
  const runtime = new SwarmRuntime(undefined, server.notifications, () => enabled("mixedProviders"));
  const goals = new SwarmRuntime(join(DATA_ROOT, "goals"), server.notifications, () => enabled("mixedProviders"), undefined, true);
  return registerTeamParts((track) => {
    track(() => runtime.dispose());
    track(() => goals.dispose());
    const tools = swarmTools(runtime);
    const workerTools = swarmTools(runtime, true);
    const goalCoordinatorTools = goalTools(goals, false), goalWorkerTools = goalTools(goals, true);
    const board = boardResolver(runtime, () => enabled("externalHistory"));
    // Boards and runs outlive the call that opened them, so they use the plugin's own API, never a call's.
    const resolve: typeof board = (_paseo, ...rest) => {
      if (!validSessionId(rest[0])) throw new Error("Invalid team session id.");
      runtime.attach(server.paseo);
      return board(server.paseo, ...rest);
    };

    // Control

    const approvedGoal = async (approved: Parameters<typeof proposals.launchTeam>[1]) => {
      if (!approved) throw new Error("Exact approved proposal required.");
      const criteria = approved.parts.map((part, index) => `${index + 1}. ${part.title}: ${part.done}. Scope: ${part.files.join(", ") || "read-only or explicitly assigned resources"}`).join("\n");
      await proposals.launchTeam(approved.leadId, approved, (task, consume) => goals.start(approved.leadId, task, consume, criteria));
    };
    if (proposals.registerGoalStarter) track(proposals.registerGoalStarter(async (approved) => { goals.attach(server.paseo); await approvedGoal(approved); }));

    server.handle(startGoal, async ({ agentId, goal, criteria }) => {
      goals.attach(server.paseo);
      await proposals.launchTeam(agentId, null, () => goals.start(agentId, goal, undefined, criteria));
      return { started: true };
    });
    server.handle(goalSummary, async ({ agentId }, { paseo }) => {
      try {
        goals.attach(server.paseo);
        const found = await paseo.agents.ref(agentId).refresh();
        if (!found) throw new Error("Agent lookup unavailable. Goal status is unknown.");
        const id = found.agent.metadata?.[GOAL_KEY];
        if (typeof id !== "string") {
          const incomplete = goals.swarm(agentId);
          if (incomplete) return { status: "error" as const, error: "Goal enrollment is incomplete. Resume restores goal tools and authorizes reconciliation; it does not replay work.", goal: goals.goalState(incomplete).read() };
          return { status: "absent" as const, error: "", goal: null };
        }
        const swarm = goals.find(agentId);
        if (!swarm) throw new Error("Goal membership/state missing; work is preserved and blocked.");
        return { status: "ready" as const, error: "", goal: goals.goalState(swarm).read() };
      } catch (error) { return { status: "error" as const, error: error instanceof Error ? error.message : String(error), goal: null }; }
    });
    server.handle(stopGoal, async ({ agentId }) => { goals.attach(server.paseo); await goals.stop(agentId); return { stopped: true }; });
    server.handle(resumeGoal, async ({ agentId }) => {
      goals.attach(server.paseo);
      await goals.resumeGoal(agentId);
      return { resumed: true };
    });

    server.handle(startSwarmRpc, async ({ agentId, task }, { paseo }) => {
      runtime.attach(server.paseo); goals.attach(server.paseo);
      const found = await paseo.agents.ref(agentId).refresh();
      if (!found) throw new Error("Agent lookup unavailable; swarm was not started.");
      if (typeof found.agent.metadata?.[ID_KEY] === "string") {
        const existing = runtime.identify(agentId, found.agent.metadata);
        if (!existing) throw new Error("Existing legacy membership is unresolved. Open its existing board; no new run was started.");
        await proposals.launchTeam(agentId, null, () => runtime.start(agentId, task));
      } else {
        const request = requestedGoal(task);
        await proposals.launchTeam(agentId, null, () => goals.start(agentId, request.goal, undefined, request.criteria));
      }
      return { started: true };
    });
    server.handle(swarmStartBoard, async (approved) => {
      goals.attach(server.paseo);
      await approvedGoal(approved);
      return { started: true };
    });
    server.handle(startNewSwarmRpc, async (input) => {
      goals.attach(server.paseo);
      const request = requestedGoal(input.task);
      return { agentId: await goals.startNew({ ...input, task: request.goal, criteria: request.criteria }) };
    });
    server.handle(stopSwarmRpc, async ({ swarmId }) => {
      runtime.attach(server.paseo);
      return { archived: await runtime.stop(swarmId) };
    });

    // Board

    server.handle(swarmWatchSub, ({ agentId, tail, pollIntervalMs }, context) =>
      watchSwarm(context.paseo, agentId, { tail, pollIntervalMs, resolve }, context, settings),
    );
    server.handle(swarmMemberTranscriptSub, ({ agentId, memberName, tail }, context) =>
      watchMemberTranscript(context.paseo, agentId, memberName, { tail, resolve }, context),
    );
    server.handle(swarmStatusBatchRpc, async ({ agentIds }, { paseo }) => {
      const summaries = await Promise.all(
        [...new Set(agentIds)].map(async (agentId) => {
          try {
            const found = await paseo.agents.ref(agentId).refresh();
            if (!found) throw new Error("Agent lookup unavailable; progress is unknown.");
            if (typeof found.agent.metadata?.[GOAL_KEY] === "string") {
              goals.attach(server.paseo);
              const own = goals.find(agentId);
              if (!own) throw new Error("Goal state/membership is missing; progress is unknown.");
              const summary = goals.goalState(own).summary();
              const task = summary.tasks.find(task => ["blocked", "unknown", "paused"].includes(task.state)) ?? summary.tasks.find(task => task.state === "submitted") ?? summary.tasks.find(task => task.state !== "accepted");
              return [agentId, {
                hasSwarm: true, swarmId: own.id, state: summary.stopped ? "stopped" as const : "running" as const,
                title: summary.goal, activeCount: summary.tasks.filter(task => task.state === "running").length,
                waitingCount: summary.tasks.filter(task => task.state === "queued" || task.state === "submitted").length,
                killedCount: 0, attentionCount: summary.blockers.length + (summary.paused.includes(COORDINATOR) ? 1 : 0),
                head: summary.revision, member: String(found.agent.metadata?.[GOAL_MEMBER_KEY] ?? ""), backend: "goal" as const,
                outcome: summary.paused.includes(COORDINATOR) && !summary.stopped ? "paused" as const : summary.state,
                acceptedTasks: summary.acceptedCount, totalTasks: summary.tasks.length,
                nextAction: task ? task.reason || `${task.actor}: ${task.state === "submitted" ? "verify submitted evidence" : task.title}` : summary.accepted ? "Goal evidence accepted" : "Coordinator is planning or checking the requested outcome",
              }] as const;
            }
            const { title, swarm } = await resolve(paseo, agentId, "live");
            const summary = swarm ? readSwarmStatusSummary(swarm.appData, swarm.swarmId, swarm.member, title) : NO_SWARM;
            return [agentId, summary] as const;
          } catch (error) {
            return [agentId, { ...NO_SWARM, hasSwarm: true, title: "Swarm status unknown", attentionCount: 1, outcome: "unknown" as const, error: error instanceof Error ? error.message : String(error) }] as const;
          }
        }),
      );
      return { byAgentId: Object.fromEntries(summaries) };
    });
    server.handle(swarmMessagesPageRpc, async ({ agentId, before, limit, fromSeq }, { paseo }) => {
      const { swarm } = await resolve(paseo, agentId);
      if (!swarm) return { messages: [], offset: 0, before: 0, totalMessages: 0 };
      return readMessagesPage(swarm.appData, swarm.swarmId, { before, limit, fromSeq });
    });
    server.handle(swarmRawRpc, async ({ agentId }, { paseo }) => {
      const { swarm } = await resolve(paseo, agentId);
      return swarm ? readRawSwarmFiles(swarm.appData, swarm.swarmId) : { members: "", board: "", plan: "", view: "" };
    });
    server.handle(swarmFrameImageRpc, async ({ agentId, path }, { paseo }) => {
      const { swarm } = await resolve(paseo, agentId);
      if (!swarm) return { dataUrl: null, mimeType: null, error: "This session has no swarm" };
      const real = canonicalBrainFile(swarm.appData, path);
      const snapshot = buildSwarmSnapshot(swarm.appData, swarm.swarmId);
      const ids = [swarm.swarmId, ...snapshot.members.map((member) => member.conversationId)];
      const prefix = brainPrefix(swarm.appData);
      if (!real || !snapshot.frames.some((frame) => frame.path === path) ||
          !ids.some((id) => isValidId(id) && real.startsWith(prefix + id.split("/").join(sep) + sep))) {
        return { dataUrl: null, mimeType: null, error: "Image is not a frame on this board" };
      }
      return readBrainImage(swarm.appData, real);
    });

    // Members' sessions

    track(server.addHook("agent.open.before", async ({ request }, { paseo }) => {
      const owner = request.metadata?.[GOAL_KEY] ? goals : runtime;
      owner.attach(paseo);
      if (request.purpose !== "interactive") return;
      const caller = owner.identify(request.agentId, request.metadata);
      if (!caller) {
        if (!owner.stoppedCoordinator(request.agentId, request.metadata)) return;
        const status = tools[0];
        const canUseStatus = request.capabilities.tools && Array.isArray(request.capabilities.disabledTools) && !request.capabilities.disabledTools.includes(status.name);
        return { ...request, tools: [...request.tools, ...(canUseStatus ? [status] : [])], ...(request.capabilities.appendSystemPrompt ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), STOPPED_COORDINATOR] } : {}) };
      }
      owner.noteOpen(request.agentId, request.capabilities);
      const allowed = owner.goalDriven ? caller.name === COORDINATOR ? goalCoordinatorTools : goalWorkerTools : caller.name === COORDINATOR ? tools : workerTools;
      if (!request.capabilities.tools || !Array.isArray(request.capabilities.disabledTools) || allowed.some(tool => request.capabilities.disabledTools.includes(tool.name))) return;
      return {
        ...request,
        tools: [...request.tools, ...allowed],
        ...(request.capabilities.appendSystemPrompt
          ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), owner.protocolFor(caller.name, request.agentId)] }
          : {}),
      };
    }));
    track(server.addHook("agent.turn.before", async ({ agent, turnId }, { paseo }) => {
      const owner = agent.metadata?.[GOAL_KEY] ? goals : runtime;
      owner.attach(paseo);
      owner.turnStarted(agent.id, agent.metadata, turnId);
    }));
    track(server.addHook("agent.turn.after", async ({ agent, outcome, turnId }, { paseo }) => {
      const owner = agent.metadata?.[GOAL_KEY] ? goals : runtime;
      owner.attach(paseo);
      owner.turnEnded(agent.id, agent.metadata, outcome, turnId);
    }));
    track(server.addHook("agent.archive.after", async ({ agent }, { paseo }) => {
      const owner = agent.metadata?.[GOAL_KEY] ? goals : runtime;
      owner.attach(paseo);
      owner.archived(agent.id, agent.metadata);
    }));
  });
}
