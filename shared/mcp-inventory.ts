import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const mcpDeclarationSchema = z.object({
  name: z.string().max(256), transport: z.enum(["stdio", "http", "sse", "unknown"]),
  source: z.string().max(2048), scope: z.enum(["user", "project", "managed", "inline"]),
  configured: z.enum(["enabled", "disabled", "unknown"]),
});
export type McpDeclaration = z.output<typeof mcpDeclarationSchema>;
export const mcpInventoryProviderSchema = z.object({
  id: z.string(), label: z.string(), available: z.boolean(),
  coverage: z.enum(["inspected", "partial", "unsupported", "failed"]),
  entries: z.array(mcpDeclarationSchema).max(2000), notices: z.array(z.string().max(500)).max(100),
});
export type McpInventoryProvider = z.output<typeof mcpInventoryProviderSchema>;
export const mcpInventorySchema = z.object({ providers: z.array(mcpInventoryProviderSchema).max(200), notices: z.array(z.string().max(500)).max(100), scannedAt: z.string() });
export type McpInventory = z.output<typeof mcpInventorySchema>;
export const readMcpInventory = defineRpc({ name: "mcp.inventory", input: z.object({}), output: mcpInventorySchema });
