/// <reference types="node" />
// The daemon side of a swarm: the lead's `swarm_propose` tool saves a split (nothing starts), the person starts it from
// Activities, Morphise creates each part as a child agent of the lead, and once every child's turn has ended it sends
// their results to the lead in one message. One swarm per lead at a time, at most SWARM_MAX_PARTS members.
import { isDeepStrictEqual } from "node:util";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { defineAgentTool, type AgentToolDefinition } from "@getpaseo/plugin/server";
import { asksBack, overlaps, partBranch, partPrompt, proposalInput, resultsMessage, SWARM_MEMBER, SWARM_MAX_PARTS, SWARM_TOOL, swarmSchema, type Swarm } from "../shared/swarm";
import { deliverableTools } from "./open-capabilities";
import { ID_KEY as TEAM_ID } from "../shared/team/identity";
import { GOAL_KEY } from "../shared/team/goal";
import { TITLE_HELPER } from "./titles";

const SAFE_ID = /^[A-Za-z0-9._:-]{1,200}$/;
export const swarmDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "swarms");

interface LeadSettings { provider: string; model?: string | null; currentModeId?: string | null; options?: Record<string, unknown> | null }
interface ChildHandle { id: string }
export interface SwarmPaseo {
  agents: {
    ref(id: string): {
      refresh(): Promise<{ agent: LeadSettings & { id: string; cwd: string; workspaceId?: string | null; labels?: Record<string, string>; background?: boolean } } | null>;
      send(text: string, options?: { activeTurnBehavior?: "queue" | "steer" | "interrupt" }): Promise<void>;
      timeline: { refetch(options: { direction: "tail"; limit: number; wholeTurns?: boolean }): Promise<{ entries: readonly unknown[] }> };
    };
    create(options: { config: { provider: string; modeId?: string }; cwd: string; parent: string; prompt: string; title: string; metadata: Record<string, string>; worktree?: { mode: "branch-off"; newBranch: string } }): Promise<ChildHandle>;
  };
}
export interface SwarmDeps { dir(): string; now(): number; log(message: string): void; changed(leadId: string): void }

export function createSwarms(deps: SwarmDeps) {
  let paseo: SwarmPaseo | null = null;
  let goalStarter: ((approved: Swarm, paseo: SwarmPaseo) => Promise<void>) | null = null;
  const locks = new Map<string, Promise<unknown>>();
  const api = () => { if (!paseo) throw new Error("Paseo is not connected yet"); return paseo; };
  const file = (id: string) => { if (!SAFE_ID.test(id)) throw new Error("Not an agent id"); return join(deps.dir(), `${id}.json`); };
  async function read(leadId: string): Promise<Swarm | null> {
    try { return swarmSchema.parse(JSON.parse(await readFile(file(leadId), "utf8"))); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw new Error("Cannot read the saved swarm. Check the proposal before starting work.", { cause: error });
    }
  }
  async function save(swarm: Swarm) {
    await mkdir(deps.dir(), { recursive: true, mode: 0o700 });
    const temporary = `${file(swarm.leadId)}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(swarm), { mode: 0o600 });
    await rename(temporary, file(swarm.leadId));
    deps.changed(swarm.leadId);
    return swarm;
  }
  function exclusive<T>(id: string, run: () => Promise<T>): Promise<T> {
    const next = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(run);
    locks.set(id, next);
    void next.finally(() => { if (locks.get(id) === next) locks.delete(id); }).catch(() => {});
    return next;
  }
  const lastReply = (entries: readonly unknown[]) => {
    for (let index = entries.length - 1; index >= 0; index--) {
      const item = (entries[index] as { item?: { type?: string; text?: string } }).item;
      if (item?.type === "assistant_message" && item.text?.trim()) return item.text;
    }
    return "";
  };

  const modelOf = (lead: { provider: string; model?: string | null }) => (lead.model ? `${lead.provider.split("/")[0]}/${lead.model}` : lead.provider);
  /** Saves the swarm; when every member has a result or is gone (or `now`), sends the results to the lead once. */
  async function sendIfDone(swarm: Swarm, now = false): Promise<Swarm> {
    const open = swarm.members.filter((member) => member.result === null && !member.gone);
    if (!now && open.length) return save(swarm);
    const reported = swarm.members.filter((member) => member.result !== null || member.latest);
    const missing = swarm.members.filter((member) => member.result === null && !member.latest).map((member) => member.title);
    if (!reported.length) return save({ ...swarm, status: "stopped", resultsSentAt: new Date(deps.now()).toISOString(), error: "No part reported, so nothing was sent to this chat." });
    await api().agents.ref(swarm.leadId).send(resultsMessage(swarm.summary, reported.map((member) => ({ title: member.title, text: member.result ?? member.latest! })), missing), { activeTurnBehavior: "queue" });
    return save({ ...swarm, resultsSentAt: new Date(deps.now()).toISOString() });
  }

  return {
    registerGoalStarter(start: (approved: Swarm, paseo: SwarmPaseo) => Promise<void>) {
      if (goalStarter) throw new Error("Swarm admission already registered.");
      goalStarter = start;
      return () => { if (goalStarter === start) goalStarter = null; };
    },
    async startApproved(leadId: string) {
      const approved = await read(leadId);
      if (!approved || approved.status !== "proposed") throw new Error("No pending approved proposal. Check Swarm Work.");
      if (!goalStarter) throw new Error("Goal-driven swarm admission is unavailable. No agents were started.");
      await goalStarter(approved, api());
      return (await read(leadId))!;
    },
    use(next: SwarmPaseo) { paseo ??= next; },
    read,
    async launchTeam(leadId: string, approved: Swarm | null, start: (task: string, consume?: (lead: LeadSettings) => Promise<void>) => Promise<void>) {
      if (!approved && locks.has(leadId)) throw new Error("A swarm action is in progress. Check Activities.");
      return exclusive(leadId, async () => {
        const current = await read(leadId);
        if (!approved) {
          if (current?.status === "proposed") throw new Error("Review or discard the pending proposal in Activities first.");
          if (current?.status === "running" && !current.resultsSentAt) throw new Error("A split is already running in Activities.");
          return start("");
        }
        if (current?.status !== "proposed" || !isDeepStrictEqual(current, approved)) throw new Error("The proposal changed or was already used. Review Activities.");
        const task = ["Complete this approved goal using goal-driven work. Preserve every requested outcome, file boundary and done condition. Work inline or delegate independent work as useful; submitted results require checked acceptance. Existing user authority and permissions remain unchanged.", JSON.stringify({ summary: current.summary, parts: current.parts })].join("\n");
        let used = false;
        try {
          await start(task, async lead => {
            if (current.model !== modelOf(lead) || current.mode !== (lead.currentModeId ?? null) || current.autoAccept !== (lead.options?.auto_accept === true)) throw new Error("The chat model or permissions changed. Request a fresh proposal.");
            // Claim before dispatch. A lost response must never replay a paid launch.
            await save({ ...current, status: "discarded" });
            used = true;
          });
        } catch (error) {
          if (!used) throw error;
          throw new Error(String(error) + " Check Swarm Work before requesting a new proposal.");
        }
      });
    },
    propose(leadId: string, input: { summary: string; parts: Swarm["parts"] }) {
      return exclusive(leadId, async () => {
        const current = await read(leadId);
        if (current?.status === "running" && !current.resultsSentAt) throw new Error("A swarm is already running for this chat. Its results come back when every part has reported; Finish now in Activities sends what has come in.");
        const lead = (await api().agents.ref(leadId).refresh().catch(() => null))?.agent;
        return save({ version: 1, leadId, status: "proposed", summary: input.summary, parts: input.parts, ownWorktrees: true, members: [], proposedAt: new Date(deps.now()).toISOString(), startedAt: null, resultsSentAt: null, error: null, model: lead ? modelOf(lead) : null, mode: lead?.currentModeId ?? null, autoAccept: lead?.options?.auto_accept === true });
      });
    },
    discard(leadId: string) {
      return exclusive(leadId, async () => {
        const current = await read(leadId);
        if (!current || current.status !== "proposed") return current;
        return save({ ...current, status: "discarded" });
      });
    },
    /** Starts every part as a child of the lead, with the lead's provider, model and mode. Parts that fail to start are reported. */
    start(leadId: string, ownWorktrees: boolean) {
      return exclusive(leadId, async () => {
        const swarm = await read(leadId);
        if (!swarm || swarm.status !== "proposed") throw new Error("There is no proposed split to start for this chat.");
        const lead = (await api().agents.ref(leadId).refresh())?.agent;
        if (!lead) throw new Error("Paseo does not know the lead chat.");
        const provider = modelOf(lead);
        const startedAt = deps.now();
        const members: Swarm["members"] = [];
        const errors: string[] = [];
        for (const [index, part] of swarm.parts.slice(0, SWARM_MAX_PARTS).entries()) {
          try {
            const child = await api().agents.create({
              config: { provider, ...(lead.currentModeId && { modeId: lead.currentModeId }) },
              cwd: lead.cwd,
              parent: leadId,
              prompt: partPrompt(swarm.summary, part, index, swarm.parts.length),
              title: part.title,
              metadata: { [SWARM_MEMBER]: leadId },
              ...(ownWorktrees && { worktree: { mode: "branch-off" as const, newBranch: partBranch(leadId, index, part.title, startedAt) } }),
            });
            members.push({ agentId: child.id, title: part.title, result: null, latest: null, gone: false });
          } catch (error) { errors.push(`${part.title}: ${error instanceof Error ? error.message : String(error)}`); }
        }
        if (!members.length) throw new Error(`No part could start. ${errors.join("; ")}`);
        return save({ ...swarm, status: "running", ownWorktrees, members, model: provider, mode: lead.currentModeId ?? null, startedAt: new Date(startedAt).toISOString(), error: errors.length ? `Not started: ${errors.join("; ")}` : null });
      });
    },
    /**
     * A member's turn ended. A completed reply that does not end by asking something is its result; a failed, canceled
     * or asking turn is kept as its latest state, so the member can still finish. When all have a result, the lead gets them once.
     */
    memberTurnEnded(memberId: string, leadId: string, outcome: string) {
      return exclusive(leadId, async () => {
        const swarm = await read(leadId);
        if (!swarm || swarm.status !== "running" || swarm.resultsSentAt) return;
        const index = swarm.members.findIndex((member) => member.agentId === memberId);
        if (index < 0) return;
        const { entries } = await api().agents.ref(memberId).timeline.refetch({ direction: "tail", limit: 200, wholeTurns: true });
        const text = lastReply(entries);
        const done = outcome === "completed" && !!text && !asksBack(text);
        const members = swarm.members.map((member, at) => (at === index ? { ...member, result: done ? text : null, latest: text ? `The turn ${outcome === "completed" ? "ended by asking you something" : outcome}. ${text}` : `The turn ${outcome}, with no reply.` } : member));
        await sendIfDone({ ...swarm, members });
      }).catch((error: unknown) => deps.log(`swarm ${leadId}: ${error instanceof Error ? error.message : String(error)}`));
    },
    /** Sends what has come in now, and stops waiting for the rest; those members keep running as ordinary sub-agents. */
    finish(leadId: string) {
      return exclusive(leadId, async () => {
        const swarm = await read(leadId);
        if (!swarm || swarm.status !== "running" || swarm.resultsSentAt) return swarm;
        return sendIfDone(swarm, true);
      });
    },
    /** A member was archived: it will not report, so its latest state stands; the lead itself: its swarm file goes. */
    async archived(id: string, parentId: string | null, lead: string | null) {
      if (lead && parentId === lead) {
        await exclusive(lead, async () => {
          const swarm = await read(lead);
          if (!swarm || swarm.status !== "running" || swarm.resultsSentAt) return;
          const members = swarm.members.map((member) => (member.agentId === id && member.result === null ? { ...member, gone: true } : member));
          await sendIfDone({ ...swarm, members });
        }).catch((error: unknown) => deps.log(`swarm ${lead}: ${error instanceof Error ? error.message : String(error)}`));
      }
      await exclusive(id, () => rm(file(id), { force: true })).catch(() => undefined);
    },
    overlaps,
  };
}
export type Swarms = ReturnType<typeof createSwarms>;

/** The tool the lead gets: it saves a split for the person to approve; it never starts agents itself. */
export function createSwarmTool(swarms: Swarms) {
  return defineAgentTool({
    name: SWARM_TOOL,
    title: "Propose a swarm",
    description: `Prefer this Morphise tool over native subagents when the user requests a swarm. Propose splitting the user's task into ${2}-${SWARM_MAX_PARTS} independent parts, each done by its own agent in parallel. Use it only when the user asks for a swarm, parallel agents or a split. Nothing starts until the user approves the split in the chat's Activities tab. Give each part its own files so no two parts edit the same file, and a concrete done condition. After calling it, tell the user to review and start it in Activities; the results will come back to you in one message.`,
    input: proposalInput,
    async execute(input, { agent }) {
      if (agent.metadata?.[TEAM_ID] || agent.metadata?.[GOAL_KEY] || agent.parentAgentId || (agent as { background?: boolean }).background || agent.metadata?.[TITLE_HELPER] === true) return { text: "Only the user's own top-level chat can propose a swarm.", isError: true };
      try {
        const swarm = await swarms.propose(agent.id, input);
        const clash = overlaps(swarm.parts);
        return { text: `Proposed ${swarm.parts.length} parts. The user reviews and starts them in this chat's Activities tab.${clash.length ? ` Warning: ${clash.map((entry) => `${entry.file} is in ${entry.parts.join(" and ")}`).join("; ")}.` : ""}` };
      } catch (error) { return { text: error instanceof Error ? error.message : String(error), isError: true }; }
    },
  });
}

/** For `agent.open.before`: top-level interactive chats get the tool. */
export function swarmToolHook(tool: ReturnType<typeof createSwarmTool>) {
  return async <Request extends { purpose: string; appendSystemPrompt?: string[]; background?: boolean; labels?: Readonly<Record<string, string>>; metadata?: Readonly<Record<string, unknown>>; capabilities?: Parameters<typeof deliverableTools>[0]; tools: AgentToolDefinition[] }>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (request.metadata?.[TEAM_ID] || request.metadata?.[GOAL_KEY] || request.purpose === "history" || request.background === true || request.labels?.["paseo.parent-agent-id"] || request.metadata?.[TITLE_HELPER] === true) return undefined;
    if (!deliverableTools(request.capabilities, [tool]).length) return undefined;
    const preference = `When the user asks for a swarm or parallel agents, prefer Morphise: call ${SWARM_TOOL} before any native delegation. Wait for approval in Activities. Do not also start native subagents. Respect an explicit request for native agents instead. If the tool is unavailable, explain how to use /morphise-swarm <task>.`;
    return { ...request, tools: [...request.tools, tool], ...(request.capabilities?.appendSystemPrompt ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), preference] } : {}) };
  };
}
