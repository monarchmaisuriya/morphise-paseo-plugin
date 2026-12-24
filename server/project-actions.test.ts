import { describe, expect, it } from "vitest";
import type { CliRunner } from "./agent-actions";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProjectActions, missingFolders } from "./project-actions";

type Call = { args: readonly string[]; timeoutMs: number };

function runner(answers: Record<string, { code: number | null; stdout?: string; stderr?: string; timedOut?: boolean }>, calls: Call[]): CliRunner {
  return async (_cli, args, timeoutMs) => {
    calls.push({ args, timeoutMs });
    const answer = answers[`${args[0]} ${args[1]}`] ?? { code: 1, stderr: "unexpected" };
    return { code: answer.code, stdout: answer.stdout ?? "", stderr: answer.stderr ?? "", timedOut: answer.timedOut ?? false };
  };
}

const listed = JSON.stringify([{ projectId: "prj_abc" }, { projectId: "prj_def" }]);

describe("remove project", () => {
  it("checks the daemon owns the project, then deletes it and reports the workspaces that went", async () => {
    const calls: Call[] = [];
    const actions = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: listed }, "project delete": { code: 0, stdout: JSON.stringify({ removedWorkspaceIds: ["w1", "w2"] }) } }, calls), cli: () => "/bin/paseo", home: "/tmp/home" });
    expect(await actions.remove({ projectId: "prj_abc" })).toEqual({ ok: true, removedWorkspaceIds: ["w1", "w2"] });
    expect(calls.map((call) => call.args)).toEqual([
      ["project", "ls", "--json", "--home", "/tmp/home"],
      ["project", "delete", "prj_abc", "--json", "--home", "/tmp/home"],
    ]);
    expect(calls[1]?.timeoutMs).toBe(25_000);
  });

  it("refuses a project this daemon does not list, deleting nothing", async () => {
    const calls: Call[] = [];
    const actions = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: listed } }, calls), cli: () => "/bin/paseo", home: undefined });
    expect(await actions.remove({ projectId: "prj_zzz" })).toEqual({ ok: false, error: "This project is not on the daemon Morphise runs on, so it was not removed" });
    expect(calls).toHaveLength(1);
  });

  it("refuses an id the CLI could read as more than an id, before running anything", async () => {
    const calls: Call[] = [];
    const actions = createProjectActions({ run: runner({}, calls), cli: () => "/bin/paseo", home: undefined });
    expect(await actions.remove({ projectId: "prj_abc; rm -rf /" })).toEqual({ ok: false, error: "Not a project id" });
    expect(calls).toHaveLength(0);
  });

  it("reports a failed listing with the CLI's own words", async () => {
    const actions = createProjectActions({ run: runner({ "project ls": { code: 2, stderr: "daemon not running" } }, []), cli: () => "/bin/paseo", home: undefined });
    expect(await actions.remove({ projectId: "prj_abc" })).toEqual({ ok: false, error: "daemon not running" });
  });

  it("after a slow delete, says whether the project is gone or still being removed", async () => {
    const gone = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: listed }, "project delete": { code: null, timedOut: true } }, []), cli: () => "/bin/paseo", home: undefined });
    let lists = 0;
    const goneRunner: CliRunner = async (_cli, args) => {
      if (args[1] === "ls") return { code: 0, stdout: lists++ === 0 ? listed : JSON.stringify([{ projectId: "prj_def" }]), stderr: "", timedOut: false };
      return { code: null, stdout: "", stderr: "", timedOut: true };
    };
    const later = createProjectActions({ run: goneRunner, cli: () => "/bin/paseo", home: undefined });
    expect(await later.remove({ projectId: "prj_abc" })).toEqual({ ok: true, removedWorkspaceIds: [] });
    expect(await gone.remove({ projectId: "prj_abc" })).toEqual({ ok: false, error: "Paseo is still removing this project; it will leave the sidebar when it is done" });
  });

  it("reports what Paseo's archive checks found when they block the delete, and removes it only when forced", async () => {
    const blockedJson = JSON.stringify({ error: { code: "PROJECT_REMOVE_BLOCKED", message: "ws-dirty: 2 files have uncommitted changes that will be deleted.", details: { projectId: "prj_abc", blocked: [{ workspaceId: "ws-dirty", warnings: [{ code: "worktree.uncommitted_changes", message: "2 files have uncommitted changes that will be deleted." }, { message: "Preview is still running.", plugin: { id: "p", name: "Preview Guard" } }] }], removedWorkspaceIds: ["ws-clean"] } } });
    const calls: Call[] = [];
    const blocked = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: listed }, "project delete": { code: 1, stderr: blockedJson } }, calls), cli: () => "/bin/paseo", home: undefined });
    expect(await blocked.remove({ projectId: "prj_abc" })).toEqual({ ok: false, blocked: true, reasons: ["2 files have uncommitted changes that will be deleted.", "Preview Guard: Preview is still running."], removedWorkspaceIds: ["ws-clean"], error: "Paseo kept the project: archiving its workspaces would lose work" });
    const forcedCalls: Call[] = [];
    const forced = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: listed }, "project delete": { code: 0, stdout: JSON.stringify({ removedWorkspaceIds: ["ws-dirty"] }) } }, forcedCalls), cli: () => "/bin/paseo", home: undefined });
    expect(await forced.remove({ projectId: "prj_abc", force: true })).toEqual({ ok: true, removedWorkspaceIds: ["ws-dirty"] });
    expect(forcedCalls[1]?.args).toEqual(["project", "delete", "prj_abc", "--json", "--force"]);
  });

  it("says so when the CLI is missing", async () => {
    const actions = createProjectActions({ run: runner({}, []), cli: () => null, home: undefined });
    expect(await actions.remove({ projectId: "prj_abc" })).toEqual({ ok: false, error: "The paseo command was not found on the daemon's machine" });
  });
});

describe("rename project", () => {
  const owned = JSON.stringify([{ projectId: "prj_abc", name: "old", path: "/work/old" }]);

  it("renames a project this daemon lists, or gives it back its folder name", async () => {
    const calls: Call[] = [];
    const actions = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: owned }, "project rename": { code: 0, stdout: "{}" } }, calls), cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false });
    expect(await actions.rename({ projectId: "prj_abc", name: "  Owly agent " })).toEqual({ ok: true });
    expect(await actions.rename({ projectId: "prj_abc", name: null })).toEqual({ ok: true });
    expect(calls.map((call) => call.args)).toEqual([
      ["project", "ls", "--json"],
      ["project", "rename", "prj_abc", "Owly agent", "--json"],
      ["project", "ls", "--json"],
      ["project", "rename", "prj_abc", "--reset", "--json"],
    ]);
  });

  it("refuses a blank name, a name the CLI could read as an option, another daemon's project and an independent project", async () => {
    const calls: Call[] = [];
    const run = runner({ "project ls": { code: 0, stdout: owned } }, calls);
    const actions = createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false });
    expect(await actions.rename({ projectId: "prj_abc", name: "   " })).toEqual({ ok: false, error: "Enter a project name" });
    expect(await actions.rename({ projectId: "prj_abc", name: "--reset" })).toEqual({ ok: false, error: "A project name can't start with -" });
    expect(await actions.rename({ projectId: "prj_zzz", name: "Fine" })).toEqual({ ok: false, error: "This project is not on the daemon Morphise runs on, so it was not changed" });
    const independent = createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async (path) => path === "/work/old" });
    expect(await independent.rename({ projectId: "prj_abc", name: "Fine" })).toEqual({ ok: false, error: "An independent project is renamed in Morphise's Independent projects settings" });
    expect(calls.filter((call) => call.args[1] === "rename")).toEqual([]);
  });

  it("passes on the CLI's own error", async () => {
    const actions = createProjectActions({ run: runner({ "project ls": { code: 0, stdout: owned }, "project rename": { code: 1, stderr: JSON.stringify({ error: { message: "Project not found" } }) } }, []), cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false });
    expect(await actions.rename({ projectId: "prj_abc", name: "Fine" })).toEqual({ ok: false, error: "Project not found" });
  });
});

describe("change a project's folder", () => {
  type Answer = { code: number | null; stdout?: string; stderr?: string; timedOut?: boolean };
  // Answers in order per command, so a listing taken after the create can differ from the one before.
  function sequence(answers: Record<string, Answer[]>, calls: Call[]): CliRunner {
    return async (_cli, args, timeoutMs) => {
      calls.push({ args, timeoutMs });
      const answer = answers[`${args[0]} ${args[1]}`]?.shift() ?? { code: 1, stderr: "unexpected" };
      return { code: answer.code, stdout: answer.stdout ?? "", stderr: answer.stderr ?? "", timedOut: answer.timedOut ?? false };
    };
  }
  async function setup() {
    const root = await mkdtemp(join(tmpdir(), "morphise-relocate-"));
    const folder = join(root, "pushowl-owly-agent");
    await mkdir(folder);
    const saved = new Map<string, unknown>([["prj_abc", { isolation: "worktree", baseRef: "origin/main" }]]);
    const preferences = { read: (id: string) => (saved.get(id) ?? null) as never, write: (id: string, value: unknown) => void saved.set(id, value) };
    const before = (extra: object[] = []) => JSON.stringify([{ projectId: "prj_abc", name: "Support agent", path: join(root, "pushowl-support-agent") }, ...extra]);
    return { root, folder, saved, preferences, before };
  }

  it("registers the new folder, then copies the custom name and New workspace defaults to it", async () => {
    const { folder, saved, preferences, before } = await setup();
    const calls: Call[] = [];
    const run = sequence({ "project ls": [{ code: 0, stdout: before() }], "project create": [{ code: 0, stdout: JSON.stringify({ projectId: "prj_new", path: folder }) }], "project rename": [{ code: 0, stdout: "{}" }] }, calls);
    const actions = createProjectActions({ run, cli: () => "/bin/paseo", home: "/tmp/home", isIndependent: async () => false, preferences });
    expect(await actions.relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: true, projectId: "prj_new", path: folder, existed: false, warnings: [] });
    expect(calls.map((call) => [...call.args.slice(0, 4), call.timeoutMs])).toEqual([
      ["project", "ls", "--json", "--home", 6_000],
      ["project", "create", folder, "--json", 15_000],
      ["project", "rename", "prj_new", "Support agent", 5_000],
    ]);
    expect(saved.get("prj_new")).toEqual({ isolation: "worktree", baseRef: "origin/main" });
  });

  it("keeps the name and defaults of a folder that was already a project", async () => {
    const { folder, saved, preferences, before } = await setup();
    const calls: Call[] = [];
    const run = sequence({ "project ls": [{ code: 0, stdout: before([{ projectId: "prj_def", name: "Mine", path: folder }]) }], "project create": [{ code: 0, stdout: JSON.stringify({ projectId: "prj_def", path: folder }) }] }, calls);
    const actions = createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false, preferences });
    expect(await actions.relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: true, projectId: "prj_def", path: folder, existed: true, warnings: [] });
    expect(calls.map((call) => call.args[1])).toEqual(["ls", "create"]);
    expect(saved.has("prj_def")).toBe(false);
  });

  it("refuses a missing folder, the project's own folder, another daemon's project and an independent project, registering nothing", async () => {
    const { root, folder, preferences, before } = await setup();
    const calls: Call[] = [];
    const run = sequence({ "project ls": Array.from({ length: 4 }, () => ({ code: 0, stdout: before() })) }, calls);
    const actions = createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false, preferences });
    expect(await actions.relocate({ projectId: "prj_abc", path: join(root, "nowhere") })).toEqual({ ok: false, error: "Directory not found." });
    expect(await actions.relocate({ projectId: "prj_abc", path: join(root, "pushowl-support-agent") })).toEqual({ ok: false, error: "That is already this project's folder" });
    expect(await actions.relocate({ projectId: "prj_zzz", path: folder })).toEqual({ ok: false, error: "This project is not on the daemon Morphise runs on, so it was not changed" });
    const independent = createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => true, preferences });
    expect(await independent.relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: false, error: "An independent project's folder is Morphise's own and can't be changed" });
    expect(calls.filter((call) => call.args[1] === "create")).toEqual([]);
  });

  it("after a slow create, reports the project if Paseo made it, and an error if not", async () => {
    const { folder, preferences, before } = await setup();
    const made = sequence({ "project ls": [{ code: 0, stdout: before() }, { code: 0, stdout: before([{ projectId: "prj_new", name: "pushowl-owly-agent", path: folder }]) }], "project create": [{ code: null, timedOut: true }] }, []);
    expect(await createProjectActions({ run: made, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false, preferences }).relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: true, projectId: "prj_new", path: folder, existed: false, warnings: ["Paseo was slow, so the name and New workspace defaults were not copied"] });
    const notMade = sequence({ "project ls": [{ code: 0, stdout: before() }, { code: 0, stdout: before() }], "project create": [{ code: null, timedOut: true }] }, []);
    expect(await createProjectActions({ run: notMade, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false, preferences }).relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: false, error: "Paseo took too long" });
  });

  it("still reports the new project when copying its name fails", async () => {
    const { folder, preferences, before } = await setup();
    const run = sequence({ "project ls": [{ code: 0, stdout: before() }], "project create": [{ code: 0, stdout: JSON.stringify({ projectId: "prj_new", path: folder }) }], "project rename": [{ code: 1, stderr: "daemon busy" }] }, []);
    expect(await createProjectActions({ run, cli: () => "/bin/paseo", home: undefined, isIndependent: async () => false, preferences }).relocate({ projectId: "prj_abc", path: folder })).toEqual({ ok: true, projectId: "prj_new", path: folder, existed: false, warnings: ["The name was not copied: daemon busy"] });
  });
});

describe("missing project folders", () => {
  it("lists the projects whose folder is not a directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "morphise-missing-"));
    expect(missingFolders([{ projectId: "here", projectRootPath: root }, { projectId: "gone", projectRootPath: join(root, "moved") }])).toEqual(["gone"]);
  });
});
