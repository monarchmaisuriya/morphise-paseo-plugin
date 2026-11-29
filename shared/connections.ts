import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// GitHub and Jira for the Tasks screen. Every call runs on the daemon: GitHub through the daemon's `gh` login, Jira with
// credentials kept in a private file there. Clients send only what to list or create and never receive a token.

export const SEARCH_MAX = 200;

const failure = z.object({ ok: z.literal(false), error: z.string() });

export const githubCheck = z.enum(["success", "failure", "pending", "error", "none"]);
export const githubItemSchema = z.object({
  kind: z.enum(["pr", "issue"]),
  number: z.number().int(),
  title: z.string(),
  url: z.string(),
  repo: z.string(),
  author: z.string(),
  updatedAt: z.string(),
  state: z.string(),
  draft: z.boolean(),
  checks: githubCheck,
  // MERGEABLE, CONFLICTING or UNKNOWN for pull requests; null for issues.
  mergeable: z.string().nullable(),
  // APPROVED, CHANGES_REQUESTED, REVIEW_REQUIRED or null.
  review: z.string().nullable(),
  reviewers: z.array(z.string()),
  labels: z.array(z.object({ name: z.string(), color: z.string() })),
});
export type GithubItem = z.output<typeof githubItemSchema>;

export const githubList = defineRpc({
  name: "morphise.github.list",
  input: z.object({ kind: z.enum(["pr", "issue"]), state: z.enum(["open", "closed"]), text: z.string().max(SEARCH_MAX), after: z.string().max(200).nullable() }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), items: z.array(githubItemSchema), total: z.number().int(), next: z.string().nullable() }), failure]),
});

export const githubRepos = defineRpc({
  name: "morphise.github.repos",
  input: z.object({}),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), repos: z.array(z.string()) }), failure]),
});

// owner/name, as GitHub allows them.
export const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

export const githubCreate = defineRpc({
  name: "morphise.github.create",
  input: z.object({ repo: z.string().regex(REPO), title: z.string().trim().min(1).max(256), body: z.string().max(20000) }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), url: z.string() }), failure]),
});

export const jiraTab = z.enum(["assigned", "reported", "open", "done"]);
export type JiraTab = z.output<typeof jiraTab>;
export const jiraItemSchema = z.object({
  key: z.string(),
  summary: z.string(),
  url: z.string(),
  status: z.string(),
  // new, indeterminate or done: Jira's status category, used for grouping order and colour.
  category: z.string(),
  priority: z.string().nullable(),
  assignee: z.string().nullable(),
  updated: z.string(),
  type: z.string().nullable(),
});
export type JiraItem = z.output<typeof jiraItemSchema>;

export const jiraStatus = defineRpc({
  name: "morphise.jira.status",
  input: z.object({}),
  output: z.object({ site: z.string().nullable(), email: z.string().nullable(), tokenSet: z.boolean() }),
});

// A Jira Cloud site: https://<name>.atlassian.net, nothing after it.
export const JIRA_SITE = /^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/;

export const jiraSave = defineRpc({
  name: "morphise.jira.save",
  // An empty token keeps the saved one only for the same site/email; `clear` forgets everything.
  input: z.object({ site: z.string().max(100), email: z.string().max(254), token: z.string().max(2000), clear: z.boolean().optional() }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), account: z.string().nullable() }), failure]),
});

export const jiraList = defineRpc({
  name: "morphise.jira.list",
  input: z.object({ tab: jiraTab, sprint: z.boolean(), text: z.string().max(SEARCH_MAX), next: z.string().max(2000).nullable() }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), items: z.array(jiraItemSchema), next: z.string().nullable() }), failure]),
});

export const jiraProjects = defineRpc({
  name: "morphise.jira.projects",
  input: z.object({}),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), projects: z.array(z.object({ key: z.string(), name: z.string() })) }), failure]),
});

export const jiraIssueTypes = defineRpc({
  name: "morphise.jira.issuetypes",
  input: z.object({ project: z.string().regex(/^[A-Z][A-Z0-9_]{0,19}$/) }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), types: z.array(z.object({ id: z.string(), name: z.string() })) }), failure]),
});

export const jiraCreate = defineRpc({
  name: "morphise.jira.create",
  input: z.object({ project: z.string().regex(/^[A-Z][A-Z0-9_]{0,19}$/), typeId: z.string().regex(/^\d{1,20}$/), summary: z.string().trim().min(1).max(255), description: z.string().max(20000) }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), key: z.string(), url: z.string() }), failure]),
});
