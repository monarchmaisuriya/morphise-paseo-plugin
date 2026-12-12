import type { PluginServerContext } from "@getpaseo/plugin/server";
import { BROWSER_CHECK_PROMPT, browserCheckSettings } from "../shared/workspace-browser";
import { appliesSystemPrompt, type OpenCapabilities } from "./open-capabilities";

type OpenRequest = { purpose?: string; background?: boolean; labels?: Readonly<Record<string, string>>; metadata?: Readonly<Record<string, unknown>>; appendSystemPrompt?: string[]; capabilities?: OpenCapabilities };

/**
 * For `agent.open.before`: while the setting is on, an agent you talk to is asked to check interface changes in the workspace browser.
 * History reads, sub-agents, background helpers and Morphise's title helper are left alone.
 */
export function createBrowserCheckHook(enabled: () => Promise<boolean>) {
  return async <Request extends OpenRequest>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (request.purpose === "history" || !appliesSystemPrompt(request.capabilities) || request.background === true || request.labels?.["paseo.parent-agent-id"] || request.metadata?.["morphise.titleHelper"] === true) return undefined;
    const on = await enabled().catch((error: unknown) => (console.error("[morphise] Could not read the workspace browser setting; no browser instruction added", error), false));
    if (!on) return undefined;
    return { ...request, appendSystemPrompt: [...(request.appendSystemPrompt ?? []), BROWSER_CHECK_PROMPT] };
  };
}

export function registerWorkspaceBrowserServer(server: PluginServerContext) {
  const settings = server.registerSettings(browserCheckSettings);
  const enabled = async () => { const state = await settings.read(); return state.status === "ready" && state.values.askAgentsToCheck; };
  return server.addHook("agent.open.before", createBrowserCheckHook(enabled) as never);
}
