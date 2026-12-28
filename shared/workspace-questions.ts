import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const workspaceQuestions = defineRpc({ name: "workspace-questions.recent", input: z.object({ workspaceId: z.string().min(1).max(200) }), output: z.object({ questions: z.array(z.string()), incomplete: z.boolean() }) });

export function reusableQuestion(text: string): string | null {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const question = lines.length === 1 ? lines[0] : undefined;
  return question && question.length <= 300 && question.endsWith("?") && !question.startsWith("/") ? question : null;
}
