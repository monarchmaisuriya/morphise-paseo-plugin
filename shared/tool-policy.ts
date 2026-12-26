// Morphise's agent tools that a provider's Paseo tool policy blocks, as the daemon saw on the latest open for that provider.
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const MORPHISE_AGENT_TOOLS = ["show_in_paseo", "swarm_propose", "paseo_swarm", "paseo_swarm_post_message", "paseo_swarm_read_board", "autofix_status", "autofix_enable", "autofix_disable"] as const;

const blockedTools = z.object({ blocked: z.array(z.object({ provider: z.string(), tools: z.array(z.string()) })) });

export const toolPolicyRead = defineRpc({ name: "tool-policy.read", input: z.object({}), output: blockedTools });

/** One line per provider, "Blocked by tool policy for <provider>: <tools>". */
export const toolPolicyLines = ({ blocked }: z.output<typeof blockedTools>) => blocked.map(({ provider, tools }) => `Blocked by tool policy for ${provider}: ${tools.join(", ")}`);
