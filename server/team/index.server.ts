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
import { GOAL_KEY, goalSummary, startGoal, stopGoal, resumeGoal } from "../../shared/team/goal";
import { goalTools } from "./goal-tools";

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

export default function contribute(server: PluginServerContext, proposals: Pick<Swarms, "launchTeam">) {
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
    const resolve: typeof board = (paseo, ...rest) => {
      if (!validSessionId(rest[0])) throw new Error("Invalid team session id.");
      runtime.attach(paseo);
      return board(paseo, ...rest);
    };

    // Control

    server.handle(startGoal, async ({ agentId, goal, criteria }, { paseo }) => {
      goals.attach(paseo);
      await proposals.launchTeam(agentId, null, () => goals.start(agentId, goal, undefined, criteria));
      return { started: true };
    });
    server.handle(goalSummary, async ({ agentId }, { paseo }) => {
      try {
        goals.attach(paseo);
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
    server.handle(stopGoal, async ({ agentId }, { paseo }) => { goals.attach(paseo); await goals.stop(agentId); return { stopped: true }; });
    server.handle(resumeGoal, async ({ agentId }, { paseo }) => {
      goals.attach(paseo);
      await goals.resumeGoal(agentId);
      return { resumed: true };
    });

    server.handle(startSwarmRpc, async ({ agentId, task }, { paseo }) => {
      runtime.attach(paseo);
      await proposals.launchTeam(agentId, null, () => runtime.start(agentId, task));
      return { started: true };
    });
    server.handle(swarmStartBoard, async (approved, { paseo }) => {
      runtime.attach(paseo);
      await proposals.launchTeam(approved.leadId, approved, (task, consume) => runtime.start(approved.leadId, task, consume));
      return { started: true };
    });
    server.handle(startNewSwarmRpc, async (input, { paseo }) => {
      runtime.attach(paseo);
      return { agentId: await runtime.startNew(input) };
    });
    server.handle(stopSwarmRpc, async ({ swarmId }, { paseo }) => {
      runtime.attach(paseo);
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
            const { title, swarm } = await resolve(paseo, agentId, "live");
            const summary = swarm ? readSwarmStatusSummary(swarm.appData, swarm.swarmId, swarm.member, title) : NO_SWARM;
            return [agentId, summary] as const;
          } catch {
            return [agentId, NO_SWARM] as const;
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
      const caller = owner.identify(request.agentId, request.metadata);
      if (!caller || request.purpose !== "interactive") return;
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
