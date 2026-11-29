import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createJira, jiraJql } from "./jira";

type Call = { url: string; method: string; auth: string | null; body: unknown; redirect: string | undefined };
function fakeFetch(calls: Call[], answer: (url: string) => Response) {
  return (async (url: string, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    calls.push({ url, method: init?.method ?? "GET", auth: headers?.authorization ?? null, body: init?.body ? JSON.parse(String(init.body)) : null, redirect: init?.redirect });
    return answer(url);
  }) as typeof fetch;
}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

describe("jiraJql", () => {
  it("maps each tab to fixed JQL ordered by update", () => {
    expect(jiraJql("assigned", false, "")).toBe("assignee = currentUser() AND resolution IS EMPTY ORDER BY updated DESC");
    expect(jiraJql("done", false, "")).toBe("assignee = currentUser() AND resolution IS NOT EMPTY ORDER BY updated DESC");
  });

  it("adds the open sprint filter and escaped search text", () => {
    expect(jiraJql("reported", true, 'login "fails" \\ now')).toBe('reporter = currentUser() AND resolution IS EMPTY AND sprint in openSprints() AND text ~ "login \\"fails\\" \\\\ now" ORDER BY updated DESC');
  });

  it("drops newlines from search text so it cannot start a second clause", () => {
    expect(jiraJql("assigned", false, "a\nORDER BY x")).toBe('assignee = currentUser() AND resolution IS EMPTY AND text ~ "a ORDER BY x" ORDER BY updated DESC');
  });
});

describe("Jira connection", () => {
  it("saves credentials in a private file and never returns the token", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, () => json({ displayName: "Monarch", accountId: "1" })) });
      expect(await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "secret-token" })).toEqual({ ok: true, account: "Monarch" });
      const status = await jira.status();
      expect(status).toEqual({ site: "https://acme.atlassian.net", email: "m@example.com", tokenSet: true });
      expect(JSON.stringify(status)).not.toContain("secret-token");
      const file = join(dir, "jira.json");
      expect((await stat(file)).mode & 0o777).toBe(0o600);
      expect(await readFile(file, "utf8")).toContain("secret-token");
      expect(calls[0]).toMatchObject({ url: "https://acme.atlassian.net/rest/api/3/myself", auth: `Basic ${Buffer.from("m@example.com:secret-token").toString("base64")}`, redirect: "error" });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("refuses a site that is not an atlassian.net address and saves nothing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, () => json({})) });
      const result = await jira.save({ site: "https://evil.example/acme.atlassian.net", email: "m@example.com", token: "t" });
      expect(result.ok).toBe(false);
      expect(calls).toEqual([]);
      expect(await jira.status()).toEqual({ site: null, email: null, tokenSet: false });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("does not save credentials Jira rejects, and reports Jira's reason without the token", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const jira = createJira({ dir, fetch: fakeFetch([], () => json({ errorMessages: ["Unauthorized"] }, 401)) });
      const result = await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "bad-token" });
      expect(result).toEqual({ ok: false, error: "Jira rejected the email or API token (HTTP 401)" });
      expect(JSON.stringify(result)).not.toContain("bad-token");
      expect(await jira.status()).toEqual({ site: null, email: null, tokenSet: false });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("keeps the saved token when the form sends an empty one, and forgets everything on clear", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, () => json({ displayName: "Monarch" })) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "secret-token" });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "" });
      expect(calls[1]?.auth).toBe(`Basic ${Buffer.from("m@example.com:secret-token").toString("base64")}`);
      await jira.save({ site: "", email: "", token: "", clear: true });
      expect(await jira.status()).toEqual({ site: null, email: null, tokenSet: false });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("lists issues through the enhanced search endpoint and maps them to rows", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, (url) => url.endsWith("/myself") ? json({ displayName: "M" }) : json({ issues: [{ key: "PO-527", fields: { summary: "Opt-in Not Showing", status: { name: "Info Received", statusCategory: { key: "indeterminate" } }, priority: { name: "Major" }, assignee: { displayName: "Monarch Maisuriya" }, updated: "2026-09-01T10:00:00.000+0000", issuetype: { name: "Bug" } } }], nextPageToken: "abc", isLast: false })) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "t" });
      const result = await jira.list({ tab: "assigned", sprint: false, text: "", next: null });
      expect(result).toEqual({ ok: true, next: "abc", items: [{ key: "PO-527", summary: "Opt-in Not Showing", url: "https://acme.atlassian.net/browse/PO-527", status: "Info Received", category: "indeterminate", priority: "Major", assignee: "Monarch Maisuriya", updated: "2026-09-01T10:00:00.000+0000", type: "Bug" }] });
      expect(calls[1]).toMatchObject({ url: "https://acme.atlassian.net/rest/api/3/search/jql", method: "POST" });
      expect(calls[1]?.body).toMatchObject({ jql: jiraJql("assigned", false, ""), maxResults: 50 });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("does not call Jira at all when it is not connected", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, () => json({})) });
      expect(await jira.list({ tab: "assigned", sprint: false, text: "", next: null })).toEqual({ ok: false, error: "Jira is not connected. Add your site, email and API token in Settings, Morphise, Connections." });
      expect(calls).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("creates an issue with a plain-text description in Atlassian Document Format", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, (url) => url.endsWith("/myself") ? json({ displayName: "M" }) : json({ id: "1", key: "PO-900" }, 201)) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "t" });
      expect(await jira.create({ project: "PO", typeId: "10001", summary: "Fix login", description: "Steps\nto reproduce" })).toEqual({ ok: true, key: "PO-900", url: "https://acme.atlassian.net/browse/PO-900" });
      expect(calls[1]?.body).toEqual({ fields: { project: { key: "PO" }, issuetype: { id: "10001" }, summary: "Fix login", description: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: "Steps" }] }, { type: "paragraph", content: [{ type: "text", text: "to reproduce" }] }] } } });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("redacts credentials echoed by Jira errors", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const jira = createJira({ dir, fetch: fakeFetch([], (url) => url.endsWith("/myself") ? json({ displayName: "Test user" }) : json({ errorMessages: ["Bad value secret-token"] }, 400)) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "secret-token" });
      const result = await jira.list({ tab: "assigned", sprint: false, text: "", next: null });
      expect(result).toEqual({ ok: false, error: "Jira answered HTTP 400: Bad value [redacted]" });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("never sends a saved token to a changed site or account", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const calls: Call[] = [];
      const jira = createJira({ dir, fetch: fakeFetch(calls, () => json({ displayName: "Test user" })) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "secret-token" });
      expect(await jira.save({ site: "https://other.atlassian.net", email: "m@example.com", token: "" })).toEqual({ ok: false, error: "Enter a new API token when changing the Jira site or account" });
      expect(await jira.save({ site: "https://acme.atlassian.net", email: "other@example.com", token: "" })).toEqual({ ok: false, error: "Enter a new API token when changing the Jira site or account" });
      expect(calls).toHaveLength(1);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("reports malformed search results instead of claiming the list is empty", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-jira-"));
    try {
      const jira = createJira({ dir, fetch: fakeFetch([], () => json({ displayName: "Test user" })) });
      await jira.save({ site: "https://acme.atlassian.net", email: "m@example.com", token: "secret-token" });
      const result = await jira.list({ tab: "assigned", sprint: false, text: "", next: null });
      expect(result.ok).toBe(false);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
