import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { expect, it, vi } from "vitest";
import { authorizationUrl, createSignIn } from "./sign-in";

function fakeChild() {
  const child = new EventEmitter() as ChildProcess & EventEmitter;
  const stdout = new EventEmitter(), stderr = new EventEmitter();
  Object.assign(child, { stdout, stderr, kill: vi.fn(() => { child.emit("exit", null, "SIGTERM"); return true; }) });
  return { child, stdout, stderr };
}

it("accepts only an https link that calls back to this computer", () => {
  const callback = encodeURIComponent("http://localhost:64729/callback");
  expect(authorizationUrl(`Visit this URL to authorize:\n  https://mcp.example.com/authorize?client_id=x&redirect_uri=${callback}&state=y\n`)).toBe(`https://mcp.example.com/authorize?client_id=x&redirect_uri=${callback}&state=y`);
  expect(authorizationUrl(`https://mcp.example.com/authorize?redirect_uri=${encodeURIComponent("https://elsewhere.example/cb")}`)).toBeNull();
  expect(authorizationUrl(`http://mcp.example.com/authorize?redirect_uri=${callback}`)).toBeNull();
  expect(authorizationUrl("\x1b[2m https://docs.example.com/help \x1b[0m")).toBeNull();
});

it("runs the provider's login command from home, returns the link and keeps the command waiting for the callback", async () => {
  const { child, stdout } = fakeChild();
  const launch = vi.fn(() => child);
  const signIn = createSignIn({ launch, home: "/fixture-home" });
  const pending = signIn.start("opencode-v2", "brevo-amplitude");
  stdout.emit("data", Buffer.from(`Open https://mcp.example.com/authorize?redirect_uri=${encodeURIComponent("http://127.0.0.1:49333/cb")}\n`));
  expect(await pending).toEqual({ url: `https://mcp.example.com/authorize?redirect_uri=${encodeURIComponent("http://127.0.0.1:49333/cb")}` });
  expect(launch).toHaveBeenCalledWith("opencode", ["mcp", "auth", "brevo-amplitude"], "/fixture-home");
  expect(child.kill).not.toHaveBeenCalled();
  signIn.stopAll();
  expect(child.kill).toHaveBeenCalled();
});

it("uses each provider's documented login command and reports a command that offers no link", async () => {
  const calls: [string, string[]][] = [];
  const signIn = createSignIn({ launch: (file, args) => { calls.push([file, args]); const { child } = fakeChild(); setTimeout(() => child.emit("exit", 1, null), 0); return child; }, home: "/h" });
  expect(await signIn.start("claude", "docs")).toEqual({ error: "The provider did not offer a sign-in link. It may not use browser sign-in." });
  await signIn.start("codex", "notion");
  expect(calls).toEqual([["claude", ["mcp", "login", "docs", "--no-browser"]], ["codex", ["mcp", "login", "notion", "--no-browser"]]]);
  expect(await signIn.start("pi", "docs")).toEqual({ error: "This provider has no sign-in command." });
});

it("gives up when no link appears in time", async () => {
  const { child } = fakeChild();
  const signIn = createSignIn({ launch: () => child, home: "/h", urlTimeoutMs: 10 });
  expect(await signIn.start("claude", "docs")).toEqual({ error: "The provider did not offer a sign-in link." });
  expect(child.kill).toHaveBeenCalled();
});

it("reports a server OpenCode already holds valid credentials for as signed in", async () => {
  const { child, stdout } = fakeChild();
  const signIn = createSignIn({ launch: () => child, home: "/h" });
  const pending = signIn.start("opencode", "docs");
  stdout.emit("data", Buffer.from("◆\nd\no\nc\ns\n a l r e a d y\nh a s\nv a l i d\nc r e d e n t i a l s .\nRe-authenticate?"));
  expect(await pending).toEqual({ error: "Already signed in. Refresh to check again." });
  expect(child.kill).toHaveBeenCalled();
});
