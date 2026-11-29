import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createGithub } from "./github";
import { createJira } from "./jira";
import { githubRepository } from "./project-repository";

it("sends only the explicitly reviewed SHA and merge method, with no admin or branch deletion", async () => {
  const calls: readonly string[][] = [];
  const github = createGithub({ cli: () => "/gh", run: async (_cli, args) => { (calls as string[][]).push([...args]); return { code: 0, stdout: JSON.stringify({ merged: true, sha: "merged-sha", message: "Merged" }), stderr: "", timedOut: false }; } });
  expect(await github.merge({ repo: "example/repo", number: 12, sha: "a".repeat(40), method: "squash", confirmed: true })).toEqual({ ok: true, sha: "merged-sha", message: "Merged" });
  expect(calls).toEqual([["api", "repos/example/repo/pulls/12/merge", "--method", "PUT", "-f", `sha=${"a".repeat(40)}`, "-f", "merge_method=squash"]]);
});

it("does not report a refused merge as success", async () => {
  const github = createGithub({ cli: () => "/gh", run: async () => ({ code: 0, stdout: JSON.stringify({ merged: false, sha: "", message: "Head changed" }), stderr: "", timedOut: false }) });
  expect(await github.merge({ repo: "example/repo", number: 12, sha: "a".repeat(40), method: "merge", confirmed: true })).toEqual({ ok: false, error: "Head changed" });
});

it("normalises GitHub remotes but rejects lookalike hosts and embedded credentials", () => {
  expect(githubRepository("git@github.com:Example/Repo.git")).toBe("example/repo");
  expect(githubRepository("https://github.com/Example/Repo.git")).toBe("example/repo");
  expect(githubRepository("https://github.com.evil.example/Example/Repo.git")).toBeNull();
  expect(githubRepository("https://token@github.com/Example/Repo.git")).toBeNull();
});

it("rejects Jira writes when the connection changes after the preview", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-jira-actions-"));
  try {
    const writes: string[] = [];
    const fetcher = (async (url: string, init?: { method?: string }) => {
      if (init?.method === "PUT" || (init?.method === "POST" && url.endsWith("/transitions"))) writes.push(url);
      return new Response(JSON.stringify({ displayName: "Test user" }), { status: 200 });
    }) as typeof fetch;
    const jira = createJira({ dir, fetch: fetcher });
    await jira.save({ site: "https://site-a.atlassian.net", email: "test@example.com", token: "dummy-a" });
    const before = await jira.identity();
    await jira.save({ site: "https://site-b.atlassian.net", email: "test@example.com", token: "dummy-b" });
    expect(await jira.edit({ key: "TEST-1", connection: before.identity!, updated: "old", summary: "New", confirmed: true })).toEqual({ ok: false, error: "Jira connection changed. Reload the ticket before submitting." });
    expect(await jira.transition({ key: "TEST-1", connection: before.identity!, statusId: "1", transitionId: "2", confirmed: true })).toEqual({ ok: false, error: "Jira connection changed. Reload the ticket before submitting." });
    expect(writes).toEqual([]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("rejects stale Jira edits without sending a write", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-jira-stale-"));
  try {
    const writes: string[] = [];
    const jira = createJira({ dir, fetch: (async (url: string, init?: { method?: string }) => {
      if (init?.method === "PUT") writes.push(url);
      return new Response(JSON.stringify(url.endsWith("/myself") ? { displayName: "Test" } : { fields: { updated: "newer" } }), { status: 200 });
    }) as typeof fetch });
    await jira.save({ site: "https://site-a.atlassian.net", email: "test@example.com", token: "dummy" });
    const identity = await jira.identity();
    expect(await jira.edit({ key: "TEST-1", connection: identity.identity!, updated: "old", summary: "New", confirmed: true })).toEqual({ ok: false, error: "This ticket changed after you opened it. Reload before saving." });
    expect(writes).toEqual([]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("preserves rich Jira description unless replacement is explicitly provided", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-jira-edit-"));
  try {
    const bodies: unknown[] = [];
    const jira = createJira({ dir, fetch: (async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === "PUT") { bodies.push(JSON.parse(init.body!)); return new Response(null, { status: 204 }); }
      return new Response(JSON.stringify(url.endsWith("/myself") ? { displayName: "Test" } : { fields: { updated: "reviewed" } }), { status: 200 });
    }) as typeof fetch });
    await jira.save({ site: "https://site-a.atlassian.net", email: "test@example.com", token: "dummy" });
    const identity = await jira.identity();
    expect(await jira.edit({ key: "TEST-1", connection: identity.identity!, updated: "reviewed", summary: "New summary", confirmed: true })).toEqual({ ok: true });
    expect(bodies).toEqual([{ fields: { summary: "New summary" } }]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("refuses Jira transitions with required fields and sends no write", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-jira-transition-"));
  try {
    const writes: string[] = [];
    const jira = createJira({ dir, fetch: (async (url: string, init?: { method?: string }) => {
      if (init?.method === "POST") writes.push(url);
      const data = url.endsWith("/myself") ? { displayName: "Test" } : url.includes("/transitions") ? { transitions: [{ id: "2", name: "Complete", fields: { resolution: { required: true } } }] } : { fields: { summary: "Ticket", updated: "reviewed", status: { id: "1" }, description: null } };
      return new Response(JSON.stringify(data), { status: 200 });
    }) as typeof fetch });
    await jira.save({ site: "https://site-a.atlassian.net", email: "test@example.com", token: "dummy" });
    const identity = await jira.identity();
    expect(await jira.transition({ key: "TEST-1", connection: identity.identity!, statusId: "1", transitionId: "2", confirmed: true })).toEqual({ ok: false, error: "This transition requires additional Jira fields. Use Jira to complete it." });
    expect(writes).toEqual([]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it("reports a merge head-conflict without retrying the write", async () => {
  let writes = 0;
  const github = createGithub({ cli: () => "/gh", run: async () => { writes++; return { code: 1, stdout: "", stderr: "HTTP 409: Head branch was modified", timedOut: false }; } });
  expect(await github.merge({ repo: "example/repo", number: 12, sha: "a".repeat(40), method: "squash", confirmed: true })).toEqual({ ok: false, error: "HTTP 409: Head branch was modified" });
  expect(writes).toBe(1);
});

it("applies only a currently available Jira transition", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-jira-status-"));
  try {
    const bodies: unknown[] = [];
    const jira = createJira({ dir, fetch: (async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === "POST") { bodies.push(JSON.parse(init.body!)); return new Response(null, { status: 204 }); }
      return new Response(JSON.stringify(url.endsWith("/myself") ? { displayName: "Test" } : url.includes("/transitions") ? { transitions: [{ id: "2", name: "Complete", fields: {} }] } : { fields: { summary: "Ticket", updated: "reviewed", status: { id: "1" }, description: null } }), { status: 200 });
    }) as typeof fetch });
    await jira.save({ site: "https://site-a.atlassian.net", email: "test@example.com", token: "dummy" });
    const identity = await jira.identity();
    expect(await jira.transition({ key: "TEST-1", connection: identity.identity!, statusId: "1", transitionId: "2", confirmed: true })).toEqual({ ok: true });
    expect(bodies).toEqual([{ transition: { id: "2" } }]);
    expect(await jira.transition({ key: "TEST-1", connection: identity.identity!, statusId: "1", transitionId: "99", confirmed: true })).toEqual({ ok: false, error: "This transition is no longer available" });
    expect(bodies).toHaveLength(1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
