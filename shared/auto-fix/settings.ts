// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Only automatic PR detection is a choice; how Auto-fix watches and what it asks the agent to do are fixed: every 60
// seconds, 3 attempts per problem, on failing CI, requested changes, review comments and merge conflicts (not PR
// conversation comments), replying in and resolving threads, re-requesting review, reading bot comments, and notifying.
const AUTOFIX_BEHAVIOUR = {
  pollIntervalSeconds: 60,
  triggers: { ci: true, changesRequested: true, reviewComments: true, issueComments: false, mergeConflicts: true },
  maxAttemptsPerSignature: 3,
  replyToThreads: true, resolveThreads: true, reRequestReview: true,
  ignoreBotComments: false, notify: true,
  customInstructions: "",
};
export const AutofixSettingsSchema = z.object({
  autoEnableOnPrDetected: z.boolean().default(false),
}).transform((stored) => ({ ...AUTOFIX_BEHAVIOUR, triggers: { ...AUTOFIX_BEHAVIOUR.triggers }, ...stored }));
export type AutofixSettings = z.output<typeof AutofixSettingsSchema>;
export const autofixSettings = defineSettings({ id: "autofix", scope: "host", version: 1, schema: AutofixSettingsSchema });
export const DEFAULT_SETTINGS = AutofixSettingsSchema.parse({});
