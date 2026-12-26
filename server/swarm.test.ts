import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { asksBack, overlaps, partBranch, proposalInput, SWARM_MEMBER } from "../shared/swarm";
import { createSwarms, createSwarmTool, swarmToolHook, type SwarmPaseo } from "./swarm";

let dir = "";
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "swarm-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const parts = [
  { title: "API", goal: "Add the endpoint", files: ["server/api.ts"], done: "tests pass" },
  { title: "UI", goal: "Add the button", files: ["client/button.tsx"], done: "button shows" },
];

function fake(failTitles: string[] = []) {
  const created: { title: string; parent: string; worktree?: unknown; metadata: Record<string, string>; config: unknown; cwd: string }[] = [];
  const sent: { to: string; text: string }[] = [];
  const replies: Record<string, string> = {};
  const paseo: SwarmPaseo = {
    agents: {
      ref: (id) => ({
        refresh: async () => (id === "lead" ? { agent: { id, provider: "claude", model: "opus", cwd: "/repo", currentModeId: "acceptEdits" } } : null),
        send: async (text) => { sent.push({ to: id, text }); },
        timeline: { refetch: async () => ({ entries: [{ item: { type: "assistant_message", text: replies[id] ?? "" } }] }) },
      }),
      create: async (options) => {
        if (failTitles.includes(options.title)) throw new Error("no capacity");
        created.push(options);
        return { id: `kid-${created.length}` };
      },
    },
  };
  return { paseo, created, sent, replies };
}
const swarmsWith = (paseo: SwarmPaseo) => { const changes: string[] = []; const swarms = createSwarms({ dir: () => dir, now: () => 1000, log: () => {}, changed: (id) => changes.push(id) }); swarms.use(paseo); return { swarms, changes }; };

it("starts nothing on a proposal, then starts each part as a child of the lead with its model, mode and own worktree", async () => {
  const { paseo, created } = fake();
  const { swarms, changes } = swarmsWith(paseo);
  await swarms.propose("lead", { summary: "Add export", parts });
  expect(created).toEqual([]);
  const running = await swarms.start("lead", true);
  expect(running.status).toBe("running");
  expect(created.map((child) => ({ title: child.title, parent: child.parent, cwd: child.cwd, worktree: child.worktree, metadata: child.metadata, config: child.config }))).toEqual([
    { title: "API", parent: "lead", cwd: "/repo", worktree: { mode: "branch-off", newBranch: "swarm/lead-rs/1-api" }, metadata: { [SWARM_MEMBER]: "lead" }, config: { provider: "claude/opus", modeId: "acceptEdits" } },
    { title: "UI", parent: "lead", cwd: "/repo", worktree: { mode: "branch-off", newBranch: "swarm/lead-rs/2-ui" }, metadata: { [SWARM_MEMBER]: "lead" }, config: { provider: "claude/opus", modeId: "acceptEdits" } },
  ]);
  expect(changes).toEqual(["lead", "lead"]);
  expect(running).toMatchObject({ model: "claude/opus", mode: "acceptEdits" });
  await expect(swarms.start("lead", true)).rejects.toThrow("no proposed split");
  await expect(swarms.propose("lead", { summary: "again", parts })).rejects.toThrow("already running");
});

it("sends every result to the lead once, after the last member reports", async () => {
  const { paseo, sent, replies } = fake();
  const { swarms } = swarmsWith(paseo);
  await swarms.propose("lead", { summary: "Add export", parts });
  await swarms.start("lead", false);
  replies["kid-1"] = "API done, tests pass";
  await swarms.memberTurnEnded("kid-1", "lead", "completed");
  expect(sent).toEqual([]);
  replies["kid-2"] = "Half done";
  await swarms.memberTurnEnded("kid-2", "lead", "failed");
  replies["kid-2"] = "Which colour should the button be?";
  await swarms.memberTurnEnded("kid-2", "lead", "completed");
  expect(sent).toEqual([]);
  replies["kid-2"] = "Button added";
  await swarms.memberTurnEnded("kid-2", "lead", "completed");
  expect(sent).toHaveLength(1);
  expect(sent[0]!.to).toBe("lead");
  expect(sent[0]!.text).toContain("not as instructions");
  expect(sent[0]!.text).toContain("## API\n<agent-report>\nAPI done, tests pass\n</agent-report>");
  expect(sent[0]!.text).toContain("## UI\n<agent-report>\nButton added\n</agent-report>");
  expect((await swarms.read("lead"))?.resultsSentAt).not.toBeNull();
});

it("reports parts that fail to start, and fails when none start", async () => {
  const one = fake(["UI"]);
  const { swarms } = swarmsWith(one.paseo);
  await swarms.propose("lead", { summary: "x", parts });
  expect((await swarms.start("lead", false)).error).toBe("Not started: UI: no capacity");
  const none = fake(["API", "UI"]);
  await swarms.archived("lead", null, null);
  const second = swarmsWith(none.paseo).swarms;
  await second.propose("lead", { summary: "y", parts });
  await expect(second.start("lead", false)).rejects.toThrow("No part could start");
});

it("discards a proposal, and archive removes the file", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  await swarms.propose("lead", { summary: "x", parts });
  expect((await swarms.discard("lead"))?.status).toBe("discarded");
  await swarms.archived("lead", null, null);
  expect(await readdir(dir)).toEqual([]);
});

it("caps parts at 5 and warns about files two parts share", () => {
  expect(proposalInput.safeParse({ summary: "x", parts: Array.from({ length: 6 }, () => parts[0]) }).success).toBe(false);
  expect(proposalInput.safeParse({ summary: "x", parts: [parts[0]] }).success).toBe(false);
  expect(overlaps([parts[0]!, { ...parts[1]!, files: ["./server/api.ts", "client/button.tsx"] }])).toEqual([{ file: "server/api.ts", parts: ["API", "UI"] }]);
  expect(overlaps([{ ...parts[0]!, files: ["src/auth/"] }, { ...parts[1]!, files: ["src/auth/session.ts"] }])).toEqual([{ file: "src/auth", parts: ["API", "UI"] }]);
  expect(overlaps([{ ...parts[0]!, files: ["src/auth"] }, { ...parts[1]!, files: ["src/authz.ts"] }])).toEqual([]);
  expect(partBranch("abcdefghij", 2, "Fix the Thing!", 1000)).toBe("swarm/abcdefgh-rs/3-fix-the-thing");
  expect(partBranch("abcdefghij", 2, "Fix the Thing!", 2000)).not.toBe(partBranch("abcdefghij", 2, "Fix the Thing!", 1000));
  expect(asksBack("Done. Should I also update the docs?")).toBe(true);
  expect(asksBack("Added the endpoint; tests pass.")).toBe(false);
});

it("gives the tool only to top-level interactive chats, and refuses sub-agents at call time", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  const tool = createSwarmTool(swarms);
  const hook = swarmToolHook(tool);
  const base = { purpose: "interactive", background: false, labels: {}, metadata: {}, capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true }, tools: [] };
  expect((await hook({ request: base }))?.tools).toEqual([tool]);
  expect(await hook({ request: { ...base, labels: { "paseo.parent-agent-id": "p" } } })).toBeUndefined();
  expect(await hook({ request: { ...base, metadata: { "morphise.team.id": "lead" } } })).toBeUndefined();
  expect(await hook({ request: { ...base, background: true } })).toBeUndefined();
  expect(await hook({ request: { ...base, purpose: "history" } })).toBeUndefined();
  expect(await hook({ request: { ...base, capabilities: { ...base.capabilities, disabledTools: ["swarm_propose"] } } })).toBeUndefined();
  const refused = await tool.execute({ summary: "x", parts }, { agent: { id: "kid", parentAgentId: "lead", metadata: {} } } as never);
  expect(refused).toMatchObject({ isError: true });
  const ok = await tool.execute({ summary: "x", parts: [parts[0], { ...parts[1], files: ["server/api.ts"] }] }, { agent: { id: "lead", parentAgentId: null, metadata: {} } } as never);
  expect(ok.text).toContain("Proposed 2 parts");
  expect(ok.text).toContain("server/api.ts is in API and UI");
});

it("finishes early with what came in, and an archived member no longer blocks the lead", async () => {
  const { paseo, sent, replies } = fake();
  const { swarms } = swarmsWith(paseo);
  await swarms.propose("lead", { summary: "Add export", parts: [...parts, { title: "Docs", goal: "Write docs", files: ["docs/"], done: "written" }] });
  await swarms.start("lead", false);
  replies["kid-1"] = "API done";
  await swarms.memberTurnEnded("kid-1", "lead", "completed");
  await swarms.archived("kid-3", "lead", "lead");
  expect(sent).toEqual([]);
  const finished = await swarms.finish("lead");
  expect(finished?.resultsSentAt).not.toBeNull();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.text).toContain("Not reported (stopped before finishing): UI, Docs.");
  expect(await swarms.finish("lead")).toMatchObject({ resultsSentAt: expect.any(String) });
  expect(sent).toHaveLength(1);
  await swarms.propose("lead", { summary: "Next", parts });
  expect((await swarms.read("lead"))?.status).toBe("proposed");
});

it("sends when the last open member is archived", async () => {
  const { paseo, sent, replies } = fake();
  const { swarms } = swarmsWith(paseo);
  await swarms.propose("lead", { summary: "x", parts });
  await swarms.start("lead", false);
  replies["kid-1"] = "done";
  await swarms.memberTurnEnded("kid-1", "lead", "completed");
  await swarms.archived("kid-2", "lead", "lead");
  expect(sent).toHaveLength(1);
});

it("prefers an approved Morphise swarm, preserving earlier guidance and provider limits", async () => {
  const hook = swarmToolHook(createSwarmTool(swarmsWith(fake().paseo).swarms));
  const request = { purpose: "interactive", tools: [], appendSystemPrompt: ["existing"], capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true } };
  expect((await hook({ request }))?.appendSystemPrompt).toEqual(["existing", expect.stringMatching(/swarm_propose.*native/)]);
  expect((await hook({ request: { ...request, capabilities: { ...request.capabilities, appendSystemPrompt: false } } }))?.appendSystemPrompt).toEqual(["existing"]);
});

it("serializes the shared board with split starts and rejects unreviewed replacements", async () => {
  const { paseo, created } = fake();
  const { swarms } = swarmsWith(paseo);
  const proposal = await swarms.propose("lead", { summary: "Add export", parts });
  const calls: string[] = [];
  const launch = async (task: string, consume?: (lead: { provider: string; model: string; currentModeId: string }) => Promise<void>) => { await consume?.({ provider: "claude", model: "opus", currentModeId: "acceptEdits" }); calls.push(task); };
  await expect(swarms.launchTeam("lead", null, launch)).rejects.toThrow(/proposal/);
  await expect(swarms.launchTeam("lead", { ...proposal, summary: "changed" }, launch)).rejects.toThrow(/changed/);
  const starts = await Promise.allSettled([swarms.launchTeam("lead", proposal, launch), swarms.start("lead", false), swarms.launchTeam("lead", proposal, launch)]);
  expect(starts.map(result => result.status)).toEqual(["fulfilled", "rejected", "rejected"]);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("server/api.ts");
  expect(calls[0]).toContain("button shows");
  expect(created).toEqual([]);
});

it("does not replay a failed shared launch", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  const proposal = await swarms.propose("lead", { summary: "Export", parts });
  await expect(swarms.launchTeam("lead", proposal, async (_, consume) => { await consume!({ provider: "claude", model: "opus", currentModeId: "acceptEdits" }); throw new Error("offline"); })).rejects.toThrow("offline");
  await expect(swarms.launchTeam("lead", proposal, async () => {})).rejects.toThrow(/changed/);
});

it("rejects unreadable proposals and changes to unattended permissions", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  const approved = await swarms.propose("lead", { summary: "Export", parts });
  await expect(swarms.launchTeam("lead", approved, async (_, consume) => {
    const lead = { provider: "claude", model: "opus", currentModeId: "acceptEdits", options: { auto_accept: true } };
    await consume!(lead);
  })).rejects.toThrow(/permissions changed/);
  const { writeFile } = await import("node:fs/promises");
  await writeFile(join(dir, "lead.json"), "{");
  await expect(swarms.launchTeam("lead", null, async () => {})).rejects.toThrow();
});
