import { mkdtemp, readFile, rm, writeFile, mkdir, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createGitHubAvatars, gitHubOwner } from "./github-avatars";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/r8AAAAASUVORK5CYII=", "base64");
const AVATAR = "https://avatars.githubusercontent.com/u/35400074?s=64&v=4";

type Call = { url: string; redirect: string | undefined };
function fakeFetch(calls: Call[], answers: Record<string, Response>) {
  return (async (url: string, init?: RequestInit) => {
    calls.push({ url, redirect: init?.redirect });
    const answer = answers[url];
    if (!answer) throw new Error(`unexpected ${url}`);
    return answer;
  }) as typeof fetch;
}
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
const image = () => new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });

describe("gitHubOwner", () => {
  it("reads the owner from HTTPS, SCP-style and SSH GitHub remotes", () => {
    expect(gitHubOwner("https://github.com/pushowl/js-client.git")).toBe("pushowl");
    expect(gitHubOwner("git@github.com:DTSL/popups.git")).toBe("DTSL");
    expect(gitHubOwner("ssh://git@github.com/DTSL/tf-org-sync")).toBe("DTSL");
  });

  it("refuses other hosts, look-alike hosts and invalid owner names", () => {
    expect(gitHubOwner("https://gitlab.com/pushowl/js-client.git")).toBeNull();
    expect(gitHubOwner("https://github.com.evil.example/pushowl/x.git")).toBeNull();
    expect(gitHubOwner("https://github.com/../x.git")).toBeNull();
    expect(gitHubOwner("https://github.com/-bad/x.git")).toBeNull();
    expect(gitHubOwner("")).toBeNull();
  });
});

describe("GitHub avatar reader", () => {
  it("fetches the owner avatar through GitHub's redirect and caches it on disk", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      const calls: Call[] = [];
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, { "https://github.com/pushowl.png?size=64": redirect(AVATAR), [AVATAR]: image() }), now: () => 1_000_000 });
      expect(await reader.read("pushowl")).toEqual(PNG);
      expect(calls).toEqual([{ url: "https://github.com/pushowl.png?size=64", redirect: "manual" }, { url: AVATAR, redirect: "error" }]);
      expect(await readFile(join(dir, "pushowl.png"))).toEqual(PNG);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("serves a cached avatar younger than seven days without any request", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "DTSL.png"), PNG);
      const calls: Call[] = [];
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, {}), now: () => Date.now() });
      expect(await reader.read("DTSL")).toEqual(PNG);
      expect(calls).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("refetches a cached avatar older than seven days", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      await writeFile(join(dir, "DTSL.png"), Buffer.from("old"));
      const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000);
      await utimes(join(dir, "DTSL.png"), eightDaysAgo, eightDaysAgo);
      const calls: Call[] = [];
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, { "https://github.com/DTSL.png?size=64": redirect(AVATAR), [AVATAR]: image() }), now: () => Date.now() });
      expect(await reader.read("DTSL")).toEqual(PNG);
      expect(calls).toHaveLength(2);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("refuses a redirect to any host other than avatars.githubusercontent.com", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      const calls: Call[] = [];
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, { "https://github.com/pushowl.png?size=64": redirect("https://evil.example/a.png") }), now: () => 0 });
      expect(await reader.read("pushowl")).toBeNull();
      expect(calls.map((call) => call.url)).toEqual(["https://github.com/pushowl.png?size=64"]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("remembers a failure for an hour, then tries again", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      const calls: Call[] = [];
      let clock = 0;
      const answers: Record<string, Response> = { "https://github.com/ghost.png?size=64": new Response(null, { status: 404 }) };
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, answers), now: () => clock });
      expect(await reader.read("ghost")).toBeNull();
      expect(await reader.read("ghost")).toBeNull();
      expect(calls).toHaveLength(1);
      clock = 3_600_001;
      answers["https://github.com/ghost.png?size=64"] = new Response(null, { status: 404 });
      expect(await reader.read("ghost")).toBeNull();
      expect(calls).toHaveLength(2);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("refuses an oversized or non-image body", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      const big = new Response(Buffer.alloc(300 * 1024, 1), { status: 200 });
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch([], { "https://github.com/big.png?size=64": redirect(AVATAR), [AVATAR]: big }), now: () => 0 });
      expect(await reader.read("big")).toBeNull();
      const text = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch([], { "https://github.com/txt.png?size=64": redirect(AVATAR), [AVATAR]: new Response("<html>", { status: 200 }) }), now: () => 0 });
      expect(await text.read("txt")).toBeNull();
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("shares one request between simultaneous reads of the same owner", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphise-avatars-"));
    try {
      const calls: Call[] = [];
      const reader = createGitHubAvatars({ cacheDir: dir, fetch: fakeFetch(calls, { "https://github.com/pushowl.png?size=64": redirect(AVATAR), [AVATAR]: image() }), now: () => 0 });
      const [a, b] = await Promise.all([reader.read("pushowl"), reader.read("pushowl")]);
      expect(a).toEqual(PNG);
      expect(b).toEqual(PNG);
      expect(calls).toHaveLength(2);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
