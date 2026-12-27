import { expect, it } from "vitest";
import { z } from "zod";
import { swarmTools } from "../../server/team/tools";
import { SwarmRuntime } from "../../server/team/runtime";
import { workerProtocol } from "../../server/team/protocol";
import { MORPHISE_AGENT_TOOLS } from "../../shared/tool-policy";
import { createAgentTools } from "../../server/auto-fix/tools";
import { createSwarmTool } from "../../server/swarm";
import { saveArtifactTool, listArtifactsTool, readArtifactTool } from "../../server/project-artifacts/tools";
import { renderTool } from "../../server/a2ui/render-tool";
import { createShowTool } from "../../server/show";
import { goalTools } from "../../server/team/goal-tools";

const manifest = (worker: boolean) => swarmTools(new SwarmRuntime(), worker).map(tool => ({
  name: tool.name, title: tool.title, description: tool.description, inputSchema: z.toJSONSchema(tool.input),
}));

it.each([false, true])("keeps shared definitions identical with worker first %s", workerFirst => {
  const definitions = new Map<string, unknown>();
  const bind = (worker: boolean) => {
    for (const tool of manifest(worker)) {
      if (definitions.has(tool.name)) expect(tool, `Conflicting Paseo tool definition: ${tool.name}`).toEqual(definitions.get(tool.name));
      definitions.set(tool.name, tool);
    }
  };
  bind(workerFirst);
  bind(!workerFirst);
  bind(workerFirst);
  bind(!workerFirst);
  expect([...definitions.keys()].sort()).toEqual(["paseo_swarm", "paseo_swarm_post_message", "paseo_swarm_read_board", "paseo_swarm_status"]);
});

it("gives workers a distinct status-only tool in their protocol and policy", () => {
  const [status] = swarmTools(new SwarmRuntime(), true);
  expect(status.name).toBe("paseo_swarm_status");
  expect(status.input.safeParse({ action: "status" }).success).toBe(true);
  expect(status.input.safeParse({ action: "add" }).success).toBe(false);
  expect(status.input.safeParse({ action: "kill" }).success).toBe(false);
  expect(status.input.safeParse({ action: "plan" }).success).toBe(false);
  expect(status.input.safeParse({ action: "stop" }).success).toBe(false);
  expect(workerProtocol("reader", "/synthetic/")).toContain("`paseo_swarm_status`");
  expect(MORPHISE_AGENT_TOOLS).toContain("paseo_swarm_status");
});

it("keeps factory-created and singleton Morphise contracts stable across sessions", () => {
  const definitions = new Map<string, unknown>();
  const tools = () => [
    ...swarmTools(new SwarmRuntime()), ...swarmTools(new SwarmRuntime(), true),
    ...goalTools(new SwarmRuntime(), false), ...goalTools(new SwarmRuntime(), true),
    ...createAgentTools({} as never), createSwarmTool({} as never),
    saveArtifactTool, listArtifactsTool, readArtifactTool, renderTool,
    createShowTool({ windows: {} as never, enabled: async () => true, log: () => {} }),
  ];
  for (const tool of [...tools(), ...tools()]) {
    const definition = { name: tool.name, description: tool.description, inputSchema: z.toJSONSchema(tool.input) };
    if (definitions.has(tool.name)) expect(definition, `Conflicting tool contract: ${tool.name}`).toEqual(definitions.get(tool.name));
    definitions.set(tool.name, definition);
  }
});
