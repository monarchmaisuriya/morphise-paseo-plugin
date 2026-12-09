import { expect, it } from "vitest";
import { mcpName, mcpUrl } from "./mcp-manager";

it("accepts only remote HTTPS or loopback HTTP without embedded credentials", () => {
  expect(mcpUrl.safeParse("https://example.com/mcp").success).toBe(true);
  expect(mcpUrl.safeParse("http://127.0.0.1:1234/mcp").success).toBe(true);
  expect(mcpUrl.safeParse("http://[::1]:1234/mcp").success).toBe(true);
  expect(mcpUrl.safeParse("http://example.com/mcp").success).toBe(false);
  expect(mcpUrl.safeParse("https://user:secret@example.com/mcp").success).toBe(false);
  expect(mcpUrl.safeParse("https://example.com/mcp?token=value").success).toBe(false);
  expect(mcpUrl.safeParse("https://example.com/mcp#value").success).toBe(false);
  expect(mcpUrl.safeParse("").success).toBe(false);
});

it("refuses server names reserved by the host and existing page tools", () => {
  expect(mcpName.safeParse("my-tools").success).toBe(true);
  expect(mcpName.safeParse("paseo").success).toBe(false);
  expect(mcpName.safeParse("morphise_pages").success).toBe(false);
  expect(mcpName.safeParse("constructor").success).toBe(false);
});
