import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Claude Code started through the Agent SDK (as Paseo starts Claude) leaves its claude.ai Artifacts server off; this environment variable
// turns it on, and the agent gets the mcp__claude-artifacts__* tools. Not documented by Anthropic, so a Claude Code release can change it.
// The idea and the variable come from alt3rn4t0r/paseo-claude-artifacts (MIT, see NOTICE.md).
export const CLAUDE_ARTIFACTS_ENV = "CLAUDE_CODE_ARTIFACT";

/** Whether Claude agents get the claude.ai Artifacts tools. Off by default: they publish to claude.ai under the signed-in account. */
export const claudeArtifactsSettings = defineSettings({ id: "claude-artifacts", scope: "host", version: 1, schema: z.object({ enabled: z.boolean().default(false) }) });

/** Claude providers, built in or custom, all have ids that start with "claude". */
export const isClaudeProvider = (provider: unknown) => typeof provider === "string" && provider.startsWith("claude");
