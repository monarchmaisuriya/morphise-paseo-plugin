// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { PrRefSchema, PrUrlSchema, WatchStateSchema } from "./types";

const agentInput = z.object({ agentId: z.string().min(1) }).strict();
export const statusRpc = defineRpc({ name: "autofix.status", input: agentInput, output: WatchStateSchema.nullable() });
export const findPrRpc = defineRpc({ name: "autofix.find-pr", input: agentInput, output: PrRefSchema.nullable() });
export const enableRpc = defineRpc({ name: "autofix.enable", input: agentInput.extend({ prUrl: PrUrlSchema.optional() }), output: WatchStateSchema });
export const disableRpc = defineRpc({ name: "autofix.disable", input: agentInput, output: WatchStateSchema.nullable() });
export const checkNowRpc = defineRpc({ name: "autofix.check-now", input: agentInput, output: WatchStateSchema });
export const listRpc = defineRpc({ name: "autofix.list", input: z.object({}), output: z.array(WatchStateSchema) });
export const changesSubscription = defineSubscription({ name: "autofix.changes", input: z.object({ agentId: z.string().min(1).optional() }), event: WatchStateSchema });
