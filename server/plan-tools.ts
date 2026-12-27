import { activeProfile, type ProfileDocument } from "../shared/document";
import type { SettingsState } from "./settings-watch";
import { TITLE_HELPER } from "./titles";

// The steps card draws an agent's plan, which Paseo builds from Claude Code's task-list tools
// (TodoWrite, TaskCreate, TaskUpdate). Claude Code gives those tools only to older models (Opus
// 4.7, Sonnet 4.6, Haiku 4.5 and earlier) unless CLAUDE_CODE_ENABLE_TODO_TOOLS=1 is set
// (code.claude.com/docs/en/tools-reference.md#task-tool-availability), so on newer models the
// card never had a plan to show. While the card is on, every Claude agent is launched with it.
// Legacy native task history remains readable. New publication guidance is provider-independent
// and is attached on every open by step-publication.ts.

export const TODO_TOOLS_ENV = "CLAUDE_CODE_ENABLE_TODO_TOOLS";

interface ProfileReader {
  read(): Promise<SettingsState<ProfileDocument>>;
}

interface OpenRequest {
  provider: string;
  env?: Record<string, string>;
  metadata?: Readonly<Record<string, unknown>>;
}

// Morphise's title helper is told to use no tools; it gets neither the task-list tools nor the request to use them.
const isTitleHelper = (metadata: Readonly<Record<string, unknown>> | undefined) => metadata?.[TITLE_HELPER] === true;

const isClaude = (provider: string) => provider === "claude" || provider.startsWith("claude/");

// Whether the steps card is on. An unreadable profile counts as off, so the agent starts as Paseo would start it.
async function stepsCardOn(profile: ProfileReader, purpose: string): Promise<boolean> {
  try {
    const state = await profile.read();
    return state.status === "ready" && activeProfile(state.values).sidebar.view.stepsCard !== false;
  } catch (error) {
    console.error(`[morphise] Could not read the profile to ${purpose}`, error);
    return false;
  }
}

export function createPlanTools(profile: ProfileReader) {
  return async <Request extends OpenRequest>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (!isClaude(request.provider) || isTitleHelper(request.metadata)) return undefined;
    // A value the user set for this launch wins.
    if (request.env && TODO_TOOLS_ENV in request.env) return undefined;
    if (!(await stepsCardOn(profile, "give the agent its task-list tools"))) return undefined;
    return { ...request, env: { ...request.env, [TODO_TOOLS_ENV]: "1" } };
  };
}
