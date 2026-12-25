import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { overlaps, partBranch, proposalInput, SWARM_MEMBER } from "../shared/swarm";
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
const swarmsWith = (paseo: SwarmPaseo) => { const changes: string[] = []; const swarms = createSwarms({ dir: () => dir, now: () => 0, log: () => {}, changed: (id) => changes.push(id) }); swarms.use(paseo); return { swarms, changes }; };

it("starts nothing on a proposal, then starts each part as a child of the lead with its model, mode and own worktree", async () => {
  const { paseo, created } = fake();
  const { swarms, changes } = swarmsWith(paseo);
  await swarms.propose("lead", { summary: "Add export", parts });
  expect(created).toEqual([]);
  const running = await swarms.start("lead", true);
  expect(running.status).toBe("running");
  expect(created.map((child) => ({ title: child.title, parent: child.parent, cwd: child.cwd, worktree: child.worktree, metadata: child.metadata, config: child.config }))).toEqual([
    { title: "API", parent: "lead", cwd: "/repo", worktree: { mode: "branch-off", newBranch: "swarm/lead/1-api" }, metadata: { [SWARM_MEMBER]: "lead" }, config: { provider: "claude/opus", modeId: "acceptEdits" } },
    { title: "UI", parent: "lead", cwd: "/repo", worktree: { mode: "branch-off", newBranch: "swarm/lead/2-ui" }, metadata: { [SWARM_MEMBER]: "lead" }, config: { provider: "claude/opus", modeId: "acceptEdits" } },
  ]);
  expect(changes).toEqual(["lead", "lead"]);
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
  replies["kid-2"] = "Button added";
  await swarms.memberTurnEnded("kid-2", "lead", "failed");
  await swarms.memberTurnEnded("kid-2", "lead", "completed");
  expect(sent).toHaveLength(1);
  expect(sent[0]!.to).toBe("lead");
  expect(sent[0]!.text).toContain("## API\nAPI done, tests pass");
  expect(sent[0]!.text).toContain("## UI\nThe turn failed. Button added");
  expect((await swarms.read("lead"))?.resultsSentAt).not.toBeNull();
});

it("reports parts that fail to start, and fails when none start", async () => {
  const one = fake(["UI"]);
  const { swarms } = swarmsWith(one.paseo);
  await swarms.propose("lead", { summary: "x", parts });
  expect((await swarms.start("lead", false)).error).toBe("Not started: UI: no capacity");
  const none = fake(["API", "UI"]);
  await swarms.archived("lead");
  const second = swarmsWith(none.paseo).swarms;
  await second.propose("lead", { summary: "y", parts });
  await expect(second.start("lead", false)).rejects.toThrow("No part could start");
});

it("discards a proposal, and archive removes the file", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  await swarms.propose("lead", { summary: "x", parts });
  expect((await swarms.discard("lead"))?.status).toBe("discarded");
  await swarms.archived("lead");
  expect(await readdir(dir)).toEqual([]);
});

it("caps parts at 5 and warns about files two parts share", () => {
  expect(proposalInput.safeParse({ summary: "x", parts: Array.from({ length: 6 }, () => parts[0]) }).success).toBe(false);
  expect(proposalInput.safeParse({ summary: "x", parts: [parts[0]] }).success).toBe(false);
  expect(overlaps([parts[0]!, { ...parts[1]!, files: ["./server/api.ts", "client/button.tsx"] }])).toEqual([{ file: "server/api.ts", parts: ["API", "UI"] }]);
  expect(partBranch("abcdefghij", 2, "Fix the Thing!")).toBe("swarm/abcdefgh/3-fix-the-thing");
});

it("gives the tool only to top-level interactive chats, and refuses sub-agents at call time", async () => {
  const { swarms } = swarmsWith(fake().paseo);
  const tool = createSwarmTool(swarms);
  const hook = swarmToolHook(tool);
  const base = { purpose: "interactive", background: false, labels: {}, metadata: {}, capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true, mcpServers: true }, tools: [] };
  expect((await hook({ request: base }))?.tools).toEqual([tool]);
  expect(await hook({ request: { ...base, labels: { "paseo.parent-agent-id": "p" } } })).toBeUndefined();
  expect(await hook({ request: { ...base, background: true } })).toBeUndefined();
  expect(await hook({ request: { ...base, purpose: "history" } })).toBeUndefined();
  expect(await hook({ request: { ...base, capabilities: { ...base.capabilities, disabledTools: ["swarm_propose"] } } })).toBeUndefined();
  const refused = await tool.execute({ summary: "x", parts }, { agent: { id: "kid", parentAgentId: "lead", metadata: {} } } as never);
  expect(refused).toMatchObject({ isError: true });
  const ok = await tool.execute({ summary: "x", parts: [parts[0], { ...parts[1], files: ["server/api.ts"] }] }, { agent: { id: "lead", parentAgentId: null, metadata: {} } } as never);
  expect(ok.text).toContain("Proposed 2 parts");
  expect(ok.text).toContain("server/api.ts is in API and UI");
});
