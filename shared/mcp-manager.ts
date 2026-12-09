import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { LEGACY_HTML_SERVER, MORPHISE_HTML_SERVER } from "./polish/html";

const safeKey = z.string().min(1).max(128).refine((value) => !["__proto__", "prototype", "constructor"].includes(value), "Choose a different key");
export const mcpName = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/).refine((value) => !["paseo", MORPHISE_HTML_SERVER, LEGACY_HTML_SERVER, "__proto__", "prototype", "constructor"].includes(value), "This server name is reserved");
export const mcpValues = z.record(safeKey, z.string().max(8192)).refine((value) => Object.keys(value).length <= 50, "Use at most 50 values");
export const mcpSecretPatch = z.record(safeKey, z.string().max(8192).nullable()).refine((value) => Object.keys(value).length <= 50, "Use at most 50 values");
export const mcpUrl = z.string().max(2048).refine((value) => {
  if (value.trim() !== value || /[\s\\@?#]/.test(value)) return false;
  return /^https:\/\/(?:[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?|\[[0-9a-fA-F:]+\])(?::[0-9]{1,5})?(?:\/[^\s]*)?$/.test(value) || /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?(?:\/[^\s]*)?$/.test(value);
}, "Use HTTPS (or loopback HTTP), without credentials, query or fragment");
export const mcpServerSchema = z.object({
  id: z.string().uuid(), name: mcpName, enabled: z.boolean(), providers: z.array(z.string().min(1).max(128)).max(100),
  transport: z.enum(["stdio", "http", "sse"]), command: z.string().max(4096), args: z.array(z.string().max(4096)).max(100), url: z.string().max(2048),
  env: mcpValues, headers: mcpValues,
}).strict();
export type McpServer = z.output<typeof mcpServerSchema>;
export const mcpViewSchema = mcpServerSchema.omit({ env: true, headers: true }).extend({ envKeys: z.array(z.string()), headerKeys: z.array(z.string()) });
export type McpServerView = z.output<typeof mcpViewSchema>;
export const mcpListSchema = z.object({ revision: z.string().max(128), servers: z.array(mcpViewSchema).max(100) });
export type McpList = z.output<typeof mcpListSchema>;
export const mcpSaveSchema = mcpServerSchema.omit({ id: true, env: true, headers: true }).extend({ id: z.string().uuid().optional(), revision: z.string().max(128), env: mcpSecretPatch, headers: mcpSecretPatch }).strict();
export type McpSave = z.output<typeof mcpSaveSchema>;
export const listMcps = defineRpc({ name: "mcp.list", input: z.object({}), output: mcpListSchema });
export const saveMcp = defineRpc({ name: "mcp.save", input: mcpSaveSchema, output: mcpListSchema });
export const deleteMcp = defineRpc({ name: "mcp.delete", input: z.object({ id: z.string().uuid(), revision: z.string() }).strict(), output: mcpListSchema });
export const mcpProviderSchema = z.object({ id: z.string(), label: z.string(), available: z.boolean(), support: z.enum(["supported", "unsupported", "unknown"]) });
export type McpProvider = z.output<typeof mcpProviderSchema>;
export const listMcpProviders = defineRpc({ name: "mcp.providers", input: z.object({}), output: z.array(mcpProviderSchema) });
