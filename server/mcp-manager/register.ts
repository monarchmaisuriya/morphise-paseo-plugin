import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext, PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { deleteMcp, listMcps, listMcpProviders, saveMcp, type McpProvider, type McpServer } from "../../shared/mcp-manager";
import { createMcpStore } from "./store";
import { createMcpInventory } from "./inventory";
import { readMcpInventory } from "../../shared/mcp-inventory";

export function mcpInjection(servers: readonly McpServer[], request: { provider: string; purpose: string; background: boolean }): PluginSessionOpenRequest["mcpServers"] {
  const selected: PluginSessionOpenRequest["mcpServers"] = {};
  if (request.purpose !== "interactive" || request.background) return selected;
  for (const entry of servers) {
    if (!entry.enabled || !entry.providers.includes(request.provider)) continue;
    selected[entry.name] = entry.transport === "stdio"
      ? { type: "stdio", command: entry.command, args: entry.args, env: entry.env }
      : { type: entry.transport, url: entry.url, headers: entry.headers };
  }
  return selected;
}

// The public provider catalog has no MCP capability flag. Unknown/custom providers remain
// selectable explicitly; the host performs the authoritative compatibility check on open.
export function mcpProviderSupport(provider: string): McpProvider["support"] {
  return ["claude", "codex", "copilot", "opencode", "omp"].includes(provider) ? "supported" : "unknown";
}

type ManagerStore = Pick<ReturnType<typeof createMcpStore>, "list" | "save" | "remove" | "definitions"> & Partial<Pick<ReturnType<typeof createMcpStore>, "inventory">>;

export function registerMcpManagerServer(server: PluginServerContext, store: ManagerStore = createMcpStore(join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "mcp"))) {
  const inventory = createMcpInventory({ managed: () => {
    if (!store.inventory) throw new Error("Read-only managed inventory is unavailable.");
    return store.inventory();
  } });
  server.handle(readMcpInventory, (_input, { paseo }) => inventory(paseo));
  server.handle(listMcps, () => store.list());
  server.handle(saveMcp, async (input, { paseo }) => {
    if (input.enabled) {
      const snapshot = await paseo.providers.snapshot();
      if (input.providers.some((id) => !snapshot.entries.some((entry) => entry.provider === id))) throw new Error("A selected provider is unavailable. Refresh providers before enabling this server.");
    }
    return store.save(input);
  });
  server.handle(deleteMcp, (input) => store.remove(input));
  server.handle(listMcpProviders, async (_input, { paseo }) => {
    const snapshot = await paseo.providers.snapshot();
    return snapshot.entries.map((entry) => ({ id: entry.provider, label: entry.label ?? entry.provider, available: entry.enabled && entry.status === "ready", support: mcpProviderSupport(entry.provider) }));
  });
  return server.addHook("agent.open.before", async ({ request }) => {
    if (request.purpose !== "interactive" || request.background) return;
    const definitions = await store.definitions();
    const selected = mcpInjection(definitions, request);
    if (!Object.keys(selected).length) return;
    for (const name of Object.keys(selected)) if (Object.hasOwn(request.mcpServers, name)) throw new Error("An MCP server name conflicts with another Morphise feature. Rename the managed server.");
    return { ...request, mcpServers: { ...request.mcpServers, ...selected } };
  });
}
