import { expect, it } from "vitest";
import { mcpInjection, mcpProviderSupport, registerMcpManagerServer } from "./register";
import { listMcpProviders } from "../../shared/mcp-manager";
import type { McpServer } from "../../shared/mcp-manager";

const entry: McpServer = { id: "12345678-1234-4234-8234-123456789abc", name: "tools", enabled: true, providers: ["custom/provider"], transport: "stdio", command: "local-tools", args: ["serve"], env: { TOKEN: "synthetic" }, headers: {}, url: "" };

it("injects enabled servers only into explicitly assigned interactive providers", () => {
  expect(mcpInjection([entry], { provider: "custom/provider", purpose: "interactive", background: false })).toEqual({ tools: { type: "stdio", command: "local-tools", args: ["serve"], env: { TOKEN: "synthetic" } } });
  expect(mcpInjection([entry], { provider: "other", purpose: "interactive", background: false })).toEqual({});
  expect(mcpInjection([entry], { provider: "custom/provider", purpose: "history", background: false })).toEqual({});
});

it("does not inject disabled entries or background helpers", () => {
  expect(mcpInjection([{ ...entry, enabled: false }], { provider: "custom/provider", purpose: "interactive", background: false })).toEqual({});
  expect(mcpInjection([entry], { provider: "custom/provider", purpose: "interactive", background: true })).toEqual({});
});

it("preserves HTTP and SSE headers and does not supply process fields", () => {
  const http = { ...entry, transport: "http" as const, url: "https://example.com/mcp", headers: { Authorization: "synthetic" } };
  expect(mcpInjection([http], { provider: "custom/provider", purpose: "interactive", background: false })).toEqual({ tools: { type: "http", url: "https://example.com/mcp", headers: { Authorization: "synthetic" } } });
  expect(mcpInjection([{ ...http, transport: "sse" }], { provider: "custom/provider", purpose: "interactive", background: false })).toEqual({ tools: { type: "sse", url: "https://example.com/mcp", headers: { Authorization: "synthetic" } } });
});

it("discovers every provider without claiming unknown compatibility", async () => {
  const handlers = new Map<string, (input: unknown, context: unknown) => unknown>();
  const remove = registerMcpManagerServer({ handle: (contract: { name: string }, handler: (input: unknown, context: unknown) => unknown) => handlers.set(contract.name, handler), addHook: () => () => {} } as never);
  const providers = await handlers.get(listMcpProviders.name)!({}, { paseo: { providers: { snapshot: async () => ({ entries: [{ provider: "claude", label: "Claude", enabled: true, status: "ready" }, { provider: "custom", label: "Custom", enabled: true, status: "unavailable" }] }) } } });
  expect(providers).toEqual([{ id: "claude", label: "Claude", available: true, support: "supported" }, { id: "custom", label: "Custom", available: false, support: "unknown" }]);
  expect(mcpProviderSupport("pi")).toBe("unknown");
  remove();
});

it("registers launch injection without replacing other Morphise server names", async () => {
  let hook: (payload: { request: Record<string, unknown> }) => Promise<unknown> = async () => undefined;
  const server = { handle: () => {}, addHook: (_name: string, handler: typeof hook) => { hook = handler; return () => {}; } };
  const store = { list: async () => ({ revision: "empty", servers: [] }), save: async () => ({ revision: "empty", servers: [] }), remove: async () => ({ revision: "empty", servers: [] }), definitions: async () => [entry] };
  const stop = registerMcpManagerServer(server as never, store);
  const request = { provider: "custom/provider", purpose: "interactive", background: false, mcpServers: { other: { type: "http", url: "https://example.com/mcp" } } };
  expect(await hook({ request })).toEqual({ ...request, mcpServers: { other: { type: "http", url: "https://example.com/mcp" }, tools: { type: "stdio", command: "local-tools", args: ["serve"], env: { TOKEN: "synthetic" } } } });
  await expect(hook({ request: { ...request, mcpServers: { tools: { type: "http", url: "https://example.com/mcp" } } } })).rejects.toThrow("conflicts");
  stop();
});

it("does not read private definitions for history or background opens and propagates storage failures", async () => {
  let hook: (payload: { request: Record<string, unknown> }) => Promise<unknown> = async () => undefined;
  const server = { handle: () => {}, addHook: (_name: string, handler: typeof hook) => { hook = handler; return () => {}; } };
  const store = { list: async () => ({ revision: "empty", servers: [] }), save: async () => ({ revision: "empty", servers: [] }), remove: async () => ({ revision: "empty", servers: [] }), definitions: async (): Promise<McpServer[]> => { throw new Error("MCP storage is corrupt."); } };
  const stop = registerMcpManagerServer(server as never, store);
  expect(await hook({ request: { provider: "custom/provider", purpose: "history", background: false } })).toBeUndefined();
  expect(await hook({ request: { provider: "custom/provider", purpose: "interactive", background: true } })).toBeUndefined();
  await expect(hook({ request: { provider: "custom/provider", purpose: "interactive", background: false, mcpServers: {} } })).rejects.toThrow("MCP storage is corrupt.");
  stop();
});
