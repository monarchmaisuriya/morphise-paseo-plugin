// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const AutofixSettingsSchema = z.object({
  pollIntervalSeconds: z.number().int().min(15).max(3600).default(60),
  triggers: z.object({ ci: z.boolean().default(true), changesRequested: z.boolean().default(true), reviewComments: z.boolean().default(true), issueComments: z.boolean().default(false), mergeConflicts: z.boolean().default(true) }).prefault({}),
  maxAttemptsPerSignature: z.number().int().min(1).max(10).default(3),
  replyToThreads: z.boolean().default(true), resolveThreads: z.boolean().default(true), reRequestReview: z.boolean().default(true),
  ignoreBotComments: z.boolean().default(false), notify: z.boolean().default(true), autoEnableOnPrDetected: z.boolean().default(false),
  customInstructions: z.string().max(8000).default(""),
});
export type AutofixSettings = z.infer<typeof AutofixSettingsSchema>;
export const autofixSettings = defineSettings({ id: "autofix", scope: "host", version: 1, schema: AutofixSettingsSchema });
export const DEFAULT_SETTINGS = AutofixSettingsSchema.parse({});
