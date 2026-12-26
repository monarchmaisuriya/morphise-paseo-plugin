/**
 * Paseo SDK types, derived from the plugin SDK. Paseo compiles a gallery or Git install without its
 * npm dependencies, so even a type import from `@getpaseo/client` fails there.
 */
import type { PluginHandlerContext } from "@getpaseo/plugin/server";

export type PaseoApi = PluginHandlerContext["paseo"];
export type PaseoAgentHandle = ReturnType<PaseoApi["agents"]["ref"]>;
export type PaseoAgent = NonNullable<ReturnType<PaseoAgentHandle["current"]>>;
export type PaseoAgentTimelineHandle = PaseoAgentHandle["timeline"];
export type PaseoAgentCreateOptions = Parameters<PaseoApi["agents"]["create"]>[0];
export type PaseoAgentConfig = PaseoAgentCreateOptions["config"];
