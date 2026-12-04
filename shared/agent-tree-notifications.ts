import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * Agent tree notifications (credits in NOTICE.md). Off by default: it replaces Paseo's built-in "Agent finished"
 * notification, which should be turned off when this is on, or a finished agent is announced twice.
 */
export const agentTreeNotificationSettings = defineSettings({ id: "agent-tree-notifications", scope: "host", version: 1, schema: z.object({ enabled: z.boolean().default(false) }) });
