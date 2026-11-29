import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const remoteItemSchema = z.object({ service: z.enum(["github", "jira"]), kind: z.enum(["pr", "issue", "jira"]), title: z.string().max(500), url: z.string().url().max(2000), repo: z.string().max(140).default(""), number: z.number().int().nonnegative().default(0), key: z.string().max(40).default("") });
export type RemoteItem = z.output<typeof remoteItemSchema>;
export const taskCriteriaSchema = z.object({ source: z.enum(["tasks", "github", "jira"]), text: z.string().max(200).default(""), githubKind: z.enum(["pr", "issue", "projects"]).default("pr"), githubState: z.enum(["open", "closed"]).default("open"), jiraTab: z.enum(["assigned", "reported", "open", "done"]).default("assigned"), sprint: z.boolean().default(false) });
export type TaskCriteria = z.output<typeof taskCriteriaSchema>;
export const taskViewsSettings = defineSettings({ id: "task-views", scope: "device", version: 1, schema: z.object({
  filters: z.array(z.object({ id: z.string().max(80), scope: z.string().max(500), name: z.string().trim().min(1).max(80), criteria: taskCriteriaSchema })).max(50).default([]),
  favourites: z.array(z.object({ scope: z.string().max(500), item: remoteItemSchema })).max(200).default([]),
}) });

export const taskViewScope = (host: string, connection: string) => JSON.stringify([host, connection]);
export const sameRemoteItem = (left: RemoteItem, right: RemoteItem) => left.service === right.service && left.url === right.url;
