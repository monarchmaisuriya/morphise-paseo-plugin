// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { z } from "zod";
import { AutofixEventSchema, HistoryActionSchema } from "./types";
export const TIMELINE_KIND = "autofix-event";
export const TIMELINE_VERSION = 1;
export const TimelineDataSchema = z.object({ event: AutofixEventSchema, action: HistoryActionSchema, summary: z.string(), prUrl: z.string() });
export type TimelineData = z.infer<typeof TimelineDataSchema>;
