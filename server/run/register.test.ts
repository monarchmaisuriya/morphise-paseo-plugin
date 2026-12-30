import { existsSync, mkdtempSync, readdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lineText, type RunRow } from "../../shared/run/row";
import { profileSettings } from "../../shared/document";
import { start, stop as stopRun } from "../../shared/run/rpc";
import { createLogStore, defaultLogRoot } from "./logs";
import { agentFolder, registerRun } from "./register";
import { asCall } from "../test-scoped-paseo";

const posix = process.platform === "win32" ? it.skip : it;
const home = process.env.HOME;
// The runner saves logs under the home folder; keep them out of the real one.
beforeAll(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "morphise-run-home-"));
});
afterAll(() => {
  process.env.HOME = home;
});

type Handler = (input: unknown, context: unknown) => unknown;

// A daemon that knows the agents in `folders` (id -> cwd); any other id is unknown to it.
function fakePaseo(folders: Record<string, string | null>) {
  const appended: RunRow[] = [];
  const paseo = {
    agents: {
      ref: (id: string) => ({
        refresh: async () => {
          if (!(id in folders)) throw new Error(`Agent ${id} not found`);
          return { agent: { id, cwd: folders[id] } };
        },
        timeline: {
          append: async (item: { data: RunRow }) => {
            if (!(id in folders)) throw new Error("Unknown agent");
            appended.push(item.data);
            return { seq: appended.length, epoch: "e" };
          },
        },
      }),
    },
  };
  return { paseo, appended };
}

function fakeServer(paseo?: object) {
  const handlers = new Map<string, Handler>();
  const hooks = new Map<string, Handler>();
  const server = {
    paseo,
    handle: (contract: { name: string }, handler: Handler) => handlers.set(contract.name, handler),
    addHook: (name: string, handler: Handler) => (hooks.set(name, handler), () => hooks.delete(name)),
  } as unknown as PluginServerContext;
  return { server, handlers, hooks };
}

describe("the folder a run starts in", () => {
  it("is the agent's own folder, read from the daemon", async () => {
    const { paseo } = fakePaseo({ "agent-1": "/repos/app" });
    await expect(agentFolder(paseo, "agent-1")).resolves.toBe("/repos/app");
  });

  it("is refused when the daemon does not know the agent, or the agent has no folder", async () => {
    const { paseo } = fakePaseo({ "agent-1": null, "agent-2": "" });
    await expect(agentFolder(paseo, "nobody")).rejects.toThrow(/doesn't know this chat/);
    await expect(agentFolder(paseo, "agent-1")).rejects.toThrow(/has no folder/);
    await expect(agentFolder(paseo, "agent-2")).rejects.toThrow(/has no folder/);
  });

  it("can't be chosen by the caller: the start contract has no folder field", () => {
    const parsed = start.input.parse({ agentId: "agent-1", command: "pwd", cwd: "/etc" }) as Record<string, unknown>;
    expect(parsed).toEqual({ agentId: "agent-1", command: "pwd" });
  });

  posix("start runs the command in the agent's folder and shows that folder on the card", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "morphise-run-agent-"));
    const { paseo, appended } = fakePaseo({ "agent-1": cwd });
    const { server, handlers } = fakeServer(paseo);
    const stop = registerRun(server);
    try {
      const { runId } = (await asCall(paseo, (context) => handlers.get(start.name)!(start.input.parse({ agentId: "agent-1", command: "pwd -P", cwd: "/" }), context))) as { runId: string };
      const deadline = Date.now() + 10_000;
      while (!appended.some((row) => row.runId === runId && row.phase.kind !== "running")) {
        if (Date.now() > deadline) throw new Error("timed out waiting for the run to end");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const ended = appended.filter((row) => row.runId === runId).at(-1)!;
      expect(ended.cwd).toBe(cwd);
      expect(ended.phase.kind).toBe("ok");
      expect(ended.output.lines.map(lineText)).toEqual([realpathSync(cwd)]);
    } finally {
      await stop();
    }
  });

  it("start refuses an unknown agent and runs nothing", async () => {
    const { paseo, appended } = fakePaseo({});
    const { server, handlers } = fakeServer(paseo);
    const stop = registerRun(server);
    try {
      await expect(asCall(paseo, (context) => handlers.get(start.name)!(start.input.parse({ agentId: "ghost", command: "touch ran.marker" }), context))).rejects.toThrow(/doesn't know this chat/);
      expect(appended).toEqual([]);
    } finally {
      await stop();
    }
  });
});

describe("saved logs", () => {
  it("go with their chat when it is archived", async () => {
    const { server, hooks } = fakeServer();
    const stop = registerRun(server);
    try {
      const store = createLogStore({ root: defaultLogRoot() });
      const kept = await store.save({ agentId: "agent-2", runId: "r2", command: "ls", text: "x\n" });
      const gone = await store.save({ agentId: "agent-1", runId: "r1", command: "ls", text: "x\n" });
      await hooks.get("agent.archive.after")!({ agent: { id: "agent-1" }, archivedAt: new Date().toISOString() }, {});
      expect(existsSync(gone)).toBe(false);
      expect(existsSync(kept)).toBe(true);
      expect(readdirSync(defaultLogRoot())).toEqual(["agent-2"]);
    } finally {
      await stop();
    }
    expect(hooks.size).toBe(0);
  });
});

describe("sending a finished run to its agent automatically", () => {
  // A daemon that also records what reaches the agent, and a saved profile with the switch on or off.
  function sendingPaseo(cwd: string) {
    const { paseo, appended } = fakePaseo({ "agent-1": cwd });
    const sent: { text: string; attachment: string }[] = [];
    const ref = paseo.agents.ref;
    const agents = {
      ref: (id: string) => ({
        ...ref(id),
        status: "idle" as const,
        pendingPermissions: [] as unknown[],
        send: async (text: string, options: { attachments: { text: string }[] }) => void sent.push({ text, attachment: options.attachments[0]!.text }),
      }),
    };
    return { paseo: { agents }, appended, sent };
  }
  const profileWith = (runAutoSend: boolean | undefined) => ({
    read: async () => ({
      status: "ready" as const,
      revision: "r",
      values: profileSettings.schema.parse({ activeLayout: "default", layouts: [{ id: "default", name: "Default", profile: { chat: runAutoSend === undefined ? {} : { polish: { runAutoSend } } } }], prompts: [] }),
    }),
  });

  async function finish(command: string, runAutoSend: boolean | undefined, stopIt = false) {
    const cwd = mkdtempSync(join(tmpdir(), "morphise-run-auto-"));
    const { paseo, appended, sent } = sendingPaseo(cwd);
    const { server, handlers } = fakeServer(paseo);
    const stop = registerRun(server, profileWith(runAutoSend) as never);
    try {
      const { runId } = (await asCall(paseo, (context) => handlers.get(start.name)!(start.input.parse({ agentId: "agent-1", command }), context))) as { runId: string };
      if (stopIt) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        await asCall(paseo, (context) => handlers.get(stopRun.name)!({ runId, force: false }, context));
      }
      const deadline = Date.now() + 10_000;
      while (!appended.some((row) => row.runId === runId && row.phase.kind !== "running")) {
        if (Date.now() > deadline) throw new Error("timed out waiting for the run to end");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { sent, appended: appended.filter((row) => row.runId === runId) };
    } finally {
      await stop();
    }
  }

  posix("sends the output once when the switch is on, and the card shows it sent", async () => {
    const { sent, appended } = await finish("echo hello-auto", true);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.attachment).toContain("hello-auto");
    expect(appended.at(-1)!.sentAt).not.toBeNull();
  });

  posix("sends a failed exit too", async () => {
    const { sent } = await finish("echo broken; exit 3", true);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.attachment).toContain("exit 3");
  });

  posix("sends every finished run, whatever an earlier saved switch said (it is fixed on)", async () => {
    expect((await finish("echo quiet", false)).sent).toHaveLength(1);
    expect((await finish("echo quiet", undefined)).sent).toHaveLength(1);
  });

  posix("sends nothing for a run the user stopped", async () => {
    expect((await finish("sleep 30", true, true)).sent).toEqual([]);
  });
});

describe("warning before a workspace is archived", () => {
  posix("names each command still running in one of the workspace's chats, and only those", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "morphise-run-archive-"));
    const { paseo } = fakePaseo({ "agent-1": cwd, "agent-2": cwd });
    const workspaceOf: Record<string, string> = { "agent-1": "ws-1", "agent-2": "ws-2" };
    const lookup = { agents: { ref: (id: string) => ({ ...paseo.agents.ref(id), refresh: async () => ({ agent: { id, cwd, workspaceId: workspaceOf[id] ?? null } }) }) } };
    const { server, handlers, hooks } = fakeServer(paseo);
    const stop = registerRun(server);
    try {
      await asCall(paseo, (context) => handlers.get(start.name)!(start.input.parse({ agentId: "agent-1", command: "sleep 30" }), context));
      await asCall(paseo, (context) => handlers.get(start.name)!(start.input.parse({ agentId: "agent-2", command: "sleep 31" }), context));
      const check = hooks.get("workspace.archive.before")!;
      await expect(check({ workspace: { id: "ws-1", projectId: null, cwd, name: null, archivedAt: null } }, { paseo: lookup })).resolves.toEqual({
        warnings: [{ code: "morphise.run.running", message: "The command `sleep 30` is still running in a chat here and will be stopped." }],
      });
      await expect(check({ workspace: { id: "ws-3", projectId: null, cwd, name: null, archivedAt: null } }, { paseo: lookup })).resolves.toBeUndefined();
    } finally {
      await stop();
    }
  });
});
