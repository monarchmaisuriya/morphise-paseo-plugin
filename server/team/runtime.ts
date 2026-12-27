import type { PluginNotifications, PluginSessionOpenRequest, PluginTurnOutcome } from "@getpaseo/plugin/server";
import { setInterval, clearInterval, setTimeout, clearTimeout } from "node:timers";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import type { PaseoAgent, PaseoAgentConfig, PaseoAgentCreateOptions, PaseoAgentHandle, PaseoApi } from "./sdk";
import { isBusy, modelLabel } from "./activity";
import { resolveLaunch } from "./launch";
import { parseMentions } from "./mentions";
import { coordinatorProtocol, STOPPED_COORDINATOR, usageReminder, workerProtocol } from "./protocol";
import { diagnoseStall, MAX_REMINDERS, MONITOR, reminders, STALL_MS } from "./stall";
import { COORDINATOR, DATA_ROOT, validSessionId, newMember, type Plan, type Post, Swarm, type SwarmPhase } from "./store";

import { ID_KEY, NAME_KEY } from "../../shared/team/identity";
import { swarmToolNames } from "../../shared/team/tool-names";
import { GOAL_KEY, GOAL_MEMBER_KEY, type GoalAssignment } from "../../shared/team/goal";
import { GoalState } from "./goal-state";
import { goalProtocol } from "./goal-tools";
export { ID_KEY, NAME_KEY };
const START_PROMPT = "Run this as a swarm. You are the coordinator.";
const RESERVED = ["all", COORDINATOR, MONITOR, "narrator"];
/** Longer than this, a wake-up lists the posts instead of quoting them. */
const INLINE_LIMIT = 8_000;
const PAGE_LIMIT = 40_000;
const BUSY_RECHECK_MS = 1_000;
const STALL_CHECK_MS = 30_000;

type Capabilities = PluginSessionOpenRequest["capabilities"];

export interface Caller {
  swarm: Swarm;
  name: string;
}

export class SwarmRuntime {
  private paseo: PaseoApi | null = null;
  private readonly starting = new Map<string, AbortController>();
  private readonly stopping = new Set<string>();
  private readonly swarms = new Map<string, Swarm>();
  private readonly capabilities = new Map<string, Capabilities>();
  /** Agents with a turn in progress, from the turn hooks. */
  private readonly turns = new Set<string>();
  private readonly adding = new Map<string, string>();
  private readonly timers = new Set<ReturnType<typeof setTimeout> | number>();
  private readonly rings = new Map<string, Promise<void>>();
  private readonly quietSince = new Map<string, number>();
  /** Agents whose last turn the user canceled. */
  private readonly interrupted = new Set<string>();
  /** Swarms whose coordinator set the phase in its current turn. */
  private readonly phaseSet = new Set<string>();
  private indexed = false;
  private disposed = false;
  private stallTimer: ReturnType<typeof setInterval> | number | null = null;

  now = () => Date.now();

  constructor(
    private readonly root = DATA_ROOT,
    private readonly notifications?: PluginNotifications,
    private readonly mixedProviders = async () => false,
    private readonly workerId: (name: string) => string = () => randomUUID(),
    readonly goalDriven = false,
  ) {}

  private get idKey() { return this.goalDriven ? GOAL_KEY : ID_KEY; }
  private get nameKey() { return this.goalDriven ? GOAL_MEMBER_KEY : NAME_KEY; }
  goalState(swarm: Swarm) {
    if (!this.goalDriven) throw new Error("This is a legacy swarm, not a goal-driven run.");
    return GoalState.open(path.join(swarm.dir, "goal.json"));
  }

  /** The host hands the SDK to hooks, tools, and RPCs, not to the entry point. */
  attach(paseo: PaseoApi) {
    if (this.disposed) throw new Error("Team runtime is closed.");
    const first = !this.paseo;
    this.paseo = paseo;
    if (!first) return;
    this.stallTimer = setInterval(() => void this.checkStalls(), STALL_CHECK_MS);
    if (typeof this.stallTimer !== "number") (this.stallTimer as NodeJS.Timeout).unref();
    if (!this.goalDriven) void this.restore();
  }

  dispose() {
    this.disposed = true;
    if (this.stallTimer) clearInterval(this.stallTimer);
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  /** After a restart: picks up turns still in progress and delivers calls that were missed. */
  private async restore() {
    for (const swarm of this.all().filter((s) => s.running)) {
      for (const [name, member] of swarm.live()) {
        const agent = await this.agent(member.conversation_id).catch(() => null);
        if (agent && isBusy(agent)) this.turns.add(member.conversation_id);
        this.ring(swarm, name);
      }
    }
  }

  private all(): Swarm[] {
    if (!this.indexed) {
      this.indexed = true;
      let ids: string[] = [];
      try {
        ids = readdirSync(path.join(this.root, "brain"));
      } catch {
        // No swarm was ever started here.
      }
      for (const id of ids) {
        try {
          this.swarm(id);
        } catch (error) {
          console.error(`Could not load swarm ${id}`, error);
        }
      }
    }
    return [...this.swarms.values()];
  }

  /** The swarm an agent coordinates or works in, including stopped ones. */
  find(agentId: string): Swarm | null {
    const all = this.all();
    return this.swarms.get(agentId) ?? all.find((swarm) => swarm.nameOf(agentId)) ?? null;
  }

  private get sdk(): PaseoApi {
    if (!this.paseo) throw new Error("Paseo is not connected yet. Try again.");
    return this.paseo;
  }

  swarm(id: string): Swarm | null {
    let swarm = this.swarms.get(id) ?? null;
    if (!swarm && (swarm = Swarm.load(id, this.root))) this.swarms.set(id, swarm);
    return swarm;
  }

  /** Who an agent is, from its metadata. Null for ordinary sessions and for swarms that ended. */
  identify(agentId: string, metadata: Readonly<Record<string, unknown>> = {}): Caller | null {
    const id = metadata[this.idKey];
    const name = metadata[this.nameKey];
    if (this.disposed || !validSessionId(id) || !validSessionId(agentId) || typeof name !== "string") return null;
    const swarm = this.swarm(id);
    if (!swarm?.running) return null;
    const member = swarm.members[name];
    // A worker opens before it joins the roster. A copy of a member's session is not that member.
    if (member ? member.killed || member.conversation_id !== agentId : this.adding.get(`${id}/${name}`) !== agentId) return null;
    return { swarm, name };
  }

  /** Only the original coordinator may read its stopped legacy role after metadata is cleared. */
  stoppedCoordinator(agentId: string, metadata: Readonly<Record<string, unknown>> = {}): Caller | null {
    if (this.disposed || this.goalDriven || !validSessionId(agentId) || metadata[GOAL_KEY]) return null;
    if ((metadata[ID_KEY] && metadata[ID_KEY] !== agentId) || (metadata[NAME_KEY] && metadata[NAME_KEY] !== COORDINATOR)) return null;
    const swarm = this.swarm(agentId);
    const member = swarm?.members[COORDINATOR];
    if (!swarm || swarm.running || swarm.id !== agentId || !member || member.killed || member.conversation_id !== agentId) return null;
    return { swarm, name: COORDINATOR };
  }

  // --- Sessions -----------------------------------------------------------------------------

  noteOpen(agentId: string, capabilities: Capabilities) {
    this.capabilities.set(agentId, capabilities);
  }

  protocolFor(name: string, agentId: string) {
    if (this.goalDriven) return goalProtocol(name);
    return name === COORDINATOR ? coordinatorProtocol() : workerProtocol(name, `${this.root}/brain/${agentId}/`);
  }

  private requireTools(agentId: string, provider: string, worker = false) {
    const capabilities = this.capabilities.get(agentId);
    const required = this.goalDriven ? worker ? ["paseo_goal_work", "paseo_goal_status"] : ["paseo_goal_manage", "paseo_goal_work", "paseo_goal_status"] : swarmToolNames(worker);
    if (capabilities?.tools && Array.isArray(capabilities.disabledTools) && !required.some((name) => capabilities.disabledTools.includes(name))) return capabilities;
    throw new Error(
      `This ${provider} session cannot use Paseo tools, which a swarm needs. Turn on Paseo tools for the host and for ${provider} in Settings. The provider must also support HTTP MCP servers.`,
    );
  }

  private async agent(id: string): Promise<PaseoAgent> {
    const result = await this.sdk.agents.ref(id).refresh();
    if (!result || result.agent.id !== id) throw new Error(`Agent ${id} no longer exists.`);
    return result.agent;
  }

  // --- Start and stop -----------------------------------------------------------------------

  async start(agentId: string, task: string, consume?: (lead: PaseoAgent) => Promise<void>, criteria?: string) {
    if (!validSessionId(agentId)) throw new Error("Invalid team session id.");
    if (!task.trim()) throw new Error("A team needs a task.");
    if (this.stopping.has(agentId)) throw new Error("The team is stopping. Try again after Stop completes.");
    if (this.starting.has(agentId)) throw new Error("The team is starting.");
    const start = new AbortController();
    this.starting.set(agentId, start);
    try {
      await this.startExisting(agentId, task, consume, criteria);
    } finally {
      this.starting.delete(agentId);
    }
  }

  private checkStart(id: string) {
    if (this.disposed || this.starting.get(id)?.signal.aborted) throw new Error("The team was stopped.");
  }

  private async startExisting(agentId: string, task: string, consume?: (lead: PaseoAgent) => Promise<void>, criteria?: string) {
    const handle = this.sdk.agents.ref(agentId);
    const agent = await this.agent(agentId);
    if (agent.metadata?.[this.goalDriven ? ID_KEY : GOAL_KEY]) throw new Error("This session belongs to another swarm runtime. Do not take over an existing run.");
    if (this.goalDriven && agent.metadata?.[GOAL_KEY] && (agent.metadata[GOAL_KEY] !== agentId || agent.metadata[GOAL_MEMBER_KEY] !== COORDINATOR)) throw new Error("This session belongs to another swarm runtime. Do not take over existing goal membership.");
    this.checkStart(agentId);
    const current = this.identify(agentId, agent.metadata ?? {});
    if (current && current.name !== COORDINATOR) {
      throw new Error(`This session is ${current.name}, a worker in a swarm. Start a swarm from another session.`);
    }
    if (current) {
      if (this.goalDriven) throw new Error("This goal already exists. Open Work; do not replay start.");
      if (consume) throw new Error("This chat already has a team. Open its board.");
      await handle.send(task, { activeTurnBehavior: "queue" });
      return;
    }

    // Starting reopens the session, which would cut off anything still running in it.
    if (agent.status === "running" || agent.status === "initializing" || agent.pendingPermissions?.length) {
      throw new Error("This session is busy. Start the swarm when its turn has ended.");
    }
    if (agent.backgroundWork?.count) {
      throw new Error("This session still has background tasks. Start the swarm when they have finished.");
    }

    const label = modelLabel(agent);
    if (this.goalDriven && !criteria?.trim()) throw new Error("Explicit goal acceptance criteria are required.");
    const existing = this.swarm(agentId);
    if (existing && (existing.running || existing.live().length > 1 || [...this.adding.keys()].some((key) => key.startsWith(`${agentId}/`)))) {
      throw new Error("Retry Stop before starting this team again.");
    }
    if (consume) {
      await consume(agent);
      this.checkStart(agentId);
    }
    const swarm =
      existing ??
      Swarm.create(agentId, newMember({ conversation_id: agentId, role: "coordinator", model: label }), this.root);
    this.swarms.set(agentId, swarm);
    if (this.goalDriven) GoalState.create(path.join(swarm.dir, "goal.json"), task, criteria!);
    Object.assign(swarm.info, { status: "running", phase: "working" });
    swarm.saveInfo();
    this.touch(swarm);
    try {
      await handle.setMetadata({ [this.idKey]: agentId, [this.nameKey]: COORDINATOR });
      this.checkStart(agentId);
      this.capabilities.delete(agentId);
      await handle.reload();
      const again = existing
        ? "You ran a swarm in this session before. Its board is still there; its workers are gone, so add new ones under new names.\n\n"
        : "";
      await this.launch(swarm, handle, agent.provider, `${again}${START_PROMPT}\n\n${task}`);
    } catch (error) {
      if (!this.goalDriven) { swarm.info.status = "stopped"; swarm.saveInfo(); }
      if (!this.goalDriven) await handle.setMetadata({ [this.idKey]: null, [this.nameKey]: null }).catch(() => {});
      throw error;
    }
  }

  /**
   * Starts a swarm in a session it creates. The session opens as the coordinator from the start:
   * some providers cannot reopen a session that never had a message.
   */
  async startNew(input: {
    workspaceId: string;
    requestId?: string;
    config: PaseoAgentConfig;
    metadata: NonNullable<PaseoAgentCreateOptions["metadata"]>;
    task: string;
    criteria?: string;
  }): Promise<string> {
    const { workspaceId, config, metadata, task } = input;
    if (!task.trim() || !workspaceId.trim()) throw new Error("A team needs a task and workspace.");
    const digest = input.requestId && this.goalDriven ? createHash("sha256").update(JSON.stringify([workspaceId, input.requestId])).digest("hex") : null;
    const agentId = digest ? `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}` : randomUUID();
    if (digest) {
      const existing = this.swarm(agentId);
      if (existing) {
        const goal = this.goalState(existing).summary();
        if (goal.goal !== task || goal.criteria !== (input.criteria ?? task)) throw new Error("This draft already started a different goal. Open its existing Work panel.");
        return agentId;
      }
    }
    const swarm = Swarm.create(
      agentId,
      newMember({ conversation_id: agentId, role: "coordinator", model: config.provider }),
      this.root,
    );
    this.swarms.set(agentId, swarm);
    if (this.goalDriven) GoalState.create(path.join(swarm.dir, "goal.json"), task, input.criteria ?? task);
    this.touch(swarm);
    this.starting.set(agentId, new AbortController());
    let handle: PaseoAgentHandle | null = null;
    try {
      handle = await this.sdk.workspaces.ref(workspaceId).agents.create({
        agentId,
        config,
        metadata: { ...metadata, [this.idKey]: agentId, [this.nameKey]: COORDINATOR },
      });
      await this.launch(swarm, handle, config.provider, `${START_PROMPT}\n\n${task}`);
      return agentId;
    } catch (error) {
      if (!this.goalDriven) {
        this.swarms.delete(agentId);
        rmSync(path.join(this.root, "brain", agentId), { recursive: true, force: true });
        await handle?.archive().catch(() => {});
      }
      throw error;
    } finally {
      this.starting.delete(agentId);
    }
  }

  private async launch(swarm: Swarm, handle: PaseoAgentHandle, provider: string, text: string) {
    this.checkStart(swarm.id);
    if (!swarm.running || handle.id !== swarm.id) throw new Error("The team was stopped.");
    const { appendSystemPrompt } = this.requireTools(handle.id, provider);
    swarm.members[COORDINATOR].protocol_in_message = !appendSystemPrompt;
    swarm.saveMembers();
    const protocol = appendSystemPrompt ? "" : `${this.protocolFor(COORDINATOR, handle.id)}\n\n`;
    if (this.goalDriven) {
      const state = this.goalState(swarm), notice = state.takeNotice();
      if (!notice) throw new Error("Initial goal delivery is already attempted or paused. Inspect Work; do not replay start.");
      await handle.send(`${protocol}${text}`, { activeTurnBehavior: "queue", messageId: notice.messageId });
      state.noticeSent(notice.messageId);
    } else await handle.send(`${protocol}${text}`, { activeTurnBehavior: "queue" });
  }

  /** Ends the swarm: archives every worker and keeps the board, workspaces, and files. */
  async stop(swarmId: string): Promise<string[]> {
    const swarm = this.swarm(swarmId);
    if (!swarm) throw new Error("No such swarm.");
    if (this.stopping.has(swarmId)) throw new Error("The team is already stopping.");
    this.starting.get(swarmId)?.abort();
    this.stopping.add(swarmId);
    try {
      return await this.stopTeam(swarm);
    } finally {
      this.stopping.delete(swarmId);
    }
  }

  private async stopTeam(swarm: Swarm) {
    if (this.goalDriven) this.goalState(swarm).stop();
    swarm.info.status = "stopped";
    swarm.saveInfo();
    const workers = swarm.live().filter(([name]) => name !== COORDINATOR);
    const results = await Promise.allSettled(workers.map(([name]) => this.archive(swarm, name)));
    if (!this.goalDriven) await this.sdk.agents.ref(swarm.id).setMetadata({ [this.idKey]: null, [this.nameKey]: null });
    const failed = workers.filter((_, index) => results[index].status === "rejected").map(([name]) => name);
    if (failed.length > 0) throw new Error(`The swarm is stopped, but these workers could not be archived: ${failed.join(", ")}`);
    return workers.map(([name]) => name);
  }

  private async archive(swarm: Swarm, name: string) {
    const member = swarm.members[name];
    const agent = await this.agent(member.conversation_id);
    if (agent.metadata?.[this.idKey] !== swarm.id || agent.metadata?.[this.nameKey] !== name) throw new Error("Worker identity changed.");
    await this.sdk.agents.ref(member.conversation_id).archive();
    this.markKilled(swarm, name);
  }

  private markKilled(swarm: Swarm, name: string) {
    Object.assign(swarm.members[name], { killed: true, desired_state: "KILLED", phase: "KILLED" });
    swarm.saveMembers();
  }

  // --- Roster -------------------------------------------------------------------------------

  async add(
    { swarm, name: adder }: Caller,
    input: { name: string; brief: string; model?: string; thinking?: string; mode?: string; workspaceId?: string },
  ) {
    if (adder !== COORDINATOR) throw new Error("Only the coordinator can add workers.");
    const { name, brief } = input;
    if (!brief.trim()) throw new Error("A worker needs a brief.");
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(name)) {
      throw new Error(`"${name}" is not a valid name. Use up to 32 lowercase letters, digits, and hyphens, starting with a letter.`);
    }
    if (RESERVED.includes(name)) throw new Error(`"${name}" is reserved.`);
    const key = `${swarm.id}/${name}`;
    if (swarm.members[name] || this.adding.has(key)) {
      throw new Error(`"${name}" was already used in this swarm. Pick another name, such as "${name}-2".`);
    }
    const pending = [...this.adding.keys()].filter((key) => key.startsWith(`${swarm.id}/`));
    if (swarm.live().length - 1 + pending.length >= 5) throw new Error("A team can run at most five workers.");
    const agentId = this.workerId(name);
    this.adding.set(key, agentId);
    try {
      const coordinator = await this.agent(swarm.id);
      if (this.identify(coordinator.id, coordinator.metadata)?.name !== COORDINATOR) throw new Error("This coordinator is no longer active.");
      const workspaceId = coordinator.workspaceId;
      if (!workspaceId || (input.workspaceId !== undefined && input.workspaceId !== workspaceId)) {
        throw new Error("Workers must use the coordinator's workspace.");
      }
      const launch = await resolveLaunch(this.sdk, { ...input, coordinator, caller: coordinator, mixedProviders: await this.mixedProviders() });
      if (!swarm.running || this.disposed) throw new Error("The swarm was stopped.");
      if (this.goalDriven) {
        swarm.members[name] = newMember({ conversation_id: agentId, role: "worker", model: launch.label, added_by: adder });
        swarm.saveMembers();
      }
      const handle = await this.sdk.workspaces.ref(workspaceId).agents.create({
        agentId,
        config: launch.config,
        parent: swarm.id,
        title: name,
        metadata: { [this.idKey]: swarm.id, [this.nameKey]: name },
      });
      let capabilities: Capabilities;
      try {
        capabilities = this.requireTools(handle.id, launch.label, true);
        if (agentId !== handle.id) throw new Error("Worker identity changed.");
        if (!swarm.running || this.disposed) throw new Error("The swarm was stopped.");
      } catch (error) {
        await handle.archive().catch(() => {});
        throw error;
      }

      swarm.members[name] = newMember({
        conversation_id: handle.id,
        role: "worker",
        model: launch.label,
        added_by: adder,
        ...(capabilities.appendSystemPrompt ? {} : { protocol_in_message: true }),
      });
      this.adding.delete(key);
      if (this.goalDriven) {
        swarm.saveMembers();
        return { name, agentId: handle.id, seq: 0, runsOn: launch.label, mode: launch.config.modeId };
      }
      const post = this.append(swarm, { agent: adder, kind: "brief", text: `@${name} ${brief}`, mentions: [name] });
      // It starts at the head of the board; its brief arrives in its first message.
      Object.assign(swarm.members[name], { last_read_seq: post.seq, last_nudged_seq: post.seq });
      swarm.saveMembers();

      const protocol = capabilities.appendSystemPrompt ? "" : `${this.protocolFor(name, handle.id)}\n\n`;
      try {
        await handle.send(`${protocol}You are ${name}. Your brief from ${adder} (#${post.seq}):\n\n${brief}`, {
          sourceAgentId: swarm.members[adder].conversation_id,
          activeTurnBehavior: "queue",
        });
      } catch (error) {
        await this.archive(swarm, name).catch(() => {});
        throw error;
      }
      const opened = await this.agent(handle.id);
      return {
        name,
        agentId: handle.id,
        seq: post.seq,
        runsOn: [launch.label, opened.thinkingOptionId ?? undefined].filter(Boolean).join(" · "),
        mode: opened.currentModeId ?? undefined,
      };
    } finally {
      this.adding.delete(key);
    }
  }

  async kill({ swarm, name: caller }: Caller, name: string) {
    const member = Object.hasOwn(swarm.members, name) ? swarm.members[name] : undefined;
    if (!member || member.killed) throw new Error(`No live member is called "${name}". Live: ${this.liveNames(swarm)}`);
    if (name === COORDINATOR) throw new Error("The coordinator cannot be killed. Use stop to end the swarm.");
    if (caller !== COORDINATOR) throw new Error("Only the coordinator can remove workers.");
    await this.archive(swarm, name);
  }

  setPlan(
    { swarm, name }: Caller,
    input: { title?: string; phase?: SwarmPhase; goal?: Plan["goal"]; tasks?: Plan["tasks"]; threads?: Plan["threads"] },
  ) {
    if (this.goalDriven) throw new Error("Goal criteria are immutable; use explicit assignment and acceptance.");
    if (name !== COORDINATOR) throw new Error("The plan belongs to the coordinator.");
    const { title, phase, goal, tasks, threads } = input;
    if (title) {
      swarm.title = title;
      swarm.saveMembers();
    }
    if (phase) {
      this.phaseSet.add(swarm.id);
      this.setPhase(swarm, phase);
    }
    if (goal || tasks || threads) {
      swarm.savePlan({
        ...swarm.loadPlan(),
        ...(goal ? { goal } : {}),
        ...(tasks ? { tasks } : {}),
        ...(threads ? { threads } : {}),
      });
    }
  }

  private setPhase(swarm: Swarm, phase: SwarmPhase) {
    if (swarm.info.phase === phase) return;
    swarm.info.phase = phase;
    swarm.saveInfo();
    this.touch(swarm);
  }

  async status({ swarm }: Caller) {
    const rows = await Promise.all(
      Object.entries(swarm.members).map(async ([name, member]) => {
        const lastPost = swarm.posts.findLast((post) => post.agent === name)?.seq;
        const shared = { name, agentId: member.conversation_id, addedBy: member.added_by, lastPost: lastPost ?? null };
        if (member.killed) return { ...shared, state: "killed" };
        const agent = await this.agent(member.conversation_id).catch(() => null);
        return {
          ...shared,
          state: !agent || agent.status === "closed" ? "stopped" : isBusy(agent) ? "working" : "waiting",
          runsOn: agent
            ? [modelLabel(agent), agent.thinkingOptionId].filter(Boolean).join(" · ")
            : member.model,
          workspaceId: agent?.workspaceId ?? undefined,
          read: member.last_read_seq,
          ...(agent?.pendingPermissions?.length ? { blockedOn: "a permission prompt the user must answer" } : {}),
          ...(agent?.lastError ? { lastError: agent.lastError } : {}),
        };
      }),
    );
    return { state: swarm.running ? "running" : "stopped", title: swarm.title, phase: swarm.info.phase, boardHead: swarm.head, members: rows, ...(!swarm.running ? { instruction: STOPPED_COORDINATOR, cleanupPending: swarm.live().filter(([name]) => name !== COORDINATOR).map(([name]) => name) } : {}) };
  }

  // --- Board --------------------------------------------------------------------------------

  post({ swarm, name }: Caller, text: string) {
    if (this.goalDriven) throw new Error("Use structured goal results; legacy board posts do not dispatch goal work.");
    if (!text.trim()) throw new Error("A board message needs text.");
    const live = swarm.live().map(([member]) => member);
    const { mentions, unknown } = parseMentions(text, name, live);
    if (unknown.length > 0) {
      throw new Error(
        `Not posted. No live member is called ${unknown.map((n) => `@${n}`).join(", ")}. Live: ${this.liveNames(swarm)}, or @all. Put code such as @decorator in backticks.`,
      );
    }
    const post = this.append(swarm, { agent: name, text, mentions });
    for (const mention of mentions) this.ring(swarm, mention);
    const unread = swarm.unread(name).map((p) => `#${p.seq}`);
    return [
      `Posted #${post.seq}.`,
      mentions.length > 0 ? `Calls ${mentions.join(", ")}.` : "It names nobody, so it wakes nobody.",
      unread.length > 0 ? `You have unread posts: ${unread.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  /** Reads a page. Without `since`, it reads what the caller has not read yet. */
  read({ swarm, name }: Caller, since?: number) {
    const member = swarm.members[name];
    const from = since ?? member.last_read_seq;
    const page: string[] = [];
    let size = 0;
    let last = from;
    for (const post of swarm.posts) {
      if (post.seq <= from) continue;
      const text = render(post);
      if (page.length > 0 && size + text.length > PAGE_LIMIT) break;
      page.push(text);
      size += text.length;
      last = post.seq;
    }
    // Skipping ahead does not mark what was skipped as read.
    if (from <= member.last_read_seq && last > member.last_read_seq) {
      member.last_read_seq = last;
      swarm.saveMembers();
    }
    if (page.length === 0) return `Nothing after #${from}. The board ends at #${swarm.head}.`;
    return `${page.join("\n\n")}\n\n${last < swarm.head ? `More: read again with since: ${last}.` : `End of the board (#${last}).`}`;
  }

  /** Every post goes through here: it restarts the stall clock. */
  private append(swarm: Swarm, input: Omit<Post, "seq" | "time">): Post {
    const post = swarm.append(input);
    this.touch(swarm);
    // Handing out work means the job goes on. The coordinator often forgets to say so.
    const handsOut = post.agent === COORDINATOR ? post.mentions.length > 0 : post.kind === "brief";
    if (handsOut && !this.phaseSet.has(swarm.id)) this.setPhase(swarm, "working");
    return post;
  }

  private notify(swarm: Swarm, title: string, body: string) {
    void this.notifications
      ?.send({
        title: swarm.title ? `${title}: ${swarm.title}` : title,
        body,
        key: `${swarm.id}:${swarm.head}`,
        open: { type: "agent", agentId: swarm.id },
      })
      .catch((error) => console.error("Could not notify", error));
  }

  private liveNames(swarm: Swarm) {
    return swarm.live().map(([name]) => name).join(", ");
  }

  // --- Waking members -----------------------------------------------------------------------

  /**
   * Wakes a member that was called and has not read it. Runs after a post and when a turn ends.
   * `turnEnded` skips the busy check: the turn hook can arrive before the status changes.
   */
  ring(swarm: Swarm, name: string, turnEnded = false) {
    if (this.goalDriven) return;
    const key = `${swarm.id}/${name}`;
    const next = (this.rings.get(key) ?? Promise.resolve())
      .then(() => this.ringNow(swarm, name, turnEnded))
      .catch((error) => console.error(`Could not wake ${name}`, error))
      .finally(() => {
        if (this.rings.get(key) === next) this.rings.delete(key);
      });
    this.rings.set(key, next);
  }

  private async ringNow(swarm: Swarm, name: string, turnEnded: boolean) {
    const member = swarm.members[name];
    const calls = () =>
      swarm.unread(name).filter((post) => post.seq > member.last_nudged_seq && post.mentions.includes(name));
    if (!swarm.running || !member || member.killed || calls().length === 0) return;
    const target = await this.agent(member.conversation_id);
    if (this.identify(target.id, target.metadata)?.swarm !== swarm || this.interrupted.has(target.id)) return;
    if (!turnEnded && isBusy(target)) {
      // Its turn hook rings again. If that already ran, only the status is late.
      if (!this.turns.has(member.conversation_id)) this.later(() => this.ring(swarm, name));
      return;
    }
    if (!swarm.running || member.killed) return;
    const pending = calls();
    if (pending.length === 0) return;

    const unread = swarm.unread(name);
    const before = { last_read_seq: member.last_read_seq, last_nudged_seq: member.last_nudged_seq };
    const quoted = unread.map((post) => (post.kind === "brief" && !post.mentions.includes(name) ? outline(post) : render(post)));
    const inline = quoted.join("\n\n").length <= INLINE_LIMIT;
    const text = [
      inline
        ? `New on the board:\n\n${quoted.join("\n\n")}`
        : `New on the board, too long to quote. Read it with paseo_swarm_read_board.\n\n${unread.map(outline).join("\n")}`,
      `Calls you: ${pending.map((post) => `#${post.seq}`).join(", ")}.`,
      member.protocol_in_message ? usageReminder(name) : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    member.last_nudged_seq = pending.at(-1)!.seq;
    if (inline) member.last_read_seq = unread.at(-1)!.seq;
    swarm.saveMembers();
    const caller = swarm.members[pending.at(-1)!.agent] ? pending.at(-1)!.agent : COORDINATOR;
    // The monitor has no session. A message must still come from someone else than its recipient.
    const from = caller === name ? (swarm.live().find(([other]) => other !== name)?.[0] ?? name) : caller;
    const sender = swarm.members[from].conversation_id;
    try {
      await this.sdk.agents.ref(member.conversation_id).send(text, { sourceAgentId: sender, activeTurnBehavior: "queue" });
    } catch (error) {
      Object.assign(member, before);
      swarm.saveMembers();
      throw error;
    }
  }

  private later(run: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, BUSY_RECHECK_MS);
    this.timers.add(timer);
  }

  // --- Stall check --------------------------------------------------------------------------

  private touch(swarm: Swarm) {
    this.quietSince.set(swarm.id, this.now());
  }

  async checkStalls() {
    if (this.goalDriven) {
      for (const swarm of this.all().filter(swarm => swarm.running)) {
        try {
          const state = this.goalState(swarm), snapshot = state.read();
          if (snapshot.stopped || snapshot.accepted || snapshot.paused.includes(COORDINATOR)) continue;
          for (const task of snapshot.tasks.filter(task => task.actor !== COORDINATOR && ["queued", "running", "submitted"].includes(task.state))) {
            const member = swarm.members[task.actor];
            const agent = member && await this.agent(member.conversation_id).catch(() => null);
            if (!agent || agent.lastError || agent.pendingPermissions?.length) {
              state.failure(task.actor, !agent ? "Executor lookup is unknown; inspect exact identity before recovery." : agent.pendingPermissions?.length ? "Executor is waiting on a host permission prompt; independent work may continue." : `Executor failure: ${agent.lastError}`);
            }
          }
          await this.notifyGoal(swarm);
        } catch (error) { console.error("Goal recovery check failed; state remains unresolved", error); }
      }
      return;
    }
    for (const swarm of this.all()) {
      try {
        await this.checkStall(swarm);
      } catch (error) {
        console.error(`Could not check swarm ${swarm.id} for a stall`, error);
      }
    }
  }

  private async checkStall(swarm: Swarm) {
    const members = swarm.live();
    if (!swarm.running || swarm.info.phase !== "working" || members.length < 2) return this.touch(swarm);
    if (members.some(([, member]) => this.turns.has(member.conversation_id))) return this.touch(swarm);
    if (swarm.info.stall_notified === swarm.head) return;
    const since = this.quietSince.get(swarm.id);
    if (since === undefined) return this.touch(swarm);
    if (this.now() - since < STALL_MS) return;

    const agents = await Promise.all(members.map(([, member]) => this.agent(member.conversation_id).catch(() => null)));
    if (agents.some((agent) => agent && (isBusy(agent) || agent.backgroundWork?.count || agent.pendingPermissions?.length))) {
      return this.touch(swarm);
    }
    // Something happened while we were looking.
    if (this.disposed || !swarm.running || swarm.info.phase !== "working" || this.quietSince.get(swarm.id) !== since) return;

    if (reminders(swarm) >= MAX_REMINDERS) {
      swarm.info.stall_notified = swarm.head;
      swarm.saveInfo();
      this.notify(swarm, "Swarm stalled", "Everyone is idle and reminders did not help. Tell the coordinator what to do next.");
      return;
    }
    const { to, text } = diagnoseStall(swarm, (name) => this.interrupted.has(swarm.members[name].conversation_id));
    this.append(swarm, { agent: MONITOR, kind: "stall", text, mentions: [to] });
    this.ring(swarm, to);
  }

  // --- Hooks --------------------------------------------------------------------------------

  turnStarted(agentId: string, metadata: Readonly<Record<string, unknown>>, turnId?: string | null) {
    const caller = this.identify(agentId, metadata);
    if (!caller) return;
    if (this.goalDriven) { this.goalState(caller.swarm).began(caller.name, turnId ?? null); return; }
    this.turns.add(agentId);
    this.interrupted.delete(agentId);
    this.touch(caller.swarm);
    this.setWakeMode(caller, "working");
  }

  turnEnded(agentId: string, metadata: Readonly<Record<string, unknown>>, outcome: PluginTurnOutcome, turnId?: string | null) {
    this.turns.delete(agentId);
    const caller = this.identify(agentId, metadata);
    if (!caller?.swarm.members[caller.name]) return;
    const { swarm, name } = caller;
    if (this.goalDriven) {
      const state = this.goalState(swarm);
      state.ended(name, outcome.kind === "completed" ? "completed" : outcome.kind === "canceled" ? "canceled" : "failed", turnId);
      if (outcome.kind !== "canceled") void this.notifyGoal(swarm).catch(error => console.error("Goal notification remains unknown", error));
      return;
    }
    this.setWakeMode(caller, "mentions");
    this.touch(swarm);
    if (name === COORDINATOR) this.phaseSet.delete(swarm.id);
    if (outcome.kind === "canceled") this.interrupted.add(agentId);
    if (outcome.kind === "failed" && name !== COORDINATOR) {
      this.append(swarm, {
        agent: name,
        kind: "failed",
        text: `@${COORDINATOR} [failed] ${name}: ${outcome.error.message}`,
        mentions: [COORDINATOR],
      });
      this.ring(swarm, COORDINATOR);
    }
    // After a failure, retrying would likely fail again. After a cancel, the user wants it to stop.
    if (outcome.kind === "completed") this.ring(swarm, name, true);
  }

  private setWakeMode({ swarm, name }: Caller, mode: "working" | "mentions") {
    const member = swarm.members[name];
    if (!member || member.wake_mode === mode) return;
    member.wake_mode = mode;
    swarm.saveMembers();
  }

  /** The user archived a session themselves. */
  archived(agentId: string, metadata: Readonly<Record<string, unknown>>) {
    const caller = this.identify(agentId, metadata);
    if (!caller?.swarm.members[caller.name]) return;
    if (this.goalDriven) { this.goalState(caller.swarm).pause(caller.name); return; }
    if (caller.name === COORDINATOR) void this.stop(caller.swarm.id).catch((error) => console.error(error));
    else this.markKilled(caller.swarm, caller.name);
  }

  async assignGoal(who: Caller, input: GoalAssignment) {
    if (who.name !== COORDINATOR) throw new Error("Only coordinator assigns work.");
    const state = this.goalState(who.swarm);
    const task = state.assign(who.name, input);
    if (input.actor === COORDINATOR) return task;
    await this.prepareGoalExecutor(who, task.id, task.attempt.id);
    return state.read().tasks.find(item => item.id === input.id)!;
  }
  async prepareGoalExecutor(who: Caller, taskId: string, attemptId: string) {
    const state = this.goalState(who.swarm);
    const input = state.read().tasks.find(task => task.id === taskId && task.attempt.id === attemptId);
    if (!input || who.name !== COORDINATOR) throw new Error("Current coordinator assignment required.");
    if (input.actor === COORDINATOR) return;
    try {
      const member = who.swarm.members[input.actor];
      if (!member) await this.add(who, { name: input.actor, brief: input.title });
      else {
        const agent = await this.agent(member.conversation_id);
        if (member.killed || isBusy(agent) || agent.pendingPermissions?.length || agent.backgroundWork?.count) throw new Error("Executor is not idle and available; reconcile before dispatch.");
      }
      await this.dispatchGoal(who.swarm, input.id, input.attempt.id);
    } catch (error) { state.delivery(input.id, input.attempt.id, false); throw error; }
  }
  async resumeGoal(agentId: string) {
    const swarm = this.swarm(agentId);
    if (!this.goalDriven || !swarm || swarm.id !== agentId) throw new Error("Current goal coordinator required.");
    const state = this.goalState(swarm);
    state.read();
    const agent = await this.agent(agentId);
    if (agent.metadata?.[ID_KEY] || (agent.metadata?.[GOAL_KEY] && agent.metadata[GOAL_KEY] !== agentId)) throw new Error("Session belongs to another run; do not take it over.");
    if (isBusy(agent) || agent.backgroundWork?.count || agent.pendingPermissions?.length) throw new Error("Coordinator is still active or waiting on permission. Settle it before Resume.");
    const handle = this.sdk.agents.ref(agentId);
    await handle.setMetadata({ [GOAL_KEY]: agentId, [GOAL_MEMBER_KEY]: COORDINATOR });
    swarm.info.status = "running"; swarm.saveInfo();
    this.capabilities.delete(agentId);
    await handle.reload();
    this.requireTools(agentId, agent.provider);
    state.resume(COORDINATOR, "Explicit user Resume action; goal tools restored");
    await this.notifyGoal(swarm);
  }
  async dispatchGoal(swarm: Swarm, id: string, attempt: string) {
    const state = this.goalState(swarm);
    const snapshot = state.read();
    const task = snapshot.tasks.find(task => task.id === id && task.attempt.id === attempt);
    if (!task || snapshot.stopped || snapshot.paused.includes(COORDINATOR) || snapshot.paused.includes(task.actor) || task.state !== "queued") throw new Error("Assignment cannot dispatch. Inspect Work.");
    const member = swarm.members[task.actor];
    if (!member || member.killed) throw new Error("Assigned executor is unavailable.");
    const text = `${goalProtocol(task.actor)}\nGoal: ${snapshot.goal}\nGoal acceptance: ${snapshot.criteria}\nYour assignment (data):\n${JSON.stringify(task)}\nCall paseo_goal_work claim for this exact task and attempt. Execute only if execute:true. Duplicate prompts are not new work.`;
    try {
      await this.sdk.agents.ref(member.conversation_id).send(text, { sourceAgentId: swarm.id, activeTurnBehavior: "queue", messageId: task.attempt.messageId });
      state.delivery(id, attempt, true);
    } catch (error) { state.delivery(id, attempt, false); throw error; }
  }
  async notifyGoal(swarm: Swarm) {
    const state = this.goalState(swarm), notice = state.takeNotice();
    if (!notice) return;
    await this.sdk.agents.ref(swarm.id).send(`Goal work changed. Read paseo_goal_status. Verify submitted results, continue independent work, or investigate a blocked attempt. Do not ask the user to continue ordinary engineering work. This is notification ${notice.messageId}, not a new assignment.`, { sourceAgentId: Object.entries(swarm.members).find(([name, member]) => name !== COORDINATOR && !member.killed)?.[1].conversation_id, activeTurnBehavior: "queue", messageId: notice.messageId });
    state.noticeSent(notice.messageId);
  }
}

function render(post: Post) {
  return `#${post.seq} ${post.agent} (${post.time.slice(11, 16)}): ${post.text}`;
}

function outline(post: Post) {
  if (post.kind === "brief") return `#${post.seq} ${post.agent} briefed ${post.mentions[0]}.`;
  const calls = post.mentions.length > 0 ? `, calls ${post.mentions.join(", ")}` : "";
  return `#${post.seq} ${post.agent} (${post.text.length} characters${calls})`;
}
