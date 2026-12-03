import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
vi.mock("node:child_process", () => ({ execFile: (_program: string, _args: string[], _options: object, callback: (error: Error | null, stdout: string) => void) => callback(null, "tool 1.2.3") }));
import { registerProviderUpdates, versionState } from "./provider-updates";

it("compares numeric stable versions and never calls unknown or prerelease versions current", () => {
  expect(versionState("2.9.0", "2.10.0")).toBe("update");
  expect(versionState("2.10.0", "2.10.0")).toBe("current");
  expect(versionState("3.0.0", "2.10.0")).toBe("newer");
  expect(versionState(null, "2.10.0")).toBe("unknown");
  expect(versionState("2.10.0-beta", "2.10.0")).toBe("unknown");
});

it("returns unknown on failed or malformed registry checks through the registered operation", async () => {
  let handler!: () => Promise<{ providers: { state: string; latest: string | null }[] }>;
  registerProviderUpdates({ handle: (_contract: unknown, run: typeof handler) => { handler = run; } } as unknown as PluginServerContext);
  const request = vi.spyOn(globalThis, "fetch");
  try {
    request.mockRejectedValue(new Error("offline"));
    expect((await handler()).providers).toMatchObject([{ state: "unknown", latest: null }, { state: "unknown", latest: null }, { state: "unknown", latest: null }]);
    request.mockImplementation(async () => new Response("not json"));
    expect((await handler()).providers[0]).toMatchObject({ state: "unknown", latest: null });
    request.mockImplementation(async () => new Response('{"version":"1.2.4"}'));
    expect((await handler()).providers).toMatchObject([{ state: "update", latest: "1.2.4" }, { state: "update", latest: "1.2.4" }, { state: "update", latest: "1.2.4" }]);
    request.mockImplementation(async () => new Response("x", { status: 503 }));
    expect((await handler()).providers[0].state).toBe("unknown");
    request.mockImplementation(async () => new Response("x".repeat(262145)));
    expect((await handler()).providers[0].state).toBe("unknown");
  } finally { request.mockRestore(); }
});
