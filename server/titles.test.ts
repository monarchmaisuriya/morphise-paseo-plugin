import { describe, expect, it, vi } from "vitest";
import { DEFAULT_TITLE_PROMPT } from "../shared/agent-titles";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTitleJobs, generateTitle, TITLE_HELPER, TITLE_JOB_DEADLINE_MS, type TitlePaseo, titleWorkersDir } from "./titles";

function fakePaseo(reply: { status: string; error: string | null; lastMessage: string | null }, providers: unknown = {}) {
  const archive = vi.fn(async () => undefined);
  const create = vi.fn(async (_options: Parameters<TitlePaseo["agents"]["create"]>[0]) => ({ waitForFinish: async () => reply, archive }));
  const entries = [{ item: { type: "user_message", text: "Fix the login timeout in auth" } }, { item: { type: "assistant_message", text: "Done: raised it to 30 s." } }];
  const paseo: TitlePaseo = {
    agents: {
      ref: () => ({ refresh: async () => undefined, current: () => ({ provider: "claude/claude-opus-5-5", model: "claude-opus-5-5", cwd: "/repo" }), timeline: { refetch: async () => ({ entries }) } }),
      create,
    },
    config: { get: async () => ({ config: { providers } }) },
  };
  return { paseo, create, archive };
}

const settings = (patch: Partial<{ provider: string; model: string; prompt: string }> = {}) => async () => ({ provider: "", model: "", prompt: DEFAULT_TITLE_PROMPT, ...patch });

describe("title generation", () => {
  it("asks a hidden helper with the chat's own model in a folder of its own, applies its title, and cleans up", async () => {
    const { paseo, create, archive } = fakePaseo({ status: "idle", error: null, lastMessage: '"Raise login timeout"' });
    const rename = vi.fn(async () => null);
    const remove = vi.fn(async () => undefined);
    expect(await generateTitle("a1", paseo, { readSettings: settings(), rename, workdir: async () => ({ path: "/tmp/morphise-title-x", remove }) })).toBe("Raise login timeout");
    // Never the chat's project: the helper reads chat text and its "no tools" is only a request. Its mode asks before any tool runs, and
    // nobody answers a hidden agent; Morphise's own hooks know it by its metadata.
    expect(create.mock.calls[0]?.[0]).toMatchObject({ config: { provider: "claude/claude-opus-5-5", modeId: "default" }, cwd: "/tmp/morphise-title-x", background: true, metadata: { [TITLE_HELPER]: true } });
    expect(create.mock.calls[0]?.[0].prompt).toContain("Fix the login timeout in auth");
    // A one-line title needs none of the user's setup: no CLAUDE.md, and only the MCP servers given (none).
    expect(create.mock.calls[0]?.[0]).toMatchObject({ config: { mcpServers: {}, options: { extraArgs: { "strict-mcp-config": null } } }, env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" } });
    expect(rename).toHaveBeenCalledWith("a1", "Raise login timeout");
    expect(archive).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("reads the first message from the chat's oldest page when the chat is longer than one page", async () => {
    const { paseo, create } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    const tail = { entries: [{ item: { type: "user_message", text: "A later message" } }, { item: { type: "assistant_message", text: "Latest" } }], hasOlder: true, epoch: "e1", window: { minSeq: 500 } };
    const head = { entries: [{ item: { type: "user_message", text: "The very first message" } }] };
    const refetch = vi.fn(async (options: { direction: string }) => (options.direction === "tail" ? tail : head));
    paseo.agents.ref = () => ({ refresh: async () => undefined, current: () => ({ provider: "claude", model: null, cwd: "/repo" }), timeline: { refetch } });
    await generateTitle("a1", paseo, { readSettings: settings(), rename: async () => null, workdir: async () => ({ path: "/tmp/x", remove: async () => undefined }) });
    expect(refetch).toHaveBeenLastCalledWith({ direction: "before", cursor: { epoch: "e1", seq: 540 }, limit: 40 });
    expect(create.mock.calls[0]?.[0].prompt).toContain("The very first message");
  });

  it("uses the chosen provider and model, and archives the helper even when it fails", async () => {
    const { paseo, create, archive } = fakePaseo({ status: "error", error: "rate limited", lastMessage: null });
    await expect(generateTitle("a1", paseo, { readSettings: settings({ provider: "codex", model: "gpt-5-mini" }), rename: async () => null })).rejects.toThrow("rate limited");
    expect(create.mock.calls[0]?.[0].config).toEqual({ provider: "codex/gpt-5-mini", modeId: "auto" });
    expect(archive).toHaveBeenCalledTimes(1);
  });

  it("picks the asking mode through a configured provider's base, and leaves other providers on their own default", async () => {
    const derived = fakePaseo({ status: "idle", error: null, lastMessage: "Title" }, { work: { extends: "claude" } });
    await generateTitle("a1", derived.paseo, { readSettings: settings({ provider: "work" }), rename: async () => null, workdir: async () => ({ path: "/tmp/x", remove: async () => undefined }) });
    expect(derived.create.mock.calls[0]?.[0].config).toEqual({ provider: "work", modeId: "default", options: { extraArgs: { "strict-mcp-config": null } }, mcpServers: {} });
    const other = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    await generateTitle("a1", other.paseo, { readSettings: settings({ provider: "opencode" }), rename: async () => null, workdir: async () => ({ path: "/tmp/x", remove: async () => undefined }) });
    expect(other.create.mock.calls[0]?.[0].config).toEqual({ provider: "opencode" });
  });

  it("runs the helper in Morphise's own workers folder under plugin-data, which other plugins leave bare, and removes it after", async () => {
    const home = process.env.PASEO_HOME;
    process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-title-home-"));
    try {
      const { paseo, create } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
      await generateTitle("a1", paseo, { readSettings: settings(), rename: async () => null });
      const cwd = create.mock.calls[0]?.[0].cwd ?? "";
      expect(titleWorkersDir()).toBe(join(process.env.PASEO_HOME, "plugin-data", "morphise", "workers"));
      expect(cwd.startsWith(`${titleWorkersDir()}/title-`)).toBe(true);
    } finally {
      if (home === undefined) delete process.env.PASEO_HOME;
      else process.env.PASEO_HOME = home;
    }
  });

  it("reports a rename the CLI refused", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    await expect(generateTitle("a1", paseo, { readSettings: settings(), rename: async () => "paseo: command not found" })).rejects.toThrow("command not found");
  });

  it("runs as a job the app polls until it finishes", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Raise login timeout" });
    const jobs = createTitleJobs({ readSettings: settings(), rename: async () => null, newId: () => "j1" });
    expect(jobs.start("a1", paseo)).toEqual({ jobId: "j1" });
    expect(jobs.status("j1")).toEqual({ state: "running" });
    await vi.waitFor(() => expect(jobs.status("j1")).toEqual({ state: "done", title: "Raise login timeout" }));
    expect(jobs.status("unknown").state).toBe("failed");
  });
  it("observes before sending and exposes partial title text without applying it", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Final title" });
    const order: string[] = [];
    let emit!: (update: { event: { type: string; item?: { type?: string; text?: string } } }) => void;
    let finish!: () => void;
    paseo.agents.create = async (options) => { expect(options.prompt).toBeUndefined(); return {
      archive: async () => { order.push("archive"); },
      send: async () => { order.push("send"); },
      timeline: { subscribe: (listener) => { emit = listener; order.push("subscribe"); return Object.assign(() => { order.push("unsubscribe"); }, { ready: Promise.resolve().then(() => { order.push("ready"); }) }); } },
      waitForFinish: () => new Promise((resolve) => { finish = () => resolve({ status: "idle", error: null, lastMessage: "Final title" }); }),
    }; };
    const rename = vi.fn(async () => null);
    const jobs = createTitleJobs({ readSettings: settings(), rename, newId: () => "stream", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true, true);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    expect(order).toEqual(["subscribe", "ready", "send"]);
    emit({ event: { type: "timeline", item: { type: "assistant_message", text: "Partial" } } });
    expect(jobs.status("stream")).toEqual({ state: "running", draft: "Partial" });
    emit({ event: { type: "timeline", item: { type: "assistant_message", text: " draft" } } });
    expect(jobs.status("stream")).toEqual({ state: "running", draft: "Partial draft" });
    expect(rename).not.toHaveBeenCalled();
    finish();
    await vi.waitFor(() => expect(jobs.status("stream")).toEqual({ state: "done", title: "Final title", preview: true, applied: false }));
    expect(order).toEqual(["subscribe", "ready", "send", "unsubscribe", "archive"]);
  });
  it("archives and releases a helper when stream setup fails before a prompt is sent", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    const archived = vi.fn(async () => undefined), released = vi.fn(), send = vi.fn(async () => undefined);
    paseo.agents.create = async () => ({ archive: archived, send, waitForFinish: async () => ({ status: "idle", error: null, lastMessage: "Title" }), timeline: { subscribe: () => Object.assign(released, { ready: Promise.reject(new Error("Observation denied")) }) } });
    const jobs = createTitleJobs({ readSettings: settings(), rename: async () => null, newId: () => "failed-stream", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true, true);
    await vi.waitFor(() => expect(jobs.status("failed-stream")).toEqual({ state: "failed", error: "Observation denied" }));
    expect(send).not.toHaveBeenCalled();
    expect(archived).toHaveBeenCalledOnce();
    expect(released).toHaveBeenCalledOnce();
  });
  it("fails a post-send interrupted stream and releases the helper rather than applying partial text", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    let emit!: (update: { event: { type: string; error?: string } }) => void;
    let sent = false;
    const released = vi.fn(), archived = vi.fn(async () => undefined), rename = vi.fn(async () => null);
    paseo.agents.create = async () => ({ archive: archived, send: async () => { sent = true; }, timeline: { subscribe: (listener) => { emit = listener; return Object.assign(released, { ready: Promise.resolve() }); } }, waitForFinish: () => new Promise(() => {}) });
    const jobs = createTitleJobs({ readSettings: settings(), rename, newId: () => "interrupted", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true, true);
    await vi.waitFor(() => expect(sent).toBe(true));
    emit({ event: { type: "subscription_restored" } });
    await vi.waitFor(() => expect(jobs.status("interrupted")).toMatchObject({ state: "failed", error: expect.stringContaining("interrupted") }));
    expect(released).toHaveBeenCalledOnce();
    expect(archived).toHaveBeenCalledOnce();
    expect(rename).not.toHaveBeenCalled();
  });
  it("cancels a pending stream observation at the job deadline without sending or renaming", async () => {
    vi.useFakeTimers();
    try {
      const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
      const archived = vi.fn(async () => undefined), released = vi.fn(), send = vi.fn(async () => undefined), rename = vi.fn(async () => null);
      paseo.agents.create = async () => ({ archive: archived, send, waitForFinish: async () => ({ status: "idle", error: null, lastMessage: "Title" }), timeline: { subscribe: () => Object.assign(released, { ready: new Promise<void>(() => {}) }) } });
      const jobs = createTitleJobs({ readSettings: settings(), rename, newId: () => "deadline-stream", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
      jobs.start("a1", paseo, true, true);
      await vi.advanceTimersByTimeAsync(TITLE_JOB_DEADLINE_MS);
      expect(jobs.status("deadline-stream")).toMatchObject({ state: "failed" });
      expect(send).not.toHaveBeenCalled();
      expect(rename).not.toHaveBeenCalled();
      expect(released).toHaveBeenCalledOnce();
      expect(archived).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });
  it("fails visibly and retains the worker folder when helper archive confirmation times out", async () => {
    vi.useFakeTimers();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
      paseo.agents.create = async () => ({ archive: () => new Promise(() => {}), waitForFinish: async () => ({ status: "idle", error: null, lastMessage: "Title" }) });
      const remove = vi.fn(async () => undefined);
      const jobs = createTitleJobs({ readSettings: settings(), rename: async () => null, newId: () => "archive-timeout", workdir: async () => ({ path: "/tmp/title-test", remove }) });
      jobs.start("a1", paseo, true);
      await vi.advanceTimersByTimeAsync(15000);
      expect(jobs.status("archive-timeout")).toEqual({ state: "failed", error: "Title helper archive was not confirmed within 15 seconds" });
      expect(remove).not.toHaveBeenCalled();
    } finally { warning.mockRestore(); vi.useRealTimers(); }
  });

  it("previews a title without renaming, then applies and undoes only its own unchanged title", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Proposed title" });
    let title = "Original title";
    const current = paseo.agents.ref("a1").current()!;
    paseo.agents.ref = () => ({ refresh: async () => undefined, current: () => ({ ...current, title }), timeline: { refetch: async () => ({ entries: [{ item: { type: "user_message", text: "Fix login" } }] }) } });
    const rename = vi.fn(async (_id: string, next: string) => { title = next; return null; });
    const jobs = createTitleJobs({ readSettings: settings(), rename, newId: () => "proposal", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true);
    await vi.waitFor(() => expect(jobs.status("proposal")).toEqual({ state: "done", title: "Proposed title", preview: true, applied: false }));
    expect(title).toBe("Original title");
    expect(rename).not.toHaveBeenCalled();
    await jobs.apply("proposal", paseo);
    expect(title).toBe("Proposed title");
    expect(jobs.status("proposal")).toMatchObject({ applied: true });
    await expect(jobs.apply("proposal", paseo)).rejects.toThrow("already applied");
    title = "Edited after apply";
    await expect(jobs.undo("proposal", paseo)).rejects.toThrow("changed");
    expect(title).toBe("Edited after apply");
    title = "Proposed title";
    await jobs.undo("proposal", paseo);
    expect(title).toBe("Original title");
    expect(jobs.status("proposal")).toMatchObject({ applied: false });
    title = "Manual title";
    await expect(jobs.apply("proposal", paseo)).rejects.toThrow("changed");
    expect(title).toBe("Manual title");
  });

  it("rejects duplicate generation for the same agent while its helper is pending", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    let finish!: () => void;
    paseo.agents.create = async () => ({ waitForFinish: () => new Promise((resolve) => { finish = () => resolve({ status: "idle", error: null, lastMessage: "Title" }); }), archive: async () => undefined });
    const jobs = createTitleJobs({ readSettings: settings(), rename: async () => null, newId: () => "pending", workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true);
    expect(() => jobs.start("a1", paseo, true)).toThrow("already being generated");
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    finish();
    await vi.waitFor(() => expect(jobs.status("pending").state).toBe("done"));
  });

  it("expires proposals when polled and refuses an expired apply", async () => {
    const { paseo } = fakePaseo({ status: "idle", error: null, lastMessage: "Title" });
    let clock = 0;
    const jobs = createTitleJobs({ readSettings: settings(), rename: async () => null, newId: () => "expired", now: () => clock, workdir: async () => ({ path: "/tmp/title-test", remove: async () => undefined }) });
    jobs.start("a1", paseo, true);
    await vi.waitFor(() => expect(jobs.status("expired").state).toBe("done"));
    clock = 600001;
    expect(jobs.status("expired")).toMatchObject({ state: "failed" });
    await expect(jobs.apply("expired", paseo)).rejects.toThrow("unavailable");
  });

  it("fails a job that is still running at its deadline, and a helper created after it is archived without renaming", async () => {
    vi.useFakeTimers();
    try {
      const { paseo, archive } = fakePaseo({ status: "idle", error: null, lastMessage: "Late title" });
      let created!: () => void;
      const create = paseo.agents.create;
      paseo.agents.create = (options) => new Promise((resolve) => (created = () => resolve(create(options))));
      const rename = vi.fn(async () => null);
      const jobs = createTitleJobs({ readSettings: settings(), rename, newId: () => "j1", workdir: async () => ({ path: "/tmp/x", remove: async () => undefined }) });
      jobs.start("a1", paseo);
      await vi.advanceTimersByTimeAsync(TITLE_JOB_DEADLINE_MS - 1);
      expect(jobs.status("j1")).toEqual({ state: "running" });
      await vi.advanceTimersByTimeAsync(1);
      expect(jobs.status("j1")).toEqual({ state: "failed", error: expect.stringMatching(/took too long/) });
      created();
      await vi.waitFor(() => expect(archive).toHaveBeenCalledTimes(1));
      expect(rename).not.toHaveBeenCalled();
      expect(jobs.status("j1").state).toBe("failed");
    } finally {
      vi.useRealTimers();
    }
  });
});
