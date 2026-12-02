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
  input: z.object({ tab: jiraTab, sprint: z.boolean(), text: z.string().max(SEARCH_MAX), next: z.string().max(2000).nullable(), connection: z.string().max(500).optional() }),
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

const githubRef = z.object({ repo: z.string().regex(REPO), number: z.number().int().positive() });
export const remoteAttachmentSchema = z.object({ id: z.string(), name: z.string(), url: z.string().url(), mimeType: z.string(), size: z.number().nonnegative().nullable() });
export type RemoteAttachment = z.output<typeof remoteAttachmentSchema>;
export const githubDetail = defineRpc({ name: "morphise.github.detail", input: githubRef, output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), title: z.string(), description: z.string(), state: z.string(), updated: z.string(), author: z.string(), assignees: z.array(z.string()), labels: z.array(z.string()), attachments: z.array(remoteAttachmentSchema).optional(), attachmentCount: z.number().int().nonnegative().optional() }), failure]) });
export const githubIdentity = defineRpc({ name: "morphise.github.identity", input: z.object({}), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), login: z.string() }), failure]) });
export const githubProjects = defineRpc({ name: "morphise.github.projects", input: z.object({ owner: z.string().regex(/^@me$|^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/) }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), projects: z.array(z.object({ number: z.number(), title: z.string(), url: z.string(), owner: z.string() })), total: z.number() }), failure]) });
export const githubProjectItems = defineRpc({ name: "morphise.github.project-items", input: z.object({ owner: z.string().regex(/^@me$|^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/), number: z.number().int().positive() }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), items: z.array(z.object({ id: z.string(), title: z.string(), url: z.string().nullable(), status: z.string(), repo: z.string(), number: z.number(), kind: z.enum(["pr", "issue", "draft"]) })), total: z.number() }), failure]) });
export const githubMergePreview = defineRpc({ name: "morphise.github.merge-preview", input: githubRef, output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), title: z.string(), sha: z.string(), base: z.string(), state: z.string(), draft: z.boolean(), mergeable: z.boolean().nullable(), methods: z.array(z.enum(["merge", "squash", "rebase"])), merged: z.boolean() }), failure]) });
export const githubMerge = defineRpc({ name: "morphise.github.merge", input: githubRef.extend({ sha: z.string().regex(/^[a-f0-9]{40,64}$/), method: z.enum(["merge", "squash", "rebase"]), confirmed: z.literal(true) }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), sha: z.string(), message: z.string() }), failure]) });
export const projectRepository = defineRpc({ name: "morphise.tasks.project-repository", input: z.object({ projectId: z.string().min(1).max(200) }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), repo: z.string().nullable() }), failure]) });
const jiraRef = z.object({ key: z.string().regex(/^[A-Z][A-Z0-9_]*-\d+$/), connection: z.string().min(1).max(500) });
export const jiraConnectionIdentity = defineRpc({ name: "morphise.jira.identity", input: z.object({}), output: z.object({ identity: z.string().nullable() }) });
export const jiraDetail = defineRpc({ name: "morphise.jira.detail", input: jiraRef, output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), connection: z.string(), summary: z.string(), updated: z.string(), statusId: z.string(), description: z.string(), descriptionMarkdown: z.string().optional(), attachments: z.array(remoteAttachmentSchema).optional(), attachmentCount: z.number().int().nonnegative().optional(), richDescription: z.boolean(), transitions: z.array(z.object({ id: z.string(), name: z.string(), blocked: z.string().nullable() })) }), failure]) });
export const jiraEdit = defineRpc({ name: "morphise.jira.edit", input: jiraRef.extend({ updated: z.string(), summary: z.string().trim().min(1).max(255), description: z.string().max(20000).optional(), confirmed: z.literal(true) }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true) }), failure]) });
export const jiraTransition = defineRpc({ name: "morphise.jira.transition", input: jiraRef.extend({ statusId: z.string(), transitionId: z.string().regex(/^\d+$/), confirmed: z.literal(true) }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true) }), failure]) });

export const jiraAttachmentPreview = defineRpc({ name: "morphise.jira.attachment-preview", input: jiraRef.extend({ attachmentId: z.string().regex(/^\d{1,30}$/), original: z.boolean().optional() }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), uri: z.string().max(14000000) }), failure]) });
