import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const providerVersions = defineRpc({ name: "providers.versions.check", input: z.object({}), output: z.object({ checkedAt: z.string(), providers: z.array(z.object({ id: z.string(), installed: z.string().nullable(), latest: z.string().nullable(), state: z.enum(["current", "update", "unknown", "newer"]), note: z.string(), instruction: z.string() })) }) });
export const providerUpdateSettings = defineSettings({ id: "provider-updates", scope: "host", version: 1, schema: z.object({ daily: z.boolean().default(false) }) });
export const lastProviderCheck = defineRpc({ name: "providers.versions.last", input: z.object({}), output: z.object({ attemptedAt: z.number().nullable(), result: z.string().nullable() }) });
