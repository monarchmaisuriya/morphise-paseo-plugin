import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const mcpServerStatusSchema = z.enum(["connected", "needs-auth", "failed", "disabled"]);
export type McpServerStatus = z.output<typeof mcpServerStatusSchema>;
export const mcpTransportSchema = z.enum(["stdio", "http", "sse"]);
export type McpTransport = z.output<typeof mcpTransportSchema>;
const text = (max: number) => z.string().max(max).refine((value) => !value.includes("\0"), "Remove null characters");
const configKey = z.string().min(1).max(128).refine((value) => !["__proto__", "prototype", "constructor"].includes(value), "Choose a different key");
const secretPatch = z.record(configKey, text(8192).nullable()).refine((value) => Object.keys(value).length <= 50, "Use at most 50 values");

export const mcpNativeServerSchema = z.object({
  name: z.string().max(256),
  transport: z.enum(["stdio", "http", "sse", "unknown"]),
  command: z.string().max(4096), args: z.array(z.string().max(4096)).max(100), url: z.string().max(2048),
  envKeys: z.array(z.string().max(128)).max(50), headerKeys: z.array(z.string().max(128)).max(50),
  // null: the provider has no on/off for this entry here, or the entry leaves it at the provider default.
  enabled: z.boolean().nullable(), canToggle: z.boolean(), editable: z.boolean(),
  extraKeys: z.array(z.string().max(128)).max(100),
});
export type McpNativeServer = z.output<typeof mcpNativeServerSchema>;
export const mcpSourceSchema = z.object({
  id: z.string().max(64), label: z.string().max(2048),
  state: z.enum(["ok", "absent", "invalid", "too-large", "unreadable"]),
  writable: z.boolean(), revision: z.string().max(128), toggleRevision: z.string().max(128), servers: z.array(mcpNativeServerSchema).max(2000),
});
export type McpSource = z.output<typeof mcpSourceSchema>;
export const mcpProviderConfigSchema = z.object({
  id: z.string().max(256), label: z.string().max(256), available: z.boolean(), supported: z.boolean(),
  transports: z.array(mcpTransportSchema), sources: z.array(mcpSourceSchema).max(1000), notices: z.array(z.string().max(500)).max(100),
});
export type McpProviderConfig = z.output<typeof mcpProviderConfigSchema>;
export const mcpLegacySchema = z.object({
  revision: z.string().max(128),
  servers: z.array(z.object({ id: z.string(), name: z.string(), transport: mcpTransportSchema, enabled: z.boolean(), providers: z.array(z.string()) })).max(100),
});
export const mcpOverviewSchema = z.object({
  providers: z.array(mcpProviderConfigSchema).max(200), legacy: mcpLegacySchema.nullable(),
  notices: z.array(z.string().max(500)).max(100), backupDirectory: z.string().max(4096), scannedAt: z.string(),
});
export type McpOverview = z.output<typeof mcpOverviewSchema>;

const target = { provider: z.string().min(1).max(256), sourceId: z.string().min(1).max(64), revision: z.string().max(128) };
export const mcpNativeWriteSchema = z.object({
  transport: mcpTransportSchema, command: text(4096), args: z.array(text(4096)).max(100), url: text(2048),
  env: secretPatch, headers: secretPatch,
}).strict();
export type McpNativeWrite = z.output<typeof mcpNativeWriteSchema>;
export const mcpSaveInputSchema = z.object({ ...target, originalName: z.string().max(256).optional(), name: z.string().min(1).max(256), server: mcpNativeWriteSchema }).strict();
export type McpSaveInput = z.output<typeof mcpSaveInputSchema>;
export const mcpEntryInputSchema = z.object({ ...target, name: z.string().min(1).max(256) }).strict();
export const mcpToggleInputSchema = mcpEntryInputSchema.extend({ enabled: z.boolean() }).strict();
const done = z.object({ revision: z.string(), notice: z.string().max(500).optional() });
export const mcpMoveResultSchema = z.object({ results: z.array(z.object({ server: z.string(), provider: z.string(), moved: z.boolean(), reason: z.string().max(500) })).max(10000) });
export type McpMoveResult = z.output<typeof mcpMoveResultSchema>;

// Live status from the provider's own CLI, per server name; providers without a status command are absent.
export const mcpStatusSchema = z.object({ providers: z.record(z.string().max(256), z.record(z.string().max(256), mcpServerStatusSchema)) });
export type McpStatus = z.output<typeof mcpStatusSchema>;
export const readMcpStatus = defineRpc({ name: "mcp.config.status", input: z.object({ refresh: z.boolean() }).strict(), output: mcpStatusSchema });
export const signInMcp = defineRpc({ name: "mcp.config.signin", input: z.object({ provider: z.string().min(1).max(256), name: z.string().min(1).max(256) }).strict(), output: z.object({ url: z.string().max(8192) }) });
export const readMcpConfig = defineRpc({ name: "mcp.config.list", input: z.object({}), output: mcpOverviewSchema });
export const saveMcpConfig = defineRpc({ name: "mcp.config.save", input: mcpSaveInputSchema, output: done });
export const deleteMcpConfig = defineRpc({ name: "mcp.config.delete", input: mcpEntryInputSchema, output: done });
export const toggleMcpConfig = defineRpc({ name: "mcp.config.toggle", input: mcpToggleInputSchema, output: done });
export const deleteLegacyMcp = defineRpc({ name: "mcp.config.legacy.delete", input: z.object({ id: z.string().max(64), revision: z.string().max(128) }).strict(), output: done });
export const moveLegacyMcps = defineRpc({ name: "mcp.config.move", input: z.object({ revision: z.string().max(128) }).strict(), output: mcpMoveResultSchema });
