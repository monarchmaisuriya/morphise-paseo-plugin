import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { afterEach, expect, it } from "vitest";
import { z } from "zod";
import { swarmTools } from "../../server/team/tools";
import { SwarmRuntime } from "../../server/team/runtime";
import { goalTools } from "../../server/team/goal-tools";

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });

it.skipIf(!process.env.MORPHISE_OPENCODE_BRIDGE).each([false, true])("binds real bridge contracts in both orders and across reload, worker first %s", async workerFirst => {
  const definitions = (worker: boolean) => swarmTools(new SwarmRuntime(), worker).map(tool => ({ name: tool.name, description: tool.description, inputSchema: z.toJSONSchema(tool.input) }));
  const coordinator = definitions(false), worker = definitions(true);
  const goalDefinitions = (worker: boolean) => goalTools(new SwarmRuntime(), worker).map(tool => ({ name: tool.name, description: tool.description, inputSchema: z.toJSONSchema(tool.input) }));
  const manifests = new Map([["lead", coordinator], ["worker", worker]]);
  const server = createServer((request, response) => {
    const url = new URL(request.url!, "http://localhost");
    const id = url.searchParams.get("sessionID") ?? url.pathname.split("/")[4];
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(url.pathname.endsWith("/tools") ? { tools: manifests.get(id) } : { tools: manifests.get(id)?.map(tool => tool.name) ?? [] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const registrations = new Map<string, unknown>();
  let methods: any;
  const hooks = new Map<string, (input: any) => Promise<void>>();
  const context = {
    location: { directory: `/synthetic/swarm-${randomUUID()}` }, options: {},
    tool: { transform: async (edit: any) => {
      const names: string[] = [];
      edit({ add: (tool: any) => { names.push(tool.name); registrations.set(tool.name, tool); } });
      return { dispose: async () => { names.forEach(name => registrations.delete(name)); } };
    } },
    session: { hook: async (name: string, hook: any) => { hooks.set(name, hook); return { dispose: async () => { hooks.delete(name); } }; }, get: async () => ({}) },
    rpc: { register: async (_contract: unknown, handlers: unknown) => { methods = handlers; return { dispose: async () => {} }; } },
  };
  const imported = await import(/* @vite-ignore */ pathToFileURL(process.env.MORPHISE_OPENCODE_BRIDGE!).href);
  let dispose = await imported.default.setup(context);
  cleanups.push(async () => dispose());
  const binding = (sessionID: string) => ({ sessionID, baseUrl, token: "synthetic-test-token" });
  await methods.bind(binding(workerFirst ? "worker" : "lead"));
  await methods.bind(binding(workerFirst ? "lead" : "worker"));
  await methods.bind(binding("worker"));
  manifests.set("goal-lead", goalDefinitions(false));
  manifests.set("goal-worker", goalDefinitions(true));
  await methods.bind(binding("goal-lead"));
  await methods.bind(binding("goal-worker"));
  expect(registrations.has("paseo_paseo_goal_manage")).toBe(true);
  const goalContext = { sessionID: "goal-worker", tools: Object.fromEntries(registrations), system: [] };
  await hooks.get("context")!(goalContext);
  expect(goalContext.tools).not.toHaveProperty("paseo_paseo_goal_manage");
  expect(goalContext.tools).toHaveProperty("paseo_paseo_goal_work");
  await methods.unbind(binding("goal-worker"));
  await methods.unbind(binding("goal-lead"));
  expect(registrations.has("paseo_paseo_swarm_status")).toBe(true);
  expect(registrations.has("paseo_paseo_swarm")).toBe(true);
  const workerContext = { sessionID: "worker", tools: Object.fromEntries(registrations), system: [] };
  await hooks.get("context")!(workerContext);
  expect(workerContext.tools).not.toHaveProperty("paseo_paseo_swarm");
  expect(workerContext.tools).toHaveProperty("paseo_paseo_swarm_status");
  await dispose();
  dispose = await imported.default.setup(context);
  await methods.bind(binding("lead"));
  await methods.bind(binding("worker"));
  await methods.unbind(binding("worker"));
  expect(registrations.has("paseo_paseo_swarm")).toBe(true);
  await methods.unbind(binding("lead"));
  expect(registrations.has("paseo_paseo_swarm")).toBe(false);
  expect(registrations.has("paseo_paseo_swarm_status")).toBe(false);
  // An old status-only worker must release its active binding before management can take the old name.
  manifests.set("worker", worker.map(tool => tool.name === "paseo_swarm_status" ? { ...tool, name: "paseo_swarm" } : tool));
  manifests.set("other", []);
  await methods.bind(binding("other"));
  await methods.bind(binding("worker"));
  await dispose();
  dispose = await imported.default.setup(context);
  await expect(methods.bind(binding("lead"))).rejects.toThrow("Conflicting Paseo tool definition: paseo_swarm");
  await methods.unbind(binding("worker"));
  manifests.set("worker", worker);
  await methods.bind(binding("worker"));
  await methods.bind(binding("lead"));
  await methods.unbind(binding("lead"));
  await methods.unbind(binding("worker"));
  await methods.unbind(binding("other"));
});
