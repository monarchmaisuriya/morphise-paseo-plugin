import type { PaseoAgent, PaseoApi } from "./sdk";

const AUTO_ACCEPT = "auto_accept";

export interface LaunchInput {
  /** Supplies the default provider, model, and thinking level. */
  coordinator: PaseoAgent;
  /** Supplies the permissions: a worker never gets more than the agent that adds it. */
  caller: PaseoAgent;
  mixedProviders: boolean;
  model?: string;
  thinking?: string;
  mode?: string;
}

/** Resolves what a worker runs on. Never branches on a provider name. */
export async function resolveLaunch(paseo: PaseoApi, input: LaunchInput) {
  const { coordinator, caller } = input;
  const { entries } = await paseo.providers.waitForReady({ cwd: caller.cwd });
  const entryOf = (id: string) => entries.find((entry) => entry.provider === id);

  // `provider/model`, or a bare model of the coordinator's provider. Model IDs may contain slashes.
  let provider = coordinator.provider as string;
  let model = coordinator.model ?? undefined;
  if (input.model) {
    const [head, ...rest] = input.model.split("/");
    if (rest.length > 0 && entryOf(head)) [provider, model] = [head, rest.join("/")];
    else model = input.model;
  }
  if (provider !== caller.provider && !input.mixedProviders) throw new Error("Mixed providers are disabled in Swarm Team settings.");
  const target = entryOf(provider);
  if (!target || target.status !== "ready") throw new Error(`Provider ${provider} is not available.`);

  const sameModel = provider === coordinator.provider && model === (coordinator.model ?? undefined);
  const thinking = input.thinking ?? (sameModel ? (coordinator.thinkingOptionId ?? undefined) : undefined);

  const callerModes = entryOf(caller.provider)?.modes ?? [];
  const unattended =
    caller.options?.[AUTO_ACCEPT] === true ||
    callerModes.some((mode) => mode.id === caller.currentModeId && mode.isUnattended);

  let modeId: string | undefined;
  let options: Record<string, unknown> | undefined;
  if (provider === caller.provider) {
    modeId = caller.currentModeId ?? undefined;
    options = caller.options ?? undefined;
  } else if (unattended) {
    modeId = target.modes?.find((mode) => mode.isUnattended)?.id;
    if (!modeId) {
      const { controls } = await paseo.providers.listControls({
        provider: model ? `${provider}/${model}` : provider,
        cwd: caller.cwd,
      });
      if (controls?.some((control) => control.key === AUTO_ACCEPT)) options = { [AUTO_ACCEPT]: true };
    }
  } else {
    modeId = target.modes?.find((mode) => mode.isUnattended === false && mode.id !== "plan")?.id;
    if (!modeId || caller.currentModeId === "plan") {
      throw new Error("Cannot preserve permission prompts on this provider. Keep the coordinator's provider.");
    }
  }

  if (input.mode !== undefined && input.mode !== modeId) {
    throw new Error("You cannot choose a worker's permission mode. Leave mode out.");
  }

  return {
    label: `${provider}${model ? `/${model}` : ""}`,
    thinking,
    config: {
      provider: model ? `${provider}/${model}` : provider,
      ...(modeId ? { modeId } : {}),
      ...(thinking ? { thinkingOptionId: thinking } : {}),
      ...(options && Object.keys(options).length > 0 ? { options } : {}),
    },
  };
}
