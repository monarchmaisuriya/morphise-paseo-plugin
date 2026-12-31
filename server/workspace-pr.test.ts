import { describe, expect, it, vi } from "vitest";
import { REFRESH_MS, createWorkspacePrRecorder, type WorkspacePrDeps, type WorkspacePrPaseo } from "./workspace-pr";
import { INDEPENDENT_BRANCH_KEY, WORKSPACE_PR_KEY } from "../shared/workspace-pr";

const REPO = "DTSL/forms-backend-v2";
const url = (number: number, repo = REPO) => `https://github.com/${repo}/pull/${number}`;
const reply = (text: string, turnId = "t1", timestamp = "2026-12-14T13:30:00.000Z") => ({ turnId, timestamp, item: { type: "assistant_message", text } });
const view = (number: number, state = "MERGED") => JSON.stringify({ number, url: url(number), title: `PR ${number}`, state, isDraft: false, reviewDecision: "APPROVED", mergeable: "UNKNOWN", statusCheckRollup: [] });

function setup(options: { entries?: unknown[]; agents?: { id: string; workspaceId: string; status: string; background?: boolean }[]; logs?: Record<string, unknown[]>; state?: string; workspace?: Record<string, unknown> | null; repositories?: WorkspacePrDeps["independentRepositories"]; branch?: WorkspacePrDeps["branch"] } = {}) {
  let metadata: Record<string, unknown> = {};
  const writes: unknown[] = [];
  const timers: { run(): void; ms: number }[] = [];
  const refetch = vi.fn(async (_options: unknown) => ({ entries: (options.entries ?? []) as { turnId?: string | null; timestamp?: string | null; item: unknown }[] }));
  const gh = vi.fn(async (_cwd: string, args: string[]) => args[0] === "repo" ? `${REPO}\n` : view(Number(args[2]!.split("/").pop()), options.state));
  const paseo: WorkspacePrPaseo = {
    workspaces: { ref: () => ({
      refresh: async () => options.workspace === null ? null : { workspaceDirectory: "/repo", archivingAt: null, metadata, ...options.workspace },
      setMetadata: async (patch) => { metadata = { ...metadata, ...patch }; writes.push(patch[WORKSPACE_PR_KEY as never]); },
    }) },
    agents: {
      ref: () => ({ timeline: { refetch } }),
      list: async () => ({ entries: (options.agents ?? []).map((agent) => ({ agent: { provider: "claude", cwd: "/repo", ...agent } })), pageInfo: { hasMore: false } }),
    },
  };
  const deps: WorkspacePrDeps = { gh, directoryExists: () => true, now: () => Date.parse("2026-12-14T13:40:00Z"), setTimer: (run, ms) => { const timer = { run: () => { timers.splice(timers.indexOf(timer), 1); run(); }, ms }; timers.push(timer); return timer; }, clearTimer: (timer) => { timers.splice(timers.indexOf(timer as never), 1); }, log: vi.fn(), readLog: vi.fn(async (listed) => (options.logs?.[listed.id] ?? []) as never) };
  const recorder = createWorkspacePrRecorder(deps);
  deps.independentRepositories = options.repositories;
  deps.branch = options.branch;
  return { recorder, paseo, gh, refetch, writes, timers, deps, branch: () => metadata[INDEPENDENT_BRANCH_KEY], stored: () => metadata[WORKSPACE_PR_KEY] as { number: number; state: string } | undefined };
}
const agent = { id: "a1", workspaceId: "w1", background: false };

describe("workspace pull request recorder", () => {
  it("matches independent-project links against the member checkout rather than the anchor", async () => {
    const { recorder, paseo, stored, gh, branch } = setup({
      workspace: { projectRootPath: "/anchor" },
      repositories: async () => ({ branch: "feature/sidebar", directories: ["/repo/api", "/repo/web"] }),
      entries: [reply(url(7)), reply(url(8, "unrelated/repo"))],
    });
    gh.mockImplementation(async (cwd, args) => args[0] === "repo" ? (cwd === "/repo/api" ? REPO : "owner/web") : view(7));
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    expect(branch()).toBe("feature/sidebar");
    expect(stored()?.number).toBe(7);
    expect(gh).toHaveBeenCalledWith("/repo/api", ["pr", "view", url(7), "--json", expect.any(String)]);
    expect(gh.mock.calls.every(([cwd]) => cwd !== "/repo")).toBe(true);
  });

  it("finds an existing member branch PR on startup even when no chat linked it", async () => {
    const { recorder, paseo, gh, stored } = setup({
      workspace: { projectRootPath: "/anchor" },
      agents: [{ id: "a1", workspaceId: "w1", status: "idle" }],
      repositories: async () => ({ branch: "feature/sidebar", directories: ["/repo/api"] }),
      branch: async () => "feature/actual",
    });
    gh.mockResolvedValue(view(9));
    await recorder.use(paseo);
    expect(stored()?.number).toBe(9);
    expect(gh).toHaveBeenCalledWith("/repo/api", ["pr", "view", "feature/actual", "--json", expect.any(String)]);
  });
  it("records the newest pull request a turn linked in the checkout's repository", async () => {
    const { recorder, paseo, stored, gh } = setup({ entries: [reply(`opened ${url(1017)} after ${url(993)}`), reply(url(2747, "DTSL/tf-org-sync"))] });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    expect(stored()).toMatchObject({ number: 993, state: "merged" });
    expect(gh).toHaveBeenCalledWith("/repo", ["pr", "view", url(993), "--json", expect.any(String)]);
  });

  it("ignores links from other turns, the user, background agents and other repositories", async () => {
    const { recorder, paseo, writes } = setup({ entries: [reply(url(1017), "t0"), { turnId: "t1", timestamp: null, item: { type: "user_message", text: url(996) } }, reply(url(1, "other/repo"))] });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    await recorder.turnEnded({ ...agent, background: true }, "t0");
    expect(writes).toEqual([]);
  });

  it("keeps a newer stored pull request over an older link", async () => {
    const { recorder, paseo, stored } = setup({ entries: [reply(url(1017), "t1", "2026-12-14T13:30:00.000Z"), reply(url(993), "t2", "2026-12-14T12:00:00.000Z")] });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    await recorder.turnEnded(agent, "t2");
    expect(stored()?.number).toBe(1017);
  });

  it("checks an open pull request every 5 minutes and stops once it is merged", async () => {
    const { recorder, paseo, timers, deps, stored } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    expect(timers.map((timer) => timer.ms)).toEqual([REFRESH_MS]);
    vi.mocked(deps.gh).mockImplementation(async (_cwd, args) => args[0] === "repo" ? REPO : view(1017, "MERGED"));
    timers[0]!.run();
    await vi.waitFor(() => expect(stored()?.state).toBe("merged"));
    expect(timers).toEqual([]);
  });

  it("checks the stored pull request again after a turn that linked none", async () => {
    const { recorder, paseo, gh, refetch } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    refetch.mockResolvedValue({ entries: [reply("pushed the fix", "t2")] });
    gh.mockClear();
    await recorder.turnEnded(agent, "t2");
    expect(gh).toHaveBeenCalledWith("/repo", ["pr", "view", url(1017), "--json", expect.any(String)]);
  });

  it("stops checking an archived workspace", async () => {
    const { recorder, paseo, timers } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    recorder.workspaceArchived("w1");
    expect(timers).toEqual([]);
  });

  it("keeps the stored record and logs once when gh fails", async () => {
    const { recorder, paseo, gh, deps, stored } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    gh.mockRejectedValue(new Error("gh is not authenticated."));
    await recorder.refresh("w1");
    await recorder.refresh("w1");
    expect(stored()?.number).toBe(1017);
    expect(vi.mocked(deps.log).mock.calls).toEqual([["w1: gh is not authenticated."]]);
  });

  it("on start reads each chat's own log, never Paseo's timeline, and skips workspaces that hold a record", async () => {
    const { recorder, paseo, refetch, stored, deps } = setup({ agents: [{ id: "open", workspaceId: "w1", status: "idle" }, { id: "stored", workspaceId: "w1", status: "closed" }], logs: { open: [reply(url(993), "x", "2026-12-14T10:00:00.000Z")], stored: [reply(url(1017), "y", "2026-12-14T13:00:00.000Z")] } });
    await recorder.use(paseo);
    expect(refetch).not.toHaveBeenCalled();
    expect(stored()?.number).toBe(993);
    expect(vi.mocked(deps.readLog).mock.calls.map(([agent]) => agent.id)).toEqual(["open"]);
  });

  it("skips a scanned link that has no time", async () => {
    const { recorder, paseo, writes } = setup({ agents: [{ id: "open", workspaceId: "w1", status: "idle" }], logs: { open: [{ timestamp: null, item: { type: "assistant_message", text: url(1017) } }] } });
    await recorder.use(paseo);
    expect(writes).toEqual([]);
  });

  it("keeps checking an open pull request after Paseo fails to answer once", async () => {
    const { recorder, paseo, timers } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    await recorder.turnEnded(agent, "t1");
    const real = paseo.workspaces.ref;
    paseo.workspaces.ref = (id) => ({ ...real(id), refresh: async () => { throw new Error("daemon did not answer"); } });
    timers[0]!.run();
    await vi.waitFor(() => expect(timers.map((timer) => timer.ms)).toEqual([REFRESH_MS]));
  });

  it("writes nothing and sets no timer after stop", async () => {
    const { recorder, paseo, timers, writes } = setup({ entries: [reply(url(1017))], state: "OPEN" });
    await recorder.use(paseo);
    recorder.stop();
    await recorder.turnEnded(agent, "t1");
    expect(writes).toEqual([]);
    expect(timers).toEqual([]);
  });
});
