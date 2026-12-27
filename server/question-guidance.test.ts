import { expect, it } from "vitest";
import { createQuestionGuidanceHook, QUESTION_GUIDANCE } from "./question-guidance";

const request = (extra: Record<string, unknown> = {}) => ({ purpose: "interactive", metadata: {}, appendSystemPrompt: ["earlier"], ...extra });

it("gives the agent per-question selection guidance while preserving earlier instructions", async () => {
  const result = await createQuestionGuidanceHook()({ request: request() });
  expect(result?.appendSystemPrompt).toEqual(["earlier", QUESTION_GUIDANCE]);
  expect(QUESTION_GUIDANCE).toContain("independent");
  expect(QUESTION_GUIDANCE).toContain("mutually exclusive");
  expect(QUESTION_GUIDANCE).toContain("multiple: true");
  expect(QUESTION_GUIDANCE).toContain("multiSelect: true");
});

it("skips history, helpers, unsupported providers and duplicate guidance", async () => {
  const hook = createQuestionGuidanceHook();
  expect(await hook({ request: request({ purpose: "history" }) })).toBeUndefined();
  expect(await hook({ request: request({ metadata: { "morphise.titleHelper": true } }) })).toBeUndefined();
  expect(await hook({ request: request({ capabilities: { tools: true, mcpServers: true, disabledTools: [], appendSystemPrompt: false } }) })).toBeUndefined();
  expect(await hook({ request: request({ appendSystemPrompt: [QUESTION_GUIDANCE] }) })).toBeUndefined();
});
