// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): test/html.test.mjs
import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readPageId, readReplaces } from "../../../shared/polish/html";
import { PAGE_POLICY } from "../../../shared/polish/page";
import { resourceSource } from "../../../shared/polish/page-policy";

interface RpcReply {
  result: { isError: boolean; content: Array<{ type: string; text: string }>; tools: Array<{ name: string; description: string }>; serverInfo: { name: string } };
}

// Every path the code under test asked the file system about.
const touched = vi.hoisted(() => [] as string[]);
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const recorded =
    <A extends unknown[], R>(call: (path: string, ...rest: A) => R) =>
    (path: string, ...rest: A) => {
      touched.push(String(path));
      return call(path, ...rest);
    };
  return { ...actual, stat: recorded(actual.stat), lstat: recorded(actual.lstat), open: recorded(actual.open), readFile: recorded(actual.readFile), realpath: recorded(actual.realpath) };
});

// A tool call to the local server as an agent holding `token`.
const callAs = (url: string, token: string) => async (name: string, html: string, force = true) => {
  const body = { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: { title: "t", html, force } } };
  const reply = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  return ((await reply.json()) as RpcReply).result;
};
const LEGACY_NOTE = "Local images were not checked for this chat; a new chat can preview them.";

// Every test here runs against an empty Paseo home, so no headless browser is installed: pages go
// out unchecked and html_preview is not offered. The checks with the browser are the ported
// page-check test, which needs the ~100 MB download.
const home = process.env.PASEO_HOME;
let cache = "";

beforeAll(async () => {
  process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-pages-"));
  cache = join(process.env.PASEO_HOME, "plugin-cache", "morphise", "pages");
  // A half-written address file from a crash is ignored, not fatal.
  await mkdir(cache, { recursive: true });
  await writeFile(join(cache, "server.json"), '{"port":');
});

afterAll(async () => {
  const { closeLocalServer } = await import("./html-tool");
  await closeLocalServer();
  if (home === undefined) delete process.env.PASEO_HOME;
  else process.env.PASEO_HOME = home;
});

describe("the html_render MCP server", () => {
  it("reports unavailable and bypassed layout checks explicitly without a browser", async () => {
    const { mcpAnswer } = await import("./html-tool");
    const unchecked = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Source only</p>" } } }, { folder: undefined });
    expect(JSON.stringify(unchecked)).toContain("Page layout check: unavailable");
    expect(JSON.stringify(unchecked)).not.toContain("Page layout check: passed");
    const forced = await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Deliberately bypassed</p>", force: true } } }, { folder: undefined });
    expect(JSON.stringify(forced)).toContain("Page layout check: bypassed");
  });
  it("stores explicit mockup appearance with its source and rejects unknown modes", async () => {
    const { mcpAnswer, readStoredPage } = await import("./html-tool");
    const html = '<style>button{background:red!important}</style><button>Demo</button>';
    const response = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html, mode: "mockup" } } }, { folder: undefined });
    const result = response as { result: { isError: boolean; content: { text: string }[] } };
    expect(result.result.isError).toBe(false);
    const id = readPageId(result.result);
    expect(id).toMatch(/^[a-f0-9]{64}$/);
    expect((await readStoredPage({ id: id! })).html).toBe(resourceSource('<!-- morphise-page-mode: mockup-v1 -->\n' + html));
    const invalid = await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: { html, mode: "other" } } }, { folder: undefined });
    expect(invalid).toMatchObject({ result: { isError: true, content: [{ text: 'Expected page mode "report" or "mockup".' }] } });
    const report = await mcpAnswer({ id: 3, method: "tools/call", params: { name: "html_render", arguments: { html } } }, { folder: undefined });
    expect(report).toMatchObject({ result: { isError: true } });
  });
  it("uses Morphise naming for new configurations and retains a single legacy registration on renewal", async () => {
    const { withHtmlTool } = await import("./html-tool");
    const tool = { url: "http://127.0.0.1:1234/mcp", token: "dummy" };
    const fresh = withHtmlTool({ provider: "claude", cwd: "/w" }, tool);
    expect(Object.keys(fresh.mcpServers ?? {})).toEqual(["morphise_pages"]);
    expect(fresh.toolPolicy?.preapproved?.[0]).toEqual({ kind: "mcp", server: "morphise_pages", tool: "html_render" });
    const legacy = withHtmlTool({ provider: "claude", cwd: "/w", systemPrompt: "Saved rules", mcpServers: { chat_polish: { type: "http", url: "old" } } }, tool);
    expect(Object.keys(legacy.mcpServers ?? {})).toEqual(["chat_polish"]);
    expect(legacy.systemPrompt).toBe("Saved rules");
    expect(legacy.mcpServers?.chat_polish).toMatchObject({ url: tool.url, headers: { Authorization: "Bearer dummy" } });
    expect(withHtmlTool(fresh, tool)).toEqual(fresh);
    const dual = withHtmlTool({ ...fresh, mcpServers: { ...fresh.mcpServers, chat_polish: { type: "http", url: "old" }, other: { type: "http", url: "other" } }, toolPolicy: { preapproved: [{ kind: "mcp", server: "chat_polish", tool: "html_render" }, { kind: "mcp", server: "other", tool: "read" }] } }, tool);
    expect(Object.keys(dual.mcpServers ?? {})).toEqual(["morphise_pages", "other"]);
    expect(dual.toolPolicy?.preapproved).toEqual([{ kind: "mcp", server: "other", tool: "read" }, { kind: "mcp", server: "morphise_pages", tool: "html_render" }, { kind: "mcp", server: "morphise_pages", tool: "html_guide" }, { kind: "mcp", server: "morphise_pages", tool: "html_preview" }]);
  });
  it("publishes a previewed page by its preview id, without the page being sent again", async () => {
    const { mcpAnswer, readStoredPage } = await import("./html-tool");
    const call = async (name: string, args: Record<string, unknown>) => ((await mcpAnswer({ id: 1, method: "tools/call", params: { name, arguments: args } }, { folder: undefined })) as { result: { isError: boolean; content: { text: string }[] } }).result;
    const previewed = await call("html_preview", { html: "<p>Looked at first</p>" });
    expect(previewed.isError).toBe(false);
    const previewId = /Preview id: ([0-9a-f]{64})/.exec(previewed.content[0]!.text)?.[1];
    expect(previewId).toMatch(/^[0-9a-f]{64}$/);
    const published = await call("html_render", { title: "From a preview", preview: previewId });
    expect(published.isError).toBe(false);
    expect(published.content[0]!.text).toMatch(/^Shown to the reader/);
    const pageId = readPageId(published)!;
    expect(pageId).toMatch(/^[0-9a-f]{64}$/);
    expect(pageId).not.toBe(previewId);
    expect((await readStoredPage({ id: pageId })).html).toBe(resourceSource("<p>Looked at first</p>"));
    // A preview id is not a published page: the chat and bookmarks never load it.
    expect((await readStoredPage({ id: previewId! })).html).toBeNull();
    // A page with problems gets no id: it can't be published, so there is nothing to store.
    const rejected = await call("html_preview", { html: "<style>.a{height:100vh}</style>" });
    expect(rejected.content[0]!.text).not.toMatch(/Preview id:/);
    expect(rejected.content[0]!.text).toMatch(/Fix these and preview again/);
    // A mock-up previewed as one is published as one.
    const mockup = /Preview id: ([0-9a-f]{64})/.exec((await call("html_preview", { html: "<button>Demo</button>", mode: "mockup" })).content[0]!.text)![1];
    const fromMockup = await call("html_render", { title: "Mock-up", preview: mockup });
    expect((await readStoredPage({ id: readPageId(fromMockup)! })).html).toBe(resourceSource("<!-- morphise-page-mode: mockup-v1 -->\n<button>Demo</button>"));
  });
  it("names the fix when a preview id is unknown or malformed, or when html and preview are both given or both missing", async () => {
    const { mcpAnswer } = await import("./html-tool");
    const call = async (args: Record<string, unknown>) => ((await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: args } }, { folder: undefined })) as { result: { isError: boolean; content: { text: string }[] } }).result;
    const unknown = await call({ title: "t", preview: "a".repeat(64) });
    expect(unknown.isError).toBe(true);
    expect(unknown.content[0]!.text).toMatch(/No preview a+ is stored \(previews last 24 hours\); preview the page again or pass html\./);
    const malformed = await call({ title: "t", preview: "../published/x" });
    expect(malformed.isError).toBe(true);
    expect(malformed.content[0]!.text).toMatch(/preview must be the id from html_preview's 'Preview id:' line/);
    const both = await call({ title: "t", html: "<p>x</p>", preview: "a".repeat(64) });
    expect(both.isError).toBe(true);
    expect(both.content[0]!.text).toMatch(/Pass html or preview, not both/);
    expect((await call({ title: "t" })).content[0]!.text).toMatch(/Pass a title and a complete HTML document, or a preview id from html_preview\./);
  });
  it("keeps a page published from a preview past the 30-day cleanup, since its chat holds no copy, and keeps the previewed mode", async () => {
    const { mcpAnswer, readStoredPage } = await import("./html-tool");
    const { utimes } = await import("node:fs/promises");
    const call = async (name: string, args: Record<string, unknown>) => ((await mcpAnswer({ id: 1, method: "tools/call", params: { name, arguments: args } }, { folder: undefined })) as { result: { isError: boolean; content: { text: string }[] } }).result;
    const previewId = /Preview id: ([0-9a-f]{64})/.exec((await call("html_preview", { html: "<p>Lasting</p>" })).content[0]!.text)![1];
    const remodelled = await call("html_render", { title: "t", preview: previewId, mode: "report" });
    expect(remodelled.isError).toBe(true);
    expect(remodelled.content[0]!.text).toMatch(/Leave mode out with preview/);
    const id = readPageId(await call("html_render", { title: "t", preview: previewId }))!;
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await utimes(join(cache, "published", "lasting", `${id}.html`), old, old);
    await call("html_render", { title: "t", html: "<p>Triggers the cleanup</p>" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await readStoredPage({ id })).html).toBe(resourceSource("<p>Lasting</p>"));
  });
  it.each([
    ["a complete transcript", "<p>Direct publication</p>"],
    ["a truncated transcript", `<p>${"Direct publication ".repeat(4000)}</p>`],
  ])("keeps a directly published page past the 30-day cleanup with %s", async (_, html) => {
    const { mcpAnswer, readStoredPage } = await import("./html-tool");
    const { htmlRowData } = await import("../../../client/polish/pages/html-rows");
    const published = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html, force: true } } }, { folder: undefined });
    const output = (published as RpcReply).result;
    const id = readPageId(output)!;
    expect(output.isError).toBe(false);
    expect((await readStoredPage({ id })).html).toBe(resourceSource(html));
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 24 * 60 * 60 * 1000);
    try {
      await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Triggers direct-page cleanup</p>", force: true } } }, { folder: undefined });
      await expect.poll(() => readdir(join(cache, "published"))).not.toContain(`${id}.html`);
      const row = htmlRowData({ status: "completed", name: "morphise_pages.html_render", detail: { input: { html: "<p>Direct…[truncated 70 KB]" }, output } } as Parameters<typeof htmlRowData>[0]);
      expect(row?.stored).toBe(id);
      expect((await readStoredPage({ id: row!.stored! })).html).toBe(resourceSource(html));
      expect(await readFile(join(cache, "published", "lasting", `${id}.html`), "utf8")).toBe(resourceSource(html));
    } finally {
      clock.mockRestore();
    }
  });
  it("fails a publish from a preview whose page can't be stored, rather than saying it was shown", async () => {
    const { mcpAnswer } = await import("./html-tool");
    const call = async (name: string, args: Record<string, unknown>) => ((await mcpAnswer({ id: 1, method: "tools/call", params: { name, arguments: args } }, { folder: undefined })) as { result: { isError: boolean; content: { text: string }[] } }).result;
    const previewId = /Preview id: ([0-9a-f]{64})/.exec((await call("html_preview", { html: "<p>Unstorable</p>" })).content[0]!.text)![1];
    const lasting = join(cache, "published", "lasting");
    await rm(lasting, { recursive: true, force: true });
    await writeFile(lasting, "a file where the folder should be");
    try {
      const published = await call("html_render", { title: "t", preview: previewId });
      expect(published.isError).toBe(true);
      expect(published.content[0]!.text).toMatch(/The page couldn't be stored, so the chat can't show it/);
    } finally {
      await rm(lasting, { force: true });
    }
  });
  it("fails a direct publication whose durable source cannot be stored", async () => {
    const { mcpAnswer } = await import("./html-tool");
    const before = process.env.PASEO_HOME;
    process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-pages-write-failure-"));
    const lasting = join(process.env.PASEO_HOME, "plugin-cache", "morphise", "pages", "published", "lasting");
    await mkdir(join(lasting, ".."), { recursive: true });
    await writeFile(lasting, "a file where the folder should be");
    try {
      const published = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Unstorable direct publication</p>", force: true } } }, { folder: undefined });
      expect(published).toMatchObject({ result: { isError: true } });
      expect(JSON.stringify(published)).not.toContain("Shown to the reader");
      expect(readPageId((published as RpcReply).result)).toBeUndefined();
    } finally {
      process.env.PASEO_HOME = before;
    }
  });
  it("retains an unread legacy page before the first cleanup without retaining later browser-cache pages", async () => {
    const { mcpAnswer, readStoredPage, openHtmlPage, closeLocalServer } = await import("./html-tool");
    const { utimes } = await import("node:fs/promises");
    const before = process.env.PASEO_HOME;
    process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-pages-legacy-"));
    const root = join(process.env.PASEO_HOME, "plugin-cache", "morphise", "pages", "published");
    const id = "b".repeat(64);
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await mkdir(root, { recursive: true });
    await writeFile(join(root, `${id}.html`), "<p>Unread legacy publication</p>");
    await utimes(join(root, `${id}.html`), old, old);
    try {
      await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Starts migration and cleanup</p>", force: true } } }, { folder: undefined });
      await expect.poll(() => readdir(root)).not.toContain(`${id}.html`);
      expect((await readStoredPage({ id })).html).toBe("<p>Unread legacy publication</p>");
      const opened = await openHtmlPage({ html: "<p>Temporary browser page after migration</p>" });
      const browserId = /([0-9a-f]{64})\.html$/.exec(opened.url)![1]!;
      await utimes(join(root, `${browserId}.html`), old, old);
      await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Runs another cleanup</p>", force: true } } }, { folder: undefined });
      await expect.poll(() => readdir(root)).not.toContain(`${browserId}.html`);
      expect((await readStoredPage({ id: browserId })).html).toBeNull();
      expect((await readStoredPage({ id })).html).toBe("<p>Unread legacy publication</p>");
    } finally {
      await closeLocalServer();
      process.env.PASEO_HOME = before;
    }
  });
  it("leaves legacy sources unpruned after a conflicting copy and resumes migration after storage is repaired", async () => {
    const { mcpAnswer, readStoredPage } = await import("./html-tool");
    const { utimes } = await import("node:fs/promises");
    const before = process.env.PASEO_HOME;
    process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-pages-migration-retry-"));
    const root = join(process.env.PASEO_HOME, "plugin-cache", "morphise", "pages", "published");
    const lasting = join(root, "lasting");
    const id = "c".repeat(64);
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await mkdir(lasting, { recursive: true });
    await writeFile(join(root, `${id}.html`), "<p>Original legacy page</p>");
    await utimes(join(root, `${id}.html`), old, old);
    await writeFile(join(lasting, `${id}.html`), "<p>Conflicting copy</p>");
    try {
      const failed = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Cannot safely migrate yet</p>", force: true } } }, { folder: undefined });
      expect(failed).toMatchObject({ result: { isError: true } });
      expect(await readFile(join(root, `${id}.html`), "utf8")).toBe("<p>Original legacy page</p>");
      expect(await readFile(join(lasting, `${id}.html`), "utf8")).toBe("<p>Conflicting copy</p>");
      expect(await readdir(root)).not.toContain("lasting-migration-complete");
      await writeFile(join(lasting, `${id}.html`), "<p>Original legacy page</p>");
      const published = await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: { html: "<p>Resumes migration</p>", force: true } } }, { folder: undefined });
      expect(published).toMatchObject({ result: { isError: false } });
      expect(await readFile(join(root, "lasting-migration-complete"), "utf8")).toBe("complete\n");
      await expect.poll(() => readdir(root)).not.toContain(`${id}.html`);
      expect((await readStoredPage({ id })).html).toBe("<p>Original legacy page</p>");
    } finally {
      process.env.PASEO_HOME = before;
    }
  });
  it("keeps a preview for 24 hours and removes older ones when another is stored", async () => {
    const { mcpAnswer } = await import("./html-tool");
    const { utimes } = await import("node:fs/promises");
    const preview = async (html: string) => /Preview id: ([0-9a-f]{64})/.exec(((await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_preview", arguments: { html } } }, { folder: undefined })) as { result: { content: { text: string }[] } }).result.content[0]!.text)![1]!;
    const old = await preview("<p>Old</p>");
    const fresh = await preview("<p>Fresh</p>");
    const day = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(join(cache, "published", "previews", `${old}.html`), day, day);
    await preview("<p>Newest</p>");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const names = await readdir(join(cache, "published", "previews"));
    expect(names).not.toContain(`${old}.html`);
    expect(names).toContain(`${fresh}.html`);
  });
  it("does not label a failed stored-page read as a missing page", async () => {
    const { readStoredPage } = await import("./html-tool");
    const id = "e".repeat(64);
    await mkdir(join(cache, "published", `${id}.html`), { recursive: true });
    await expect(readStoredPage({ id })).rejects.toThrow();
  });
  it("adds itself to a new agent's config without dropping other servers, preapproved where the base provider allows", async () => {
    const { startHtmlTool, withHtmlTool, baseProvider } = await import("./html-tool");
    const tool = await startHtmlTool();
    expect(tool.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    const config = withHtmlTool({ provider: "claude", cwd: "/w", systemPrompt: "Base", mcpServers: { other: { type: "http", url: "x" } } }, tool);
    expect(Object.keys(config.mcpServers ?? {})).toEqual(["other", "morphise_pages"]);
    expect(config.mcpServers?.morphise_pages).toEqual({ type: "http", url: tool.url, headers: { Authorization: `Bearer ${tool.token}` }, alwaysLoad: true });
    expect(config.toolPolicy?.preapproved).toEqual([
      { kind: "mcp", server: "morphise_pages", tool: "html_render" },
      { kind: "mcp", server: "morphise_pages", tool: "html_guide" },
      { kind: "mcp", server: "morphise_pages", tool: "html_preview" },
    ]);
    expect(config.systemPrompt).toMatch(/^Base\n\n# HTML pages\nYou have an html_render tool/);
    // Proactive: agents draw without being asked when a page is clearer, for each kind of content, and keep text for short answers.
    expect(config.systemPrompt).toMatch(/When to use it\nDraw a page without being asked whenever it would be clearer than text/);
    for (const kind of ["Choices:", "Numbers:", "Structure:", "Interfaces:", "Results:", "Processes:"]) expect(config.systemPrompt).toContain(`- ${kind}`);
    expect(config.systemPrompt).toMatch(/Processes:[^\n]*Morphise\.player/);
    expect(config.systemPrompt).toMatch(/Keep text for a direct fact/);
    expect(config.systemPrompt).not.toMatch(/clearly helps/);
    // No headless browser in this cache: nothing to preview pages in.
    expect(config.systemPrompt).not.toMatch(/html_preview/);
    // Paseo refuses to create an agent on a provider without exact-tool preapprovals that has a toolPolicy.
    const omp = withHtmlTool({ provider: "omp", cwd: "/w" }, tool);
    expect(omp.toolPolicy).toBeUndefined();
    expect(omp.mcpServers?.morphise_pages?.type).toBe("http");
    // A configured provider gets its base's contract through a chain of extends; a custom ACP one gets none.
    const providers = { "claude-mobile": { extends: "claude" }, work: { extends: "claude-mobile" }, mine: { extends: "acp" }, loop: { extends: "loop" }, omp: {} };
    expect(["claude-mobile", "work", "mine", "loop", "omp", "codex"].map((id) => baseProvider(id, providers))).toEqual(["claude", "claude", "acp", "loop", "omp", "codex"]);
    expect(baseProvider("claude-mobile", undefined)).toBe("claude-mobile");
  });

  it("adds the tools once: on a config that has them (a stored agent Paseo re-creates), it only replaces the token", async () => {
    const { startHtmlTool, withHtmlTool } = await import("./html-tool");
    const tool = await startHtmlTool();
    const once = withHtmlTool({ provider: "claude", cwd: "/w", systemPrompt: "Base", toolPolicy: { preapproved: [{ kind: "mcp", server: "other", tool: "x" }] } }, tool);
    expect(withHtmlTool(once, tool)).toEqual(once);
    const renewed = withHtmlTool(once, { url: tool.url, token: "renewed" });
    expect(renewed).toEqual({ ...once, mcpServers: { morphise_pages: { ...once.mcpServers!.morphise_pages!, headers: { Authorization: "Bearer renewed" } } } });
  });

  it("answers MCP over HTTP: lists the tool, rejects broken pages, publishes and stores a good one", async () => {
    const { startHtmlTool, readStoredPage, keepStoredPage } = await import("./html-tool");
    const tool = await startHtmlTool();
    const post = (body: unknown, token = tool.token) =>
      fetch(tool.url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const ask = async (id: number, method: string, params?: unknown) => (await (await post({ jsonrpc: "2.0", id, method, params })).json()) as RpcReply;
    expect((await post({ jsonrpc: "2.0", id: 1, method: "initialize" }, "wrong")).status).toBe(403);
    expect((await fetch(tool.url)).status).toBe(405);
    expect((await ask(1, "initialize", { protocolVersion: "2025-06-18" })).result.serverInfo.name).toBe("morphise_pages");
    expect((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const tools = (await ask(2, "tools/list")).result.tools;
    expect(tools.map((listed) => listed.name)).toEqual(["html_render", "html_guide"]);
    // Every guide topic is offered in both descriptions, explainers included.
    for (const topic of ["reports", "charts", "tables", "diagrams", "images", "interactive", "mockups", "explainers"]) {
      expect(tools[0]!.description).toContain(topic);
      expect(tools[1]!.description).toContain(topic);
    }
    expect(tools[0]!.description).toMatch(/Processes:[^\n]*Morphise\.player/);
    expect(tools[0]!.description).toMatch(/call html_guide with the kind of page/);
    // The same guidance reaches chats created before a change, since this description is read live from the tool server.
    expect(tools[0]!.description).toMatch(/When to use it\nDraw a page without being asked whenever it would be clearer than text/);
    expect(tools[0]!.description).toContain("- Choices:");
    // Design rules reach every chat through the live description, within a fixed budget, since every chat pays for its length.
    expect(tools[0]!.description).toMatch(/\nDesign\n- Answer first/);
    expect(tools[0]!.description).toContain("html_guide reports includes the full example");
    expect(tools[0]!.description).not.toContain("charts/tables includes");
    expect(tools[0]!.description.length).toBeLessThanOrEqual(5900);
    const chartsGuide = (await ask(20, "tools/call", { name: "html_guide", arguments: { topic: "charts" } })).result;
    expect(chartsGuide.isError).toBe(false);
    expect(chartsGuide.content[0].text).toMatch(/Morphise\.chart/);
    // What the kit now does on its own, and what the agent should still do.
    expect(chartsGuide.content[0].text).toMatch(/tooltip/i);
    expect(chartsGuide.content[0].text).toMatch(/24 characters/);
    const interactiveGuide = (await ask(22, "tools/call", { name: "html_guide", arguments: { topic: "interactive" } })).result;
    expect(interactiveGuide.content[0].text).toMatch(/data-tip/);
    expect(interactiveGuide.content[0].text).toMatch(/Morphise\.player/);
    const explainersGuide = (await ask(23, "tools/call", { name: "html_guide", arguments: { topic: "explainers" } })).result;
    expect(explainersGuide.isError).toBe(false);
    expect(explainersGuide.content[0].text).toMatch(/Morphise\.player/);
    expect(explainersGuide.content[0].text).toMatch(/p = 0/);
    expect(tools[0]!.description).toMatch(/\.stat is a tile/);
    expect(tools[0]!.description).toMatch(/\.num right-aligns numbers in table cells/);
    const tablesGuide = (await ask(24, "tools/call", { name: "html_guide", arguments: { topic: "tables" } })).result.content[0].text;
    expect(tablesGuide).toMatch(/like the chat's own tables/);
    expect(tablesGuide).toMatch(/Cells hold plain text/);
    const mockupsGuide = (await ask(25, "tools/call", { name: "html_guide", arguments: { topic: "mockups" } })).result.content[0].text;
    expect(mockupsGuide).toMatch(/\.chip\.good, \.warn, \.bad or \.info/);
    expect(mockupsGuide).toMatch(/aria-selected="true"/);
    expect(mockupsGuide).toContain("--surface-2");
    const unknownGuide = (await ask(21, "tools/call", { name: "html_guide", arguments: { topic: "poems" } })).result;
    expect(unknownGuide.isError).toBe(true);
    expect(unknownGuide.content[0].text).toMatch(/charts, tables, diagrams, images, interactive, mockups, explainers/);
    expect((await ask(3, "tools/call", { name: "html_render", arguments: { title: "t", html: "<style>.a{height:100vh}</style>" } })).result.isError).toBe(true);
    // An agent created while the browser was installed can still call html_preview: it reports what html_render would reject, and never publishes.
    const previewed = (await ask(3, "tools/call", { name: "html_preview", arguments: { html: "<style>.a{height:100vh}</style>" } })).result;
    expect(previewed.isError).toBe(false);
    expect(previewed.content).toHaveLength(1);
    expect(previewed.content[0]!.text).toMatch(/The page wasn't published[\s\S]*html_render would reject it for:\n- The page uses a viewport height unit \(100vh\)/);
    const ok = (await ask(4, "tools/call", { name: "html_render", arguments: { title: "t", html: "<p>Use 12px, not 100vh or names like ovhd</p>", force: true } })).result;
    expect(ok.isError).toBe(false);
    expect(ok.content[0]!.text).toMatch(/^Shown to the reader/);
    // Stored under the id in the answer, for the chat to load when Paseo cuts the call's input; an unknown id is null.
    const id = readPageId(ok)!;
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(await readStoredPage({ id })).toEqual({ html: resourceSource("<p>Use 12px, not 100vh or names like ovhd</p>") });
    expect(await readStoredPage({ id: "0".repeat(64) })).toEqual({ html: null });
    // Save keeps a copy past the 30-day cleanup; a page that isn't stored can't be kept.
    expect(await keepStoredPage({ id, keep: true })).toEqual({ kept: true });
    expect(await keepStoredPage({ id: "0".repeat(64), keep: true })).toEqual({ kept: false });
    expect(await keepStoredPage({ id, keep: false })).toEqual({ kept: false });
    await expect(keepStoredPage({ id: "../x", keep: true })).rejects.toThrow(/Not a page id/);
    // An update names the page it replaces; the same page, an unknown id or a malformed one is refused.
    const update = async (html: string, replaces: string) => (await ask(6, "tools/call", { name: "html_render", arguments: { title: "t", html, force: true, replaces } })).result;
    const updated = await update("<p>Second version</p>", id);
    expect(updated.isError).toBe(false);
    expect(readReplaces(updated)).toBe(id);
    // The same page published again (a revert) gets an id of its own, so it can replace the version between.
    const reverted = await update("<p>Use 12px, not 100vh or names like ovhd</p>", readPageId(updated)!);
    expect(reverted.isError).toBe(false);
    expect(readPageId(reverted)).not.toBe(id);
    expect((await update("<p>Third</p>", "f".repeat(64))).content[0]!.text).toMatch(/No page f+ is stored/);
    expect((await update("<p>Third</p>", "page-1")).isError).toBe(true);
    // A page restyling what the kit draws is rejected even with no headless browser, says why, and goes out with force; html_preview lists it.
    const restyled = '<table><tr><td style="color:#f00">x</td></tr></table>';
    const rejected = (await ask(7, "tools/call", { name: "html_render", arguments: { title: "t", html: restyled } })).result;
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]!.text).toMatch(/<td> sets color/);
    expect((await ask(8, "tools/call", { name: "html_render", arguments: { title: "t", html: restyled, force: true } })).result.isError).toBe(false);
    expect((await ask(9, "tools/call", { name: "html_preview", arguments: { html: restyled } })).result.content[0]!.text).toMatch(/html_render would reject it for:\n- <td> sets color/);
    // The description tells agents the kit draws every element like the chat, and names the third surface.
    expect(tools[0]!.description).toMatch(/Don't style text, headings, links, lists, quotes, code, tables, chips, cards, stats, buttons or inputs/);
    expect(tools[0]!.description).toContain("--surface-2");
    expect(tools[0]!.description).toMatch(/\.chip\.good, \.warn, \.bad or \.info/);
    const publish = async (html: string) => (await ask(5, "tools/call", { name: "html_render", arguments: { title: "t", html, force: true } })).result;
    expect((await publish('<div style="min-height:100dvh"></div>')).content[0]!.text).toMatch(/viewport height unit \(100dvh\)/);
    expect((await publish("<script>\nconst a = {;\n</script>")).content[0]!.text).toMatch(/^Script 1 has a syntax error on its line 2/);
    expect((await publish('<script type="module">import x from "https://x"</script><script type="application/json">{"a":</script>')).isError).toBe(false);
    // This token is the shared one agents created before per-agent tokens hold: their pages' local images are neither read nor checked.
    const missing = await publish('<img src="/nope/missing.png">');
    expect(missing.isError).toBe(false);
    expect(missing.content[0]!.text).toContain(LEGACY_NOTE);
    expect((await publish(`<img src="${join(process.cwd(), "morphise.png")}">`)).isError).toBe(false);
    // An agent with its own token gets its images checked inside its folder.
    const { issueAgentToken } = await import("./agent-folders");
    const own = callAs(tool.url, await issueAgentToken(process.cwd()));
    expect((await own("html_render", '<img src="/nope/missing.png">')).content[0]!.text).toMatch(/could not be read inside your working folder: \/nope\/missing\.png/);
    const inside = await own("html_render", `<img src="${join(process.cwd(), "morphise.png")}">`);
    expect(inside.isError).toBe(false);
    expect(inside.content[0]!.text).not.toContain(LEGACY_NOTE);
  });

  it("serves a page for the system browser under its hash only, sandboxed, and keeps its address across a restart", async () => {
    const { startHtmlTool, openHtmlPage, closeLocalServer, localServerUsedBefore } = await import("./html-tool");
    const tool = await startHtmlTool();
    const { url } = await openHtmlPage({ html: "<p>hi</p>" });
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{64}\.html$/);
    const page = await fetch(url);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe("<p>hi</p>");
    expect(page.headers.get("content-security-policy")).toMatch(/^sandbox allow-scripts/);
    expect(page.headers.get("content-security-policy")).toContain(`; ${PAGE_POLICY}`);
    // The token in it lets any local process call the tools as an agent.
    expect((await stat(join(cache, "server.json"))).mode & 0o777).toBe(0o600);
    expect((await fetch(new URL("/../server.json", url))).status).toBe(404);
    expect((await fetch(url.replace(/[0-9a-f]{64}/, "0".repeat(64)))).status).toBe(404);
    expect(await localServerUsedBefore()).toBe(true);
    await closeLocalServer();
    expect(await startHtmlTool()).toEqual(tool);
  });
});

describe("which local images a tool call may open", () => {
  let base = "";
  let work = "";
  let outside = "";
  let png: Buffer;
  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "morphise-pages-images-"));
    work = join(base, "work");
    outside = join(base, "outside");
    await mkdir(work);
    await mkdir(outside);
    png = await readFile(join(process.cwd(), "morphise.png"));
    await writeFile(join(work, "inside.png"), png);
  });
  afterAll(() => rm(base, { recursive: true, force: true }));

  it("refuses a call without a bearer token the server knows", async () => {
    const { startHtmlTool } = await import("./html-tool");
    const { issueAgentToken } = await import("./agent-folders");
    const tool = await startHtmlTool();
    const ping = async (headers: Record<string, string>) =>
      (await fetch(tool.url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) })).status;
    expect(await ping({})).toBe(403);
    expect(await ping({ Authorization: "" })).toBe(403);
    expect(await ping({ Authorization: "Bearer " })).toBe(403);
    expect(await ping({ Authorization: "Bearer short" })).toBe(403);
    expect(await ping({ Authorization: `Bearer ${"0".repeat(tool.token.length)}` })).toBe(403);
    expect(await ping({ Authorization: tool.token })).toBe(403);
    expect(await ping({ Authorization: `Bearer ${tool.token}` })).toBe(200);
    expect(await ping({ Authorization: `Bearer ${await issueAgentToken(work)}` })).toBe(200);
  });

  it("opens an agent's page images only inside its folder, and answers the same whether an outside image exists or not", async () => {
    const { startHtmlTool } = await import("./html-tool");
    const { issueAgentToken } = await import("./agent-folders");
    const tool = await startHtmlTool();
    const call = callAs(tool.url, await issueAgentToken(work));
    expect((await call("html_render", `<img src="${join(work, "inside.png")}">`)).isError).toBe(false);
    const secret = join(outside, "secret.png");
    await symlink(secret, join(work, "out.png"));
    for (const path of [secret, `${work}/../outside/secret.png`, join(work, "out.png")]) {
      const page = `<p>x</p><img src="${path}">`;
      await writeFile(secret, png);
      touched.length = 0;
      const exists = [await call("html_render", page), await call("html_preview", page)];
      expect(touched.filter((asked) => asked.startsWith(outside))).toEqual([]);
      await rm(secret);
      const missing = [await call("html_render", page), await call("html_preview", page)];
      expect(JSON.stringify(missing)).toBe(JSON.stringify(exists));
      expect(exists[0]!.isError).toBe(true);
      expect(exists[0]!.content[0]!.text).toBe(`These local images could not be read inside your working folder: ${path}. Use absolute paths to image files inside it, or remove them.`);
      expect(exists[1]!.content[0]!.text).toContain(`could not be read inside your working folder: ${path}`);
    }
  });

  it("checks a page published from a preview against the publishing agent's own folder", async () => {
    const { startHtmlTool } = await import("./html-tool");
    const { issueAgentToken } = await import("./agent-folders");
    const tool = await startHtmlTool();
    const rpc = (token: string) => async (name: string, args: Record<string, unknown>) =>
      ((await (await fetch(tool.url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: args } }) })).json()) as RpcReply).result;
    // Previewed with the shared token, which checks no images; published by an agent whose folder doesn't hold the image.
    const legacy = rpc(tool.token);
    await writeFile(join(outside, "preview.png"), png);
    const previewed = await legacy("html_preview", { html: `<p>x</p><img src="${join(outside, "preview.png")}">` });
    const previewId = /Preview id: ([0-9a-f]{64})/.exec(previewed.content[0]!.text)![1];
    const published = await rpc(await issueAgentToken(work))("html_render", { title: "t", preview: previewId, force: true });
    expect(published.isError).toBe(true);
    expect(published.content[0]!.text).toContain("could not be read inside your working folder");
  });

  it("opens and looks up no local image for a chat holding the shared token, and says so when it publishes", async () => {
    const { startHtmlTool } = await import("./html-tool");
    const tool = await startHtmlTool();
    const call = callAs(tool.url, tool.token);
    await writeFile(join(outside, "legacy.png"), png);
    const page = `<p>x</p><img src="${join(work, "inside.png")}"><img src="${join(outside, "legacy.png")}"><img src="/nope/missing.png">`;
    touched.length = 0;
    const published = await call("html_render", page, false);
    const previewed = await call("html_preview", page);
    expect(touched.filter((asked) => asked.startsWith(base) || asked.startsWith("/nope"))).toEqual([]);
    expect(published.isError).toBe(false);
    expect(published.content[0]!.text).toContain(LEGACY_NOTE);
    expect(previewed.content[0]!.text).toContain("Source checks pass; runtime layout check unavailable.");
    expect(previewed.content[0]!.text).toContain(LEGACY_NOTE);
    // Without local images there is nothing to note.
    expect((await call("html_render", "<p>x</p>")).content[0]!.text).not.toContain(LEGACY_NOTE);
  });

  it("inlines only images inside the calling agent's folder for the layout check, and none for a chat without one", async () => {
    const { inlineLocalImages } = await import("./page-check");
    const secret = join(outside, "inline.png");
    await writeFile(secret, png);
    const page = `<img src="${join(work, "inside.png")}"><img src="${secret}">`;
    touched.length = 0;
    const inlined = await inlineLocalImages(page, work);
    expect(inlined).toBe(`<img src="data:image/png;base64,${png.toString("base64")}"><img src="${secret}">`);
    expect(touched.filter((asked) => asked.startsWith(outside))).toEqual([]);
    touched.length = 0;
    expect(await inlineLocalImages(page, undefined)).toBe(page);
    expect(touched).toEqual([]);
  });
});

describe("an agent folder store that cannot be read at start", () => {
  it("is set aside and logged; calls with a per-agent token are refused, calls with the shared token still work", async () => {
    await (await import("./html-tool")).closeLocalServer();
    const before = process.env.PASEO_HOME;
    process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-pages-corrupt-"));
    const pages = join(process.env.PASEO_HOME, "plugin-cache", "morphise", "pages");
    await mkdir(pages, { recursive: true });
    await writeFile(join(pages, "agent-folders.json"), "{not json");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.resetModules();
    const { startHtmlTool, closeLocalServer } = await import("./html-tool");
    try {
      const tool = await startHtmlTool();
      const ping = async (token: string) =>
        (await fetch(tool.url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) })).status;
      expect(await ping("1".repeat(tool.token.length))).toBe(403);
      expect(await ping(tool.token)).toBe(200);
      expect((await readdir(pages)).filter((name) => /^agent-folders\.json\.corrupt-\d+$/.test(name))).toHaveLength(1);
      expect(warn.mock.calls.some(([line]) => String(line).includes("set aside"))).toBe(true);
    } finally {
      await closeLocalServer();
      warn.mockRestore();
      process.env.PASEO_HOME = before;
    }
  });
});

describe("the headless browser", () => {
  it("is missing in a fresh cache; Remove deletes every version; a download that fails its pinned hash leaves nothing", async () => {
    const { installHeadlessShell, removeHeadlessShell, shellStatus, staleShell } = await import("./headless-shell");
    expect(shellStatus().state).toMatch(/^(missing|unsupported)$/);
    // Only an older version left behind: it was downloaded once, so a new one is fetched without asking.
    const old = join(cache, "chrome-headless-shell", "1.0.0");
    await mkdir(old, { recursive: true });
    expect(staleShell()).toBe(shellStatus().state !== "unsupported");
    await removeHeadlessShell();
    expect(await stat(old).then(() => true, () => false)).toBe(false);
    expect(staleShell()).toBe(false);
    if (shellStatus().state === "unsupported") return;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response("not the shell");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await installHeadlessShell();
    } finally {
      globalThis.fetch = realFetch;
      warn.mockRestore();
    }
    expect(shellStatus().state).toBe("failed");
    expect(shellStatus().error).toMatch(/doesn't match its pinned hash/);
    expect(await readdir(join(cache, "chrome-headless-shell"))).toEqual([]);
  });

  it("leaves a page unchecked while it is not installed", async () => {
    const { checkPage } = await import("./page-check");
    expect(await checkPage("<p>x</p>", undefined)).toBeUndefined();
  });
});

// A page may arrange itself, but the kit draws text, tables and controls like the chat; these are the ways a page's own CSS could still
// restyle them, which html_render rejects (forceable) whether or not the layout check can run.
describe("a page restyling what the kit draws", () => {
  it.each([
    ["!important in its CSS", "<style>td{color:red!important}</style>", /uses !important/],
    ["!important inline", '<p style="color:red !important">x</p>', /uses !important/],
    ["an inline look on a cell", '<table><tr><td style="color:#f00">x</td></tr></table>', /<td> sets color/],
    ["an inline look inside a cell", '<table><tr><td><span style="background:#2a3;border-radius:999px">OK</span></td></tr></table>', /<span> \(in a table cell\) sets background/],
    ["an inline look on a heading", '<h2 style="font-size:30px">x</h2>', /<h2> sets font-size/],
    ["an inline look on a chip", '<span class="chip good" style="border:0">x</span>', /<span class="chip good"> sets border/],
    ["an inline look on a button", '<button style="padding:0">x</button>', /<button> sets padding/],
    ["unbalanced braces", "<style>p{color:red}}td{color:red}</style>", /unbalanced braces/],
  ])("rejects %s", async (_, html, problem) => {
    const { ownLookProblems } = await import("./html-tool");
    expect(ownLookProblems(html).join("\n")).toMatch(problem);
  });
  it.each([
    ["layout inline", '<div class="grid" style="grid-template-columns:1fr 2fr;gap:8px"><div class="card" style="width:50%">x</div></div>'],
    ["a heatmap cell", '<table><tr><td style="background:#3987e5">x</td><th style="background-color:#eee">y</th></tr></table>'],
    ["a drawing's colours", '<svg><rect style="fill:red;stroke:blue"/></svg><div style="color:red">free text</div>'],
    ["!important in a script or a comment", "<script>el.style.setProperty('color','red','important')</script><!-- td{color:red!important} -->"],
    ["a closed cell, then free text", '<table><tr><td>x</td></tr></table><p style="color:red">after</p>'],
  ])("accepts %s", async (_, html) => {
    const { ownLookProblems } = await import("./html-tool");
    expect(ownLookProblems(html)).toEqual([]);
  });
  it("finds nothing in the pages agents published before this rule", async () => {
    const { ownLookProblems } = await import("./html-tool");
    const stored = '<style>.c{display:inline-block;padding:1px 7px;border-radius:999px}td.pl{font-weight:600}</style><div class="grid" style="grid-template-columns:repeat(3,1fr)"><div class="stat" style="gap:2px"></div></div><table><tr><td class="pl"><span class="c y">yes</span></td></tr></table>';
    expect(ownLookProblems(stored)).toEqual([]);
  });
});
