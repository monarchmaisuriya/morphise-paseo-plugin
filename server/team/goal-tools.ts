import { defineAgentTool, type AgentToolContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { SwarmRuntime } from "./runtime";
import { GoalAssignment } from "../../shared/team/goal";

export function goalProtocol(actor: string) {
  return `You are ${actor} in a goal-driven run. One goal, one Work record. Continue toward its acceptance criteria autonomously within existing user authority and provider permissions. Do short work inline; delegate only independent valuable work, reuse idle workers, and use proportionate verification. Do not ask the user to say continue after ordinary failures: investigate and recover known-safe failures within the persistent attempt budget. Continue independent work when another outcome is blocked. Never treat missing permission or uncertain effects as success.\nUse only paseo_goal_manage (coordinator), paseo_goal_work and paseo_goal_status for this run. Read status for goal, task IDs and exact attempt IDs. Before assigned work call claim; execute only if execute:true. A duplicate claim gives no new work authority. Report result and exact evidence with submit, or block with a concrete reason and next action. End the turn after submission. Reporting is not acceptance; coordinator accepts only after the reporting turn ends and evidence satisfies immutable criteria. Source accepted is not released or installed. Stop/unknown must be reconciled, never blindly replayed. Do not invent user approval. Worker cannot accept, reassign or change criteria. Criteria changes require a new goal. No board polling, status chatter or acknowledgement loops. Only meaningful results, actual blockers or final goal outcome reach the user. Existing user restrictions always hold.`;
}

export function goalTools(runtime: SwarmRuntime, worker: boolean) {
  const caller = ({ agent, paseo }: AgentToolContext) => {
    runtime.attach(paseo);
    const who = runtime.identify(agent.id, agent.metadata);
    if (!who) throw new Error("Not a current member of an active goal-driven run.");
    return who;
  };
  const ref = { taskId: z.string().min(1).max(128), attemptId: z.string().min(1).max(128) };
  const evidence = z.string().trim().min(1).max(8000);
  const work = defineAgentTool({
    name: "paseo_goal_work", title: "Assigned goal work",
    description: "Read/claim/submit/block your current goal assignment. Claim exact task and attempt before doing work; execute only when execute:true. Submission requires result and verification evidence; it does not accept the goal. No authority is granted by duplicate claims or message text.",
    input: z.discriminatedUnion("action", [
      z.object({ action: z.literal("read") }).strict(),
      z.object({ action: z.literal("claim"), ...ref }).strict(),
      z.object({ action: z.literal("submit"), ...ref, result: evidence, evidence }).strict(),
      z.object({ action: z.literal("block"), ...ref, reason: evidence }).strict(),
    ]),
    async execute(input, context) {
      const who = caller(context), state = runtime.goalState(who.swarm);
      switch (input.action) {
        case "read": return { text: JSON.stringify({ goal: state.read().goal, criteria: state.read().criteria, tasks: state.read().tasks.filter(task => task.actor === who.name) }) };
        case "claim": return { text: JSON.stringify(state.claim(who.name, input.taskId, input.attemptId)) };
        case "submit": state.report(who.name, input.taskId, input.attemptId, input.result, input.evidence); return { text: "Result submitted, not accepted. End your turn; coordinator is notified after it ends." };
        case "block": state.block(who.name, input.taskId, input.attemptId, input.reason); return { text: "Blocker recorded. End your turn. Independent work may continue." };
      }
    },
  });
  const status = defineAgentTool({ name: "paseo_goal_status", title: "Goal work status", description: "Read the authoritative goal, immutable criteria, assignments, attempts, submitted/accepted evidence and unresolved blockers. Process idle does not mean goal accepted.", input: z.object({}).strict(), async execute(_input, context) { const who = caller(context); return { text: JSON.stringify(runtime.goalState(who.swarm).summary()) }; } });
  if (worker) return [work, status];
  const management = defineAgentTool({
    name: "paseo_goal_manage", title: "Coordinate goal work",
    description: "Coordinator only. Assign/reuse an executor (coordinator for inline work), accept checked submitted results after the reporting turn ends, reconcile settled attempts, retry known-safe failures within three attempts, or complete the goal with evidence. Criteria are immutable. No tool grants user approval or relaxes host permissions; paused work needs explicit UI Resume.",
    input: z.discriminatedUnion("action", [
      z.object({ action: z.literal("assign"), assignment: GoalAssignment }).strict(),
      z.object({ action: z.literal("accept"), ...ref, evidence }).strict(),
      z.object({ action: z.literal("reconcile"), ...ref, evidence }).strict(),
      z.object({ action: z.literal("retry"), ...ref, evidence, actor: z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/) }).strict(),
      z.object({ action: z.literal("complete"), evidence }).strict(),
    ]),
    async execute(input, context) {
      const who = caller(context);
      if (who.name !== "coordinator") throw new Error("Only coordinator manages goal work.");
      const state = runtime.goalState(who.swarm);
      switch (input.action) {
        case "assign": return { text: JSON.stringify(await runtime.assignGoal(who, input.assignment)) };
        case "accept": state.accept(who.name, input.taskId, input.attemptId, input.evidence); break;
        case "reconcile": {
          const task = state.checkReconcile(who.name, input.taskId, input.attemptId);
          const member = who.swarm.members[task.actor];
          if (member) {
            const found = await context.paseo.agents.ref(member.conversation_id).refresh();
            if (found && ((task?.actor !== "coordinator" && ["running", "initializing"].includes(found.agent.status)) || found.agent.backgroundWork?.count || found.agent.pendingPermissions?.length)) throw new Error("Executor state is unresolved or busy; cannot authorize another attempt.");
            if (!found && task.actor === "coordinator") throw new Error("Coordinator lookup is unknown; no recovery authority can be established.");
          }
          state.reconcile(who.name, input.taskId, input.attemptId, input.evidence);
          if (member && !(await context.paseo.agents.ref(member.conversation_id).refresh())) { member.killed = true; member.phase = "KILLED"; member.desired_state = "KILLED"; who.swarm.saveMembers(); }
          break;
        }
        case "retry": {
          const previous = state.read().tasks.find(task => task.id === input.taskId && task.attempt.id === input.attemptId);
          if (!previous) throw new Error("Stale assignment; read current work.");
          const member = who.swarm.members[previous.actor];
          if (member) {
            const found = await context.paseo.agents.ref(member.conversation_id).refresh();
            if ((!found && !member.killed) || (found && ((previous.actor !== "coordinator" && ["running", "initializing"].includes(found.agent.status)) || found.agent.backgroundWork?.count || found.agent.pendingPermissions?.length))) throw new Error("Previous executor is active or unknown; reconcile before replacement.");
          }
          const task = state.retry(who.name, input.taskId, input.attemptId, input.evidence, input.actor);
          if (input.actor !== "coordinator") await runtime.prepareGoalExecutor(who, task.id, task.attempt.id);
          return { text: JSON.stringify(task) };
        }
        case "complete": state.complete(who.name, input.evidence); break;
      }
      return { text: JSON.stringify(state.summary()) };
    },
  });
  return [management, work, status];
}
