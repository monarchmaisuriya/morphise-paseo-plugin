import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext, PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { deleteLegacyMcp, deleteMcpConfig, moveLegacyMcps, readMcpStatus, signInMcp, readMcpConfig, saveMcpConfig, toggleMcpConfig } from "../../shared/mcp-config";
import type { McpServer } from "../../shared/mcp-manager";
import { createMcpStore } from "./store";
import { ConfigError } from "./codecs";
import { createNativeConfig, type LegacyStore } from "./native-config";
import { acceptsMcpServers } from "../open-capabilities";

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

export function registerMcpManagerServer(server: PluginServerContext, store: LegacyStore = createMcpStore(join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "mcp")), backupDirectory = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "mcp-backups")) {
  const config = createNativeConfig({ store, backupDirectory });
  // Only messages written for the screen reach the client; file system errors can carry paths and contents.
  const safe = <T>(action: () => Promise<T>) => action().catch((error: unknown) => {
    throw error instanceof ConfigError ? error : new Error("The configuration file could not be updated. Refresh and try again.");
  });
  server.handle(readMcpConfig, (_input, { paseo }) => safe(() => config.list(paseo)));
  server.handle(saveMcpConfig, (input, { paseo }) => safe(() => config.save(paseo, input)));
  server.handle(deleteMcpConfig, (input, { paseo }) => safe(() => config.remove(paseo, input)));
  server.handle(toggleMcpConfig, (input, { paseo }) => safe(() => config.toggle(paseo, input)));
  server.handle(moveLegacyMcps, (input, { paseo }) => safe(() => config.move(paseo, input)));
  server.handle(readMcpStatus, (input, { paseo }) => safe(() => config.status(paseo, input)));
  server.handle(signInMcp, (input, { paseo }) => safe(() => config.signIn(paseo, input)));
  server.handle(deleteLegacyMcp, (input) => safe(() => config.deleteLegacy(input)));
  // Scaffold: servers saved by Morphise 0.137-0.138 keep reaching chats until they are moved into provider files.
  // Remove this hook and store.ts once the maintainer host shows no earlier Morphise servers.
  const stopHook = server.addHook("agent.open.before", async ({ request }) => {
    if (request.purpose !== "interactive" || request.background || !acceptsMcpServers(request.capabilities)) return;
    const definitions = await store.definitions();
    const selected = mcpInjection(definitions, request);
    if (!Object.keys(selected).length) return;
    for (const name of Object.keys(selected)) if (Object.hasOwn(request.mcpServers, name)) throw new Error("An MCP server name conflicts with another Morphise feature. Rename the managed server.");
    return { ...request, mcpServers: { ...request.mcpServers, ...selected } };
  });
  return () => { stopHook(); config.stop(); };
}
