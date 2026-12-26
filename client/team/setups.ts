import type { PluginComposer, PluginPaseoApi } from "@getpaseo/plugin/client";

const MAX_CHOICES = 8;

/** Derived, because an installed plugin cannot resolve types from `@getpaseo/client`. See server/sdk.ts. */
type PaseoAgent = NonNullable<ReturnType<ReturnType<PluginPaseoApi["agents"]["ref"]>["current"]>>;

/** What a new session runs on. */
export type Setup = Pick<PluginComposer["agent"], "provider" | "model" | "mode" | "thinking">;

/** Newest first, one entry per distinct setup. */
export function recentSetups(agents: readonly PaseoAgent[], first: Setup | null): Setup[] {
  const own = [...agents]
    .sort((a, b) => (b.lastUserMessageAt ?? b.createdAt).localeCompare(a.lastUserMessageAt ?? a.createdAt))
    .map((agent) => ({
      provider: agent.provider,
      model: agent.model,
      mode: agent.currentModeId,
      thinking: agent.thinkingOptionId ?? null,
    }));
  const unique = new Map<string, Setup>();
  for (const setup of first ? [first, ...own] : own) {
    const { provider, model, mode, thinking } = setup;
    const id = JSON.stringify([provider, model, mode, thinking]);
    if (!unique.has(id)) unique.set(id, { provider, model, mode, thinking });
  }
  return [...unique.values()].slice(0, MAX_CHOICES);
}
