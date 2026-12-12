// What an agent.open.before request says the session can take. Paseo 0.21 and later send `capabilities`;
// without it (older hosts) everything counts as available, as before.
export interface OpenCapabilities {
  readonly tools: boolean;
  readonly disabledTools: readonly string[];
  readonly appendSystemPrompt: boolean;
  readonly mcpServers: boolean;
}

/** The tools this session will actually receive: none when Paseo delivers no plugin tools, and none the provider's tool policy blocks. */
export function deliverableTools<Tool extends { name: string }>(capabilities: OpenCapabilities | undefined, tools: readonly Tool[]): Tool[] {
  if (capabilities?.tools === false) return [];
  const blocked = new Set(capabilities?.disabledTools ?? []);
  return tools.filter((tool) => !blocked.has(tool.name));
}

export const acceptsMcpServers = (capabilities: OpenCapabilities | undefined) => capabilities?.mcpServers !== false;

export const appliesSystemPrompt = (capabilities: OpenCapabilities | undefined) => capabilities?.appendSystemPrompt !== false;

/** Morphise's own tools that each provider's Paseo tool policy blocks, as seen on the latest open for that provider. */
export function createToolPolicyNote(ownTools: readonly string[]) {
  const own = new Set(ownTools);
  const blocked = new Map<string, string[]>();
  return {
    /** For `agent.open.before`: records what this open's policy blocks, replacing the provider's earlier entry. Never changes the request. */
    async hook({ request }: { request: { provider: string; capabilities?: OpenCapabilities } }): Promise<undefined> {
      if (!request.capabilities) return undefined;
      const names = [...new Set(request.capabilities.disabledTools.filter((name) => own.has(name)))].sort();
      if (names.length) blocked.set(request.provider, names);
      else blocked.delete(request.provider);
      return undefined;
    },
    read: () => ({ blocked: [...blocked].sort(([a], [b]) => a.localeCompare(b)).map(([provider, tools]) => ({ provider, tools })) }),
  };
}
