import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
const processBoundary = vi.hoisted(() => ({ hold: false, callbacks: [] as Array<(error: Error | null, stdout: string) => void> }));
vi.mock("node:child_process", () => ({ execFile: (_program: string, _args: string[], _options: object, callback: (error: Error | null, stdout: string) => void) => { if (processBoundary.hold) processBoundary.callbacks.push(callback); else callback(null, "tool 1.2.3"); } }));
import { registerProviderUpdates, versionState } from "./provider-updates";

it("compares numeric stable versions and never calls unknown or prerelease versions current", () => {
  expect(versionState("2.9.0", "2.10.0")).toBe("update");
  expect(versionState("2.10.0", "2.10.0")).toBe("current");
  expect(versionState("3.0.0", "2.10.0")).toBe("newer");
  expect(versionState(null, "2.10.0")).toBe("unknown");
  expect(versionState("2.10.0-beta", "2.10.0")).toBe("unknown");
});

it("does not start registry requests after scheduled consent is revoked during version discovery", async () => {
  processBoundary.hold = true;
  processBoundary.callbacks = [];
  const request = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected registry request"));
  try {
    const check = registerProviderUpdates({ handle: () => {} } as unknown as PluginServerContext);
    let enabled = true;
    const pending = check(async () => enabled);
    enabled = false;
    processBoundary.callbacks[0]!(null, "tool 1.2.3");
    processBoundary.callbacks[1]!(null, "tool 1.2.3");
    processBoundary.callbacks[2]!(null, "tool 1.2.3");
    const result = await pending;
    expect(request).not.toHaveBeenCalled();
    expect(result.providers[0]?.note).toContain("revoked");
  } finally { processBoundary.hold = false; request.mockRestore(); }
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
