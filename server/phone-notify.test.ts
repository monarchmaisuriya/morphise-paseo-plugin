import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerPhoneNotify } from "./phone-notify";

let home = "";
const fetched = vi.fn(async (_url: unknown, _init: { body: string }) => ({ ok: true }));
const hooks = new Map<string, (event: unknown, context: unknown) => Promise<unknown>>();
const pendingPermissions: { id: string }[] = [];
const paseo = {
  access: { accounts: { list: async () => ({ accounts: [{ id: "owner", permissions: ["workspace.read"] }] }) } },
  agents: { ref: () => ({ refresh: async () => ({ agent: { pendingPermissions } }) }) },
};
const server = {
  paseo,
  addHook: (name: string, handler: never) => { hooks.set(name, handler); return () => hooks.delete(name); },
  handle: () => {},
} as unknown as PluginServerContext;
const agent = { id: "a1", title: "Deploy", workspaceId: "w1", background: false, parentAgentId: null };
const asks = (id: string) => hooks.get("agent.permission.before")!({ agent, request: { id, name: "Bash" } }, { paseo });
const sent = () => fetched.mock.calls.map(([, init]) => JSON.parse(init.body)[0]);
let stop = () => {};
let options = async () => ({ subagents: false, canceled: false });

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "morphise-phone-"));
  vi.stubEnv("PASEO_HOME", home);
  vi.stubGlobal("fetch", fetched);
  fetched.mockClear();
  pendingPermissions.length = 0;
  const auth = { version: 1, accountId: "owner", permissionCeiling: null, scope: null, sessionExpiresAt: null };
  await writeFile(join(home, "push-tokens.json"), JSON.stringify({ subscriptions: [{ token: "phone", expiresAt: "2999-01-01T00:00:00Z", auth }] }));
  stop = registerPhoneNotify(server, server, () => options());
});
afterEach(async () => { stop(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); await rm(home, { recursive: true, force: true }); });

it("stays silent about a request a plugin answered, and still pushes the agent's next real one", async () => {
  // Decides nothing and does not hold the request back.
  expect(await asks("answered-by-a-plugin")).toBeUndefined();
  await new Promise((done) => setTimeout(done, 400));
  expect(fetched).not.toHaveBeenCalled();
  pendingPermissions.push({ id: "real" });
  await asks("real");
  await vi.waitFor(() => expect(sent()).toMatchObject([{ to: "phone", title: "Deploy", data: { agentId: "a1", reason: "permission" } }]), 3000);
});

it("pushes nothing for a request answered while the options are read, and still pushes the next one", async () => {
  const ready = options;
  let release = () => {};
  const asked = new Promise<void>((reached) => { options = async () => { reached(); await new Promise<void>((done) => { release = done; }); return { subagents: false, canceled: false }; }; });
  pendingPermissions.push({ id: "quick" });
  await asks("quick");
  await asked;
  await hooks.get("agent.permission.after")!({ agent, requestId: "quick" }, { paseo });
  release();
  options = ready;
  await new Promise((done) => setTimeout(done, 50));
  expect(fetched).not.toHaveBeenCalled();
  pendingPermissions.push({ id: "next" });
  await asks("next");
  await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(1), 3000);
});
