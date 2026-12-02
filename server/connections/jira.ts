import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { createHash } from "node:crypto";
import { JIRA_SITE, type JiraItem, type JiraTab, SEARCH_MAX } from "../../shared/connections";
import { jiraDescriptionMarkdown } from "./jira-description";
import { ATTACHMENT_LIMIT, rasterPreview } from "./attachments";

// Jira Cloud for the Tasks screen. The site, email and API token live in a file only the daemon's user can read
// (0o600 in a 0o700 folder); clients can write them and learn whether a token is set, never read the token back.
// Searches use the enhanced JQL endpoint (/rest/api/3/search/jql); the older /rest/api/3/search is being removed.

const TIMEOUT_MS = 15_000;
const PAGE = 50;
const NOT_CONNECTED = "Jira is not connected. Add your site, email and API token in Settings, Morphise, Connections.";
const attachmentSchema = z.object({ id: z.string().regex(/^\d{1,30}$/), filename: z.string(), mimeType: z.string(), size: z.number().nonnegative() });

const credentialsSchema = z.object({ site: z.string().regex(JIRA_SITE), email: z.string().min(3).max(254), token: z.string().min(1).max(2000) });
type Credentials = z.output<typeof credentialsSchema>;

const BASE: Record<JiraTab, string> = {
  assigned: "assignee = currentUser() AND resolution IS EMPTY",
  reported: "reporter = currentUser() AND resolution IS EMPTY",
  open: "resolution IS EMPTY AND (assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser())",
  done: "assignee = currentUser() AND resolution IS NOT EMPTY",
};

/** The JQL for a tab: fixed clauses, plus the open-sprint filter and the search text as one escaped string. */
export function jiraJql(tab: JiraTab, sprint: boolean, text: string): string {
  const words = text.replace(/[\r\n]+/g, " ").trim().slice(0, SEARCH_MAX);
  const parts = [BASE[tab]];
  if (sprint) parts.push("sprint in openSprints()");
  if (words) parts.push(`text ~ "${words.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
  return `${parts.join(" AND ")} ORDER BY updated DESC`;
}

const adf = (text: string) => ({ type: "doc", version: 1, content: text.split(/\r?\n/).filter((line) => line.trim() !== "").map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) });

const issueSchema = z.object({
  key: z.string(),
  fields: z.object({
    summary: z.string().catch(""),
    status: z.object({ name: z.string(), statusCategory: z.object({ key: z.string() }).optional() }).nullish(),
    priority: z.object({ name: z.string() }).nullish(),
    assignee: z.object({ displayName: z.string() }).nullish(),
    updated: z.string().catch(""),
    issuetype: z.object({ name: z.string() }).nullish(),
  }),
});

export function createJira({ dir, fetch }: { dir: string; fetch: typeof globalThis.fetch }) {
  const file = join(dir, "jira.json");

  async function read(): Promise<Credentials | null> {
    try {
      return credentialsSchema.parse(JSON.parse(await readFile(file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw new Error("Saved Jira connection could not be read. Check the daemon's connections/jira.json file permissions and format.");
    }
  }

  async function write(credentials: Credentials) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const partial = `${file}.${randomUUID()}.tmp`;
    await writeFile(partial, JSON.stringify(credentials), { mode: 0o600 });
    await rename(partial, file);
  }

  // One request to the saved site. Redirects are refused, so the Authorization header never reaches another host.
  async function call(credentials: Credentials, path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}) {
    const redact = (text: string) => text.split(credentials.token).join("[redacted]").split(Buffer.from(`${credentials.email}:${credentials.token}`).toString("base64")).join("[redacted]");
    try {
    const response = await fetch(`${credentials.site}${path}`, {
      method: init.method ?? "GET",
      redirect: "error",
      signal: AbortSignal.timeout(init.timeoutMs ?? TIMEOUT_MS) as RequestInit["signal"],
      headers: { authorization: `Basic ${Buffer.from(`${credentials.email}:${credentials.token}`).toString("base64")}`, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await response.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { throw new Error(`Jira returned an unreadable response (HTTP ${response.status})`); }
    if (response.status === 401 || response.status === 403) throw new Error(`Jira rejected the email or API token (HTTP ${response.status})`);
    if (!response.ok) {
      const messages = (data as { errorMessages?: unknown; errors?: Record<string, unknown> } | null) ?? {};
      const detail = [...(Array.isArray(messages.errorMessages) ? messages.errorMessages : []), ...Object.values(messages.errors ?? {})].filter((value) => typeof value === "string").join("; ");
      throw new Error(`Jira answered HTTP ${response.status}${detail ? `: ${redact(detail).slice(0, 800)}` : ""}`);
    }
    return data;
    } catch (error) {
      throw new Error(redact(error instanceof Error ? error.message : String(error)));
    }
  }

  const fail = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[morphise] Jira request failed");
    return { ok: false as const, error: message };
  };
  const identity = (saved: Credentials) => createHash("sha256").update(`${saved.site}\n${saved.email}`).digest("hex");
  async function connection(expected: string) {
    const saved = await read();
    if (!saved) throw new Error(NOT_CONNECTED);
    if (identity(saved) !== expected) throw new Error("Jira connection changed. Reload the ticket before submitting.");
    return saved;
  }
  async function detail(saved: Credentials, key: string) {
    const [rawIssue, rawTransitions] = await Promise.all([
      call(saved, `/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description,updated,status,attachment`, { timeoutMs: 7000 }),
      call(saved, `/rest/api/3/issue/${encodeURIComponent(key)}/transitions?expand=transitions.fields`, { timeoutMs: 7000 }),
    ]);
    const issue = z.object({ fields: z.object({ summary: z.string(), updated: z.string(), status: z.object({ id: z.string() }), description: z.unknown().nullable().optional(), attachment: z.array(attachmentSchema).optional() }) }).parse(rawIssue);
    const transitions = z.object({ transitions: z.array(z.object({ id: z.string(), name: z.string(), fields: z.record(z.string(), z.object({ required: z.boolean().optional(), name: z.string().optional() })).optional() })) }).parse(rawTransitions);
    const text = (value: unknown): string => {
      if (!value || typeof value !== "object") return "";
      const node = value as { text?: unknown; content?: unknown[]; type?: string };
      return typeof node.text === "string" ? node.text : (node.content ?? []).map(text).join(node.type === "doc" ? "\n" : "");
    };
    return { connection: identity(saved), summary: issue.fields.summary, updated: issue.fields.updated, statusId: issue.fields.status.id, description: typeof issue.fields.description === "string" ? issue.fields.description : text(issue.fields.description), descriptionMarkdown: jiraDescriptionMarkdown(issue.fields.description, (issue.fields.attachment ?? []).length > 0), attachments: (issue.fields.attachment ?? []).slice(0, ATTACHMENT_LIMIT).map((item) => ({ id: item.id, name: item.filename, mimeType: item.mimeType, size: item.size, url: `${saved.site}/rest/api/3/attachment/content/${item.id}` })), attachmentCount: (issue.fields.attachment ?? []).length, richDescription: !!issue.fields.description && typeof issue.fields.description !== "string", transitions: transitions.transitions.map((transition) => ({ id: transition.id, name: transition.name, blocked: Object.values(transition.fields ?? {}).some((field) => field.required) ? "This transition requires additional Jira fields. Use Jira to complete it." : null })) };
  }

  return {
    async attachmentPreview(input: { key: string; connection: string; attachmentId: string; original?: boolean }) {
      try {
        if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(input.key) || !/^\d{1,30}$/.test(input.attachmentId)) throw new Error("Expected a Jira issue key and numeric attachment id");
        const saved = await connection(input.connection);
        const issue = z.object({ fields: z.object({ attachment: z.array(attachmentSchema) }) }).parse(await call(saved, `/rest/api/3/issue/${encodeURIComponent(input.key)}?fields=attachment`, { timeoutMs: 7000 }));
        const attachment = issue.fields.attachment.find((item) => item.id === input.attachmentId);
        if (!attachment) throw new Error("This attachment does not belong to the selected issue or is no longer available");
        if (!/^image\/(png|jpe?g|gif|webp)$/i.test(attachment.mimeType)) throw new Error("Preview supports PNG, JPEG, GIF and WebP images only. Open the file to view this attachment.");
        const limit = input.original ? 10 * 1024 * 1024 : 2 * 1024 * 1024;
        if (input.original && attachment.size > limit) throw new Error("Attachment preview exceeds 10 MiB");
        const path = input.original ? `content/${input.attachmentId}?redirect=false` : `thumbnail/${input.attachmentId}?redirect=false&fallbackToDefault=false&width=960&height=640`;
        const response = await fetch(`${saved.site}/rest/api/3/attachment/${path}`, { redirect: "error", signal: AbortSignal.timeout(7000) as RequestInit["signal"], headers: { authorization: `Basic ${Buffer.from(`${saved.email}:${saved.token}`).toString("base64")}`, accept: "*/*" } });
        const uri = await rasterPreview(response, limit);
        return { ok: true as const, uri };
      } catch (error) {
        const detail = error instanceof Error && /^(This attachment|Preview supports|Attachment preview|Expected a Jira|Jira connection changed|Jira is not connected)/.test(error.message) ? error.message : "The image could not be loaded from Jira";
        return { ok: false as const, error: `${detail}. Open the file in Jira or retry the preview.` };
      }
    },
    async identity() { const saved = await read(); return { identity: saved ? identity(saved) : null }; },
    async detail(input: { key: string; connection: string }) {
      try { const saved = await connection(input.connection); return { ok: true as const, ...await detail(saved, input.key) }; }
      catch (error) { return fail(error); }
    },
    async edit(input: { key: string; connection: string; updated: string; summary: string; description?: string; confirmed: true }) {
      try {
        if (input.confirmed !== true) throw new Error("Confirm the ticket edits before submitting");
        const saved = await connection(input.connection);
        const current = z.object({ fields: z.object({ updated: z.string() }) }).parse(await call(saved, `/rest/api/3/issue/${encodeURIComponent(input.key)}?fields=updated`, { timeoutMs: 7000 }));
        if (current.fields.updated !== input.updated) throw new Error("This ticket changed after you opened it. Reload before saving.");
        const fields: Record<string, unknown> = { summary: input.summary };
        if (input.description !== undefined) fields.description = input.description.trim() ? adf(input.description) : null;
        await call(saved, `/rest/api/3/issue/${encodeURIComponent(input.key)}`, { method: "PUT", body: { fields }, timeoutMs: 7000 });
        return { ok: true as const };
      } catch (error) { return fail(error); }
    },
    async transition(input: { key: string; connection: string; statusId: string; transitionId: string; confirmed: true }) {
      try {
        if (input.confirmed !== true) throw new Error("Confirm the status change before submitting");
        const saved = await connection(input.connection);
        const current = await detail(saved, input.key);
        if (current.statusId !== input.statusId) throw new Error("Ticket status changed. Reload before choosing a transition.");
        const transition = current.transitions.find((item) => item.id === input.transitionId);
        if (!transition) throw new Error("This transition is no longer available");
        if (transition.blocked) throw new Error(transition.blocked);
        await call(saved, `/rest/api/3/issue/${encodeURIComponent(input.key)}/transitions`, { method: "POST", body: { transition: { id: transition.id } }, timeoutMs: 7000 });
        return { ok: true as const };
      } catch (error) { return fail(error); }
    },
    async status() {
      const saved = await read();
      return { site: saved?.site ?? null, email: saved?.email ?? null, tokenSet: Boolean(saved?.token) };
    },

    async save(input: { site: string; email: string; token: string; clear?: boolean }) {
      if (input.clear) {
        await rm(file, { force: true });
        return { ok: true as const, account: null };
      }
      const site = input.site.trim().replace(/\/+$/, "");
      if (!JIRA_SITE.test(site)) return { ok: false as const, error: "Enter your Jira Cloud address, like https://yourcompany.atlassian.net" };
      const email = input.email.trim();
      const saved = input.token.trim() ? null : await read();
      if (saved && (saved.site !== site || saved.email !== email)) return { ok: false as const, error: "Enter a new API token when changing the Jira site or account" };
      const token = input.token.trim() || saved?.token || "";
      const parsed = credentialsSchema.safeParse({ site, email, token });
      if (!parsed.success) return { ok: false as const, error: token ? "Enter the email of your Atlassian account" : "Enter an API token from id.atlassian.com, Security, API tokens" };
      try {
        const me = (await call(parsed.data, "/rest/api/3/myself")) as { displayName?: unknown } | null;
        await write(parsed.data);
        return { ok: true as const, account: typeof me?.displayName === "string" ? me.displayName : null };
      } catch (error) {
        return fail(error);
      }
    },

    async list(input: { tab: JiraTab; sprint: boolean; text: string; next: string | null; connection?: string }) {
      const saved = await read();
      if (!saved) return { ok: false as const, error: NOT_CONNECTED };
      if (input.connection && identity(saved) !== input.connection) return { ok: false as const, error: "Jira connection changed. Refresh the connection before loading tickets." };
      try {
        const data = z.object({ issues: z.array(issueSchema), nextPageToken: z.string().optional(), isLast: z.boolean().optional() }).parse(await call(saved, "/rest/api/3/search/jql", { method: "POST", body: { jql: jiraJql(input.tab, input.sprint, input.text), maxResults: PAGE, fields: ["summary", "status", "priority", "assignee", "updated", "issuetype"], ...(input.next ? { nextPageToken: input.next } : {}) } }));
        const items: JiraItem[] = data.issues.map((issue) => {
          const f = issue.fields;
          return { key: issue.key, summary: f.summary, url: `${saved.site}/browse/${issue.key}`, status: f.status?.name ?? "Unknown", category: f.status?.statusCategory?.key ?? "undefined", priority: f.priority?.name ?? null, assignee: f.assignee?.displayName ?? null, updated: f.updated, type: f.issuetype?.name ?? null };
        });
        if (data.isLast === false && !data.nextPageToken) throw new Error("Jira reported more results without a continuation token.");
        const next = data?.isLast === true || typeof data?.nextPageToken !== "string" ? null : data.nextPageToken;
        return { ok: true as const, items, next };
      } catch (error) {
        return fail(error);
      }
    },

    async projects() {
      const saved = await read();
      if (!saved) return { ok: false as const, error: NOT_CONNECTED };
      try {
        const data = z.object({ values: z.array(z.object({ key: z.string(), name: z.string() })) }).parse(await call(saved, "/rest/api/3/project/search?maxResults=100&orderBy=lastIssueUpdatedTime"));
        return { ok: true as const, projects: data.values };
      } catch (error) {
        return fail(error);
      }
    },

    async issueTypes(input: { project: string }) {
      const saved = await read();
      if (!saved) return { ok: false as const, error: NOT_CONNECTED };
      try {
        const data = z.object({ issueTypes: z.array(z.object({ id: z.string(), name: z.string(), subtask: z.boolean().optional() })) }).parse(await call(saved, `/rest/api/3/issue/createmeta/${encodeURIComponent(input.project)}/issuetypes?maxResults=100`));
        return { ok: true as const, types: data.issueTypes.filter((type) => type.subtask !== true).map(({ id, name }) => ({ id, name })) };
      } catch (error) {
        return fail(error);
      }
    },

    async create(input: { project: string; typeId: string; summary: string; description: string }) {
      const saved = await read();
      if (!saved) return { ok: false as const, error: NOT_CONNECTED };
      try {
        const fields: Record<string, unknown> = { project: { key: input.project }, issuetype: { id: input.typeId }, summary: input.summary.trim() };
        if (input.description.trim()) fields.description = adf(input.description);
        const data = (await call(saved, "/rest/api/3/issue", { method: "POST", body: { fields } })) as { key?: unknown } | null;
        if (typeof data?.key !== "string") throw new Error("Jira did not return the new issue's key");
        return { ok: true as const, key: data.key, url: `${saved.site}/browse/${data.key}` };
      } catch (error) {
        return fail(error);
      }
    },
  };
}
