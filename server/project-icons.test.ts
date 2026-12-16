import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { mkdtemp, mkdir, writeFile, rm, symlink, link } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createProjectIcon, projectIcon, registerProjectIcons } from "./project-icons";
import { readProjectIcon } from "../shared/project-icons";
import type { PluginServerContext } from "@getpaseo/plugin/server";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#ff0000"/></svg>';
const context = (root: string) => ({ paseo: { projects: { list: async () => ({ projects: [{ projectId: "project-a", projectRootPath: root }] }) } } }) as unknown as PluginHandlerContext;

it("returns a rasterized public folder icon for a registered project", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await mkdir(join(root, "public"));
    await writeFile(join(root, "public", "favicon.svg"), SVG);
    const result = await projectIcon({ projectId: "project-a", rootPath: root }, context(root));
    expect(result.dataUri).toMatch(/^data:image\/png;base64,iVBOR/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("refuses unknown projects and a root from another host", async () => {
  expect(await projectIcon({ projectId: "project-b", rootPath: "/other" }, context("/other"))).toEqual({ dataUri: null });
  expect(await projectIcon({ projectId: "project-a", rootPath: "/different-host" }, context("/other"))).toEqual({ dataUri: null });
});

it("returns no image when no conventional icon exists", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await writeFile(join(root, "unrelated.svg"), SVG);
    expect(await projectIcon({ projectId: "project-a", rootPath: root }, context(root))).toEqual({ dataUri: null });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("finds a monorepo package icon", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await mkdir(join(root, "apps", "web", "public"), { recursive: true });
    await writeFile(join(root, "apps", "web", "public", "favicon.svg"), SVG);
    expect((await projectIcon({ projectId: "project-a", rootPath: root }, context(root))).dataUri).toMatch(/^data:image\/png;base64,/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("refuses symlink escapes and hardlinks to another project", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  const other = await mkdtemp(join(tmpdir(), "morphise-icon-outsider-"));
  try {
    await writeFile(join(other, "logo.svg"), SVG);
    await symlink(join(other, "logo.svg"), join(root, "favicon.svg"));
    await link(join(other, "logo.svg"), join(root, "logo.svg"));
    await symlink(other, join(root, "public"));
    expect(await projectIcon({ projectId: "project-a", rootPath: root }, context(root))).toEqual({ dataUri: null });
  } finally { await rm(root, { recursive: true, force: true }); await rm(other, { recursive: true, force: true }); }
});

it("refuses external SVG resources and oversized files", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await writeFile(join(root, "favicon.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid/a.png"/></svg>');
    await writeFile(join(root, "logo.svg"), SVG + " ".repeat(256 * 1024));
    expect(await projectIcon({ projectId: "project-a", rootPath: root }, context(root))).toEqual({ dataUri: null });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("uses public favicon before root logo regardless of directory insertion order", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await writeFile(join(root, "logo.svg"), SVG.replace("#ff0000", "#0000ff"));
    await mkdir(join(root, "public"));
    await writeFile(join(root, "public", "favicon.svg"), SVG);
    const first = await projectIcon({ projectId: "project-a", rootPath: root }, context(root));
    await writeFile(join(root, "logo.svg"), SVG.replace("#ff0000", "#00ff00"));
    expect(await projectIcon({ projectId: "project-a", rootPath: root }, context(root))).toEqual(first);
    expect(first.dataUri).not.toBeNull();
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("queues requests beyond four readers and releases slots after dependency failure", async () => {
  let reject!: (error: Error) => void;
  const held = new Promise<never>((_resolve, no) => { reject = no; });
  const busy = { paseo: { projects: { list: () => held } } } as unknown as PluginHandlerContext;
  const input = { projectId: "project-a", rootPath: "/synthetic" };
  const pending = [projectIcon(input, busy), projectIcon(input, busy), projectIcon(input, busy), projectIcon(input, busy)];
  const queued = projectIcon(input, context("/different"));
  reject(new Error("daemon disconnected"));
  expect((await Promise.allSettled(pending)).map((item) => item.status)).toEqual(["rejected", "rejected", "rejected", "rejected"]);
  expect(await queued).toEqual({ dataUri: null });
  expect(await projectIcon(input, context("/different"))).toEqual({ dataUri: null });
});

it("registers the schema-validated project icon handler, and the GitHub owners and avatar handlers", () => {
  const handlers = new Map<unknown, unknown>();
  registerProjectIcons({ handle: (contract: unknown, fn: unknown) => { handlers.set(contract, fn); } } as PluginServerContext);
  expect(handlers.get(readProjectIcon)).toBe(projectIcon);
  expect([...handlers.keys()].map((contract) => (contract as { name: string }).name)).toEqual(["project.icon.read", "project.github.owners", "project.github.avatar"]);
});

const AVATAR_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWP4z8DwH4QZYAwAR8oH+Xm0fdIAAAAASUVORK5CYII=", "base64");

it("falls back to the GitHub owner avatar only when asked and no folder icon exists", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    const owners: string[] = [];
    const read = createProjectIcon({ remoteOf: async () => "https://github.com/pushowl/js-client.git", avatars: { read: async (owner) => (owners.push(owner), AVATAR_PNG) } });
    expect(await read({ projectId: "project-a", rootPath: root }, context(root))).toEqual({ dataUri: null });
    expect(owners).toEqual([]);
    expect((await read({ projectId: "project-a", rootPath: root, githubAvatar: true }, context(root))).dataUri).toMatch(/^data:image\/png;base64,iVBOR/);
    expect(owners).toEqual(["pushowl"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("prefers a folder icon over the GitHub avatar", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    await writeFile(join(root, "favicon.svg"), SVG);
    const owners: string[] = [];
    const read = createProjectIcon({ remoteOf: async () => "https://github.com/pushowl/js-client.git", avatars: { read: async (owner) => (owners.push(owner), AVATAR_PNG) } });
    expect((await read({ projectId: "project-a", rootPath: root, githubAvatar: true }, context(root))).dataUri).toMatch(/^data:image\/png/);
    expect(owners).toEqual([]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("never asks for an avatar for a non-GitHub remote or an unregistered project", async () => {
  const root = await mkdtemp(join(tmpdir(), "morphise-icon-"));
  try {
    const owners: string[] = [];
    const avatars = { read: async (owner: string) => (owners.push(owner), AVATAR_PNG) };
    const gitlab = createProjectIcon({ remoteOf: async () => "https://gitlab.com/pushowl/js-client.git", avatars });
    expect(await gitlab({ projectId: "project-a", rootPath: root, githubAvatar: true }, context(root))).toEqual({ dataUri: null });
    const github = createProjectIcon({ remoteOf: async () => "https://github.com/pushowl/js-client.git", avatars });
    expect(await github({ projectId: "unknown", rootPath: root, githubAvatar: true }, context(root))).toEqual({ dataUri: null });
    expect(owners).toEqual([]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("names each GitHub owner of a project once: its folder's origin, then each repository directly inside it", async () => {
  const { projectOwners } = await import("./project-icons");
  const root = await mkdtemp(join(tmpdir(), "morphise-owners-"));
  try {
    for (const name of ["api", "web", "notes", ".hidden"]) await mkdir(join(root, name));
    for (const name of ["api", "web", ".hidden"]) await mkdir(join(root, name, ".git"));
    const remotes: Record<string, string> = { [root]: "git@github.com:Acme/monorepo.git", [join(root, "api")]: "https://github.com/acme/api.git", [join(root, "web")]: "https://github.com/web-co/site", [join(root, ".hidden")]: "https://github.com/hidden/x" };
    expect(await projectOwners(root, async (dir) => remotes[dir] ?? null)).toEqual(["Acme", "web-co"]);
    expect(await projectOwners(join(root, "notes"), async () => "https://gitlab.com/a/b")).toEqual([]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("reads an independent project's repositories from its manifest, wherever they live", async () => {
  const { projectOwners } = await import("./project-icons");
  const root = await mkdtemp(join(tmpdir(), "morphise-owners-anchor-"));
  try {
    // An anchor folder: no repositories inside, the members listed in its manifest, each elsewhere on disk.
    await mkdir(join(root, ".git"));
    await writeFile(join(root, "morphise-project.json"), JSON.stringify({ name: "AI Popups", members: [
      { name: "backend", kind: "path", source: "/src/backend" },
      { name: "dashboard", kind: "path", source: "/src/dashboard" },
      { name: "cloned", kind: "url", source: "https://github.com/other-org/tool.git" },
      { name: "gitlab", kind: "url", source: "https://gitlab.com/a/b.git" },
    ] }));
    const remotes: Record<string, string> = { "/src/backend": "https://github.com/pushowl/backend.git", "/src/dashboard": "git@github.com:pushowl/dashboard.git" };
    expect(await projectOwners(root, async (dir) => remotes[dir] ?? null)).toEqual(["pushowl", "other-org"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
