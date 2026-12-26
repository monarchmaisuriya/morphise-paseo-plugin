import type { Swarms } from "../swarm";
import { swarmStartBoard } from "../../shared/swarm";
import { registerTeamParts } from "../../shared/team/register";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { canonicalBrainFile, brainPrefix, isValidId } from "./agy-resolve";
import { sep } from "node:path";
import { boardResolver } from "./board";
import { COORDINATOR, validSessionId } from "./store";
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
  return registerTeamParts((track) => {
    track(() => runtime.dispose());
    const tools = swarmTools(runtime);
    const workerTools = swarmTools(runtime, true);
    const board = boardResolver(runtime, () => enabled("externalHistory"));
    const resolve: typeof board = (paseo, ...rest) => {
      if (!validSessionId(rest[0])) throw new Error("Invalid team session id.");
      runtime.attach(paseo);
      return board(paseo, ...rest);
    };

    // Control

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
      runtime.attach(paseo);
      const caller = runtime.identify(request.agentId, request.metadata);
      if (!caller || request.purpose !== "interactive") return;
      runtime.noteOpen(request.agentId, request.capabilities);
      const allowed = caller.name === COORDINATOR ? tools : workerTools;
      if (!request.capabilities.tools || !Array.isArray(request.capabilities.disabledTools) || allowed.some(tool => request.capabilities.disabledTools.includes(tool.name))) return;
      return {
        ...request,
        tools: [...request.tools, ...allowed],
        ...(request.capabilities.appendSystemPrompt
          ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), runtime.protocolFor(caller.name, request.agentId)] }
          : {}),
      };
    }));
    track(server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
      runtime.attach(paseo);
      runtime.turnStarted(agent.id, agent.metadata);
    }));
    track(server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
      runtime.attach(paseo);
      runtime.turnEnded(agent.id, agent.metadata, outcome);
    }));
    track(server.addHook("agent.archive.after", async ({ agent }, { paseo }) => {
      runtime.attach(paseo);
      runtime.archived(agent.id, agent.metadata);
    }));
  });
}
