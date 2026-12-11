import { mkdtemp, mkdir, realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkFolderName, isRepoReference } from "../shared/add-project";
import { isAddProjectShortcut, isAddProjectTrigger } from "../shared/add-project-triggers";
import { createAddProject, expandPath } from "./add-project";

const ok = (json: object) => ({ code: 0, stdout: JSON.stringify(json), stderr: "", timedOut: false });

function fake(reply: (args: readonly string[]) => ReturnType<typeof ok>) {
  const calls: (readonly string[])[] = [];
  const actions = createAddProject({ run: async (_cli, args) => { calls.push(args); return reply(args); }, cli: () => "/bin/paseo", home: "/h" });
  return { actions, calls };
}

describe("add project checks", () => {
  it("reads repositories, folder names and paths the way Paseo's dialog does", () => {
    expect(["acme/web", "https://github.com/acme/web.git", "git@github.com:acme/web.git"].every(isRepoReference)).toBe(true);
    expect(["", "-x", "acme web", "just-a-name"].some(isRepoReference)).toBe(false);
    expect(checkFolderName("my-app")).toBeNull();
    for (const bad of ["", " ", ".", "..", "a/b", "-x"]) expect(checkFolderName(bad)).not.toBeNull();
    expect(expandPath("~/Develop", "/home/me")).toBe("/home/me/Develop");
    expect(expandPath("~", "/home/me")).toBe("/home/me");
    expect(expandPath("code", "/home/me")).toBe("/home/me/code");
  });

  it("takes only Paseo's Add project triggers and its exact shortcut", () => {
    const at = (testID: string | null) => ({ closest: (selector: string) => (testID && selector.includes(`"${testID}"`) ? {} : null) });
    expect(isAddProjectTrigger(at("sidebar-add-project"))).toBe(true);
    expect(isAddProjectTrigger(at("new-workspace-project-picker-add-project"))).toBe(true);
    expect(isAddProjectTrigger(at("sidebar-settings"))).toBe(false);
    expect(isAddProjectTrigger(null)).toBe(false);
    const key = (over: object) => ({ key: "o", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });
    expect(isAddProjectShortcut(key({ metaKey: true }), true)).toBe(true);
    expect(isAddProjectShortcut(key({ ctrlKey: true }), false)).toBe(true);
    expect(isAddProjectShortcut(key({ ctrlKey: true }), true)).toBe(false);
    expect(isAddProjectShortcut(key({ metaKey: true, shiftKey: true }), true)).toBe(false);
    expect(isAddProjectShortcut(key({ key: "p", metaKey: true }), true)).toBe(false);
  });
});

describe("add project actions", () => {
  it("registers an existing folder through paseo project create, and refuses a missing one", async () => {
    const folder = await realpath(await mkdtemp(join(tmpdir(), "morphise-add-")));
    const { actions, calls } = fake(() => ok({ projectId: "prj_1", path: folder }));
    expect(await actions.open({ path: folder })).toEqual({ ok: true, projectId: "prj_1", path: folder });
    expect(calls).toEqual([["project", "create", folder, "--json", "--home", "/h"]]);
    expect(await actions.open({ path: join(folder, "missing") })).toEqual({ ok: false, error: "Directory not found." });
  });

  it("clones with paseo clone, https for owner/repo, and reports Paseo's error", async () => {
    const parent = await realpath(await mkdtemp(join(tmpdir(), "morphise-add-")));
    const { actions, calls } = fake((args) => args.includes("bad/repo") ? { code: 1, stdout: JSON.stringify({ error: { message: "Repository not found" } }), stderr: "", timedOut: false } : ok({ projectId: "prj_2", checkoutPath: join(parent, "web") }));
    expect(await actions.clone({ repo: "acme/web", location: parent })).toEqual({ ok: true, projectId: "prj_2", path: join(parent, "web") });
    expect(calls[0]).toEqual(["clone", "acme/web", "--dir", parent, "--protocol", "https", "--json", "--home", "/h"]);
    await actions.clone({ repo: "git@github.com:acme/web.git", location: parent });
    expect(calls[1]).toEqual(["clone", "git@github.com:acme/web.git", "--dir", parent, "--json", "--home", "/h"]);
    expect(await actions.clone({ repo: "bad/repo", location: parent })).toEqual({ ok: false, error: "Repository not found" });
    expect(await actions.clone({ repo: "not a repo", location: parent })).toEqual({ ok: false, error: "Enter owner/repo or a Git URL" });
  });

  it("creates a new folder and registers it, never over an existing one", async () => {
    const parent = await realpath(await mkdtemp(join(tmpdir(), "morphise-add-")));
    const { actions, calls } = fake((args) => ok({ projectId: "prj_3", path: args[2] }));
    expect(await actions.newFolder({ name: "fresh", location: parent })).toEqual({ ok: true, projectId: "prj_3", path: join(parent, "fresh") });
    expect(existsSync(join(parent, "fresh"))).toBe(true);
    expect(calls).toHaveLength(1);
    expect(await actions.newFolder({ name: "fresh", location: parent })).toEqual({ ok: false, error: "fresh already exists there" });
    expect(await actions.newFolder({ name: "../escape", location: parent })).toEqual({ ok: false, error: "Use a plain folder name" });
    expect(calls).toHaveLength(1);
  });

  it("suggests Paseo's projects and Git repositories beside them, and lists subfolders of a typed path", async () => {
    const parent = await realpath(await mkdtemp(join(homedir(), ".morphise-add-test-").replace(/\.morphise/, "morphise-add-test-")).catch(() => mkdtemp(join(tmpdir(), "morphise-add-"))));
    await mkdir(join(parent, "api", ".git"), { recursive: true });
    await mkdir(join(parent, "web", ".git"), { recursive: true });
    await mkdir(join(parent, "notes"));
    const { actions } = fake(() => ok({}));
    const known = await actions.suggest({ query: "" }, [{ projectRootPath: join(parent, "api"), projectDisplayName: "API", projectCustomName: "Backend" }]);
    expect(known.folders[0]).toEqual({ path: join(parent, "api"), name: "Backend", added: true, repo: true });
    expect(known.folders.find((folder) => folder.path === join(parent, "web"))).toEqual({ path: join(parent, "web"), name: "web", added: false, repo: true });
    // Paseo's own data folder is never offered, even when a project lives in it.
    const previous = process.env.PASEO_HOME;
    process.env.PASEO_HOME = parent;
    try {
      expect((await actions.suggest({ query: "" }, [{ projectRootPath: join(parent, "api"), projectDisplayName: "API" }])).folders.some((folder) => folder.path.startsWith(parent))).toBe(false);
      expect((await actions.suggest({ query: `${parent}/` }, [])).folders).toEqual([]);
    } finally {
      if (previous === undefined) delete process.env.PASEO_HOME; else process.env.PASEO_HOME = previous;
    }
    const typed = await actions.suggest({ query: `${parent}/` }, []);
    expect(typed.folders.map((folder) => folder.name)).toEqual(expect.arrayContaining(["api", "web", "notes"]));
    expect(typed.folders.find((folder) => folder.name === "notes")).toMatchObject({ added: false, repo: false });
    const filtered = await actions.suggest({ query: `${parent}/w` }, []);
    expect(filtered.folders.map((folder) => folder.name)).toEqual(["web"]);
    const { rm } = await import("node:fs/promises");
    await rm(parent, { recursive: true, force: true });
  });
});
