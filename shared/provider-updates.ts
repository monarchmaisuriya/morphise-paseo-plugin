import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const providerVersions = defineRpc({ name: "providers.versions.check", input: z.object({}), output: z.object({ checkedAt: z.string(), providers: z.array(z.object({ id: z.string(), installed: z.string().nullable(), latest: z.string().nullable(), state: z.enum(["current", "update", "unknown", "newer"]), note: z.string(), instruction: z.string() })) }) });
