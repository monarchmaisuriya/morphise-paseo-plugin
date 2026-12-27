import type { PluginServerContext } from "@getpaseo/plugin/server";
import { appliesSystemPrompt, type OpenCapabilities } from "./open-capabilities";

export const QUESTION_GUIDANCE = "When asking structured questions, decide the selection mode for each question. Use multi-select when options are independent and several can apply together; use single-select for mutually exclusive alternatives. Set the mode explicitly using the field exposed by your available question tool (for example multiple: true in OpenCode, or multiSelect: true where that field is provided). Do not ask the user which widget to use, and do not make every question single-select by default. Tell the user to select all that apply for multi-select questions. If your tool has no multi-select field, use a supported form or ask separate questions rather than inventing a field. The user confirms multi-select choices and the final submission; never submit answers on their behalf.";

type OpenRequest = { purpose?: string; metadata?: Readonly<Record<string, unknown>>; appendSystemPrompt?: string[]; capabilities?: OpenCapabilities };

export function createQuestionGuidanceHook() {
  return async <Request extends OpenRequest>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (request.purpose === "history" || !appliesSystemPrompt(request.capabilities) || request.metadata?.["morphise.titleHelper"] === true || request.appendSystemPrompt?.includes(QUESTION_GUIDANCE)) return undefined;
    return { ...request, appendSystemPrompt: [...(request.appendSystemPrompt ?? []), QUESTION_GUIDANCE] };
  };
}

export function registerQuestionGuidance(server: PluginServerContext) {
  return server.addHook("agent.open.before", createQuestionGuidanceHook() as never);
}
