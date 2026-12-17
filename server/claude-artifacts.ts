import type { PluginServerContext } from "@getpaseo/plugin/server";
import { CLAUDE_ARTIFACTS_ENV, claudeArtifactsSettings, isClaudeProvider } from "../shared/claude-artifacts";

type OpenRequest = { provider?: string; purpose?: string; env?: Record<string, string> };

/**
 * For `agent.open.before`: while the setting is on, a Claude agent starts with the claude.ai Artifacts tools. A value already set for
 * the agent (a provider's environment, another plugin) wins, "0" included. History reads start nothing, so they are left alone.
 */
export function createClaudeArtifactsHook(enabled: () => Promise<boolean>) {
  return async <Request extends OpenRequest>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (request.purpose === "history" || !isClaudeProvider(request.provider) || request.env?.[CLAUDE_ARTIFACTS_ENV] !== undefined) return undefined;
    const on = await enabled().catch((error: unknown) => (console.error("[morphise] Could not read the Claude Artifacts setting; the tools are not turned on", error), false));
    if (!on) return undefined;
    return { ...request, env: { ...request.env, [CLAUDE_ARTIFACTS_ENV]: "1" } };
  };
}

export function registerClaudeArtifactsServer(server: PluginServerContext) {
  const settings = server.registerSettings(claudeArtifactsSettings);
  const enabled = async () => { const state = await settings.read(); return state.status === "ready" && state.values.enabled; };
  return server.addHook("agent.open.before", createClaudeArtifactsHook(enabled) as never);
}
