import { type AgentToolContext, type AgentToolDefinition, defineAgentTool } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { Caller, SwarmRuntime } from "./runtime";
import { COORDINATOR } from "./store";
import { STOPPED_COORDINATOR } from "./protocol";
import { SWARM_MANAGE_TOOL, SWARM_STATUS_TOOL, SWARM_POST_TOOL, SWARM_READ_TOOL } from "../../shared/team/tool-names";

const need = <T>(value: T | undefined, field: string, action: string): T => {
  if (value === undefined || value === "") throw new Error(`${action} needs ${field}.`);
  return value;
};

export function swarmTools(runtime: SwarmRuntime, worker = false): AgentToolDefinition[] {
  const caller = ({ agent, paseo }: AgentToolContext): Caller => {
    runtime.attach(paseo);
    const found = runtime.identify(agent.id, agent.metadata);
    if (!found) throw new Error("You are not in a running swarm. It was stopped, or you were removed from it.");
    return found;
  };
  const json = (value: unknown) => ({ text: JSON.stringify(value, null, 1) });

  return [
    worker ? defineAgentTool({
      name: SWARM_STATUS_TOOL,
      title: "Team status",
      description: "List team members, activity and the current plan phase.",
      input: z.object({ action: z.literal("status") }),
      async execute(_input, context) {
        return json(await runtime.status(caller(context)));
      },
    }) : defineAgentTool({
      name: SWARM_MANAGE_TOOL,
      title: "Swarm",
      description:
        "Manage this Paseo swarm. Read status before each new request to check whether the coordinator role still applies. A stopped result ends only Morphise's coordinator/delegation restriction; ordinary work follows the user's request and existing permissions. add: start a worker from name and brief. status: swarm lifecycle and every member's state, model, and agentId, including this coordinator's stopped swarm. kill: remove one worker for good. plan: set the title, phase, and plan shown to the user (coordinator only). stop: end the swarm and archive every worker (coordinator only).",
      input: z.object({
        action: z.enum(["add", "status", "kill", "plan", "stop"]),
        name: z.string().optional().describe("add, kill: the worker's name. Short, lowercase, named for its job."),
        brief: z.string().optional().describe("add: everything the worker needs. It has seen nothing else. Public on the board."),
        model: z.string().optional().describe("add: provider/model. Leave out to use the coordinator's model."),
        thinking: z.string().optional().describe("add: thinking option ID. Leave out to match the coordinator."),
        mode: z.string().optional().describe("add: leave out to inherit your permission mode."),
        workspaceId: z.string().optional().describe("add: only the current workspace is allowed. Leave out to inherit it."),
        title: z.string().optional().describe("plan: the swarm's name."),
        phase: z
          .enum(["working", "waiting_user", "done"])
          .optional()
          .describe("plan: waiting_user before you ask the user something, done when the job is finished, working when it resumes."),
        goal: z.object({ title: z.string(), line: z.string().optional() }).optional().describe("plan: title of 4 to 8 words, line of at most 12."),
        tasks: z.record(z.string(), z.string()).optional().describe("plan: worker name to its piece in a few words."),
        threads: z
          .array(z.object({ id: z.string(), title: z.string(), goal: z.string().optional(), tasks: z.array(z.string()) }))
          .optional()
          .describe("plan: 1 to 6 groups by outcome. tasks lists worker names; every worker sits in one."),
      }),
      async execute(input, context) {
        if (input.action === "status") {
          runtime.attach(context.paseo);
          const stopped = runtime.stoppedCoordinator(context.agent.id, context.agent.metadata);
          if (stopped) return json(await runtime.status(stopped));
        }
        const who = caller(context);
        switch (input.action) {
          case "add":
            return json(
              await runtime.add(who, {
                ...input,
                name: need(input.name, "name", "add"),
                brief: need(input.brief, "brief", "add"),
              }),
            );
          case "status":
            return json(await runtime.status(who));
          case "kill": {
            const name = need(input.name, "name", "kill");
            await runtime.kill(who, name);
            return { text: `${name} is gone. Its workspace and files are still there.` };
          }
          case "plan":
            runtime.setPlan(who, input);
            return { text: "Saved." };
          case "stop": {
            if (who.name !== COORDINATOR) throw new Error("Only the coordinator can stop the swarm.");
            const archived = await runtime.stop(who.swarm.id);
            return { text: `${STOPPED_COORDINATOR} Archived: ${archived.join(", ") || "nobody"}. The board and all files are kept.` };
          }
        }
      },
    }),
    defineAgentTool({
      name: SWARM_POST_TOOL,
      title: "Post to the swarm board",
      description:
        "Post to this Paseo swarm's board, tagged with your name. @name wakes that member and costs it a turn; @all wakes everyone. A post that names nobody wakes nobody.",
      input: z.object({ text: z.string().trim().min(1) }),
      async execute({ text }, context) {
        return { text: runtime.post(caller(context), text) };
      },
    }),
    defineAgentTool({
      name: SWARM_READ_TOOL,
      title: "Read the swarm board",
      description:
        "Read this Paseo swarm's board, oldest first. Without since you get what you have not read yet. since: 0 reads from the beginning.",
      input: z.object({ since: z.number().int().min(0).optional().describe("Return posts after this #seq.") }),
      async execute({ since }, context) {
        return { text: runtime.read(caller(context), since) };
      },
    }),
  ];
}
