// Ported from Project artifacts (wlecki/paseo-project-artifacts 2e577be, MIT, see NOTICE.md): server/permissions.ts
import type { PluginHookPayload, PluginServerContext } from "@getpaseo/plugin/server";
import { settings } from "./settings";
import { artifactTools } from "./tools";

type PermissionRequest = PluginHookPayload<"agent.permission.before">["request"];

/** Paseo delivers plugin tools through its own MCP server, registered under this name. */
const PASEO_SERVER = "paseo";
const TOOL_NAMES = new Set(artifactTools.map((tool) => tool.name));

/**
 * True only when Paseo itself identifies the request as one of this plugin's tools on its own MCP
 * server. Names, titles and descriptions are text another server can copy, so they never count.
 * Anything else stays pending for the user.
 */
export function isOwnToolRequest(request: PermissionRequest): boolean {
  return request.kind === "tool" && request.mcp?.server === PASEO_SERVER && TOOL_NAMES.has(request.mcp.tool);
}

/**
 * Approves permission prompts for artifacts_save, artifacts_list and artifacts_read when the
 * "Approve artifact tools without asking" setting is on. The tools limit what they read (the
 * agent's working directory or the temp dir) and where they write (the artifact store).
 */
export function registerPermissionHook(server: PluginServerContext): () => void {
  return server.addHook("agent.permission.before", async ({ request }) => (settings().autoApproveTools && isOwnToolRequest(request) ? { type: "allow" } : undefined));
}
