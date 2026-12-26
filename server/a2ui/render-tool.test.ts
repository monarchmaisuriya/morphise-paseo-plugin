import { expect, it } from "vitest";
import { MOVED_KIND, TIMELINE_KIND } from "../../shared/a2ui/protocol";
import { forgetAgent, renderTool, settleTurn } from "./render-tool";

it("keeps forms in place at turn end and retires only a later turn's predecessor", async () => {
  const rows: { kind: string; id: string }[] = [];
  const timeline = { refetch: async () => ({ entries: [] }), append: async (row: typeof rows[number]) => { rows.push(row); } };
  const agent = { id: "form-owner" };
  const context = { agent, paseo: { agents: { ref: () => ({ timeline }) } } } as unknown as Parameters<typeof renderTool.execute>[1];
  const show = () => renderTool.execute({ messages: [{ createSurface: { surfaceId: "question" } }] }, context);
  await show();
  expect(rows[0]?.kind).toBe(TIMELINE_KIND);
  await settleTurn(agent.id, context.paseo);
  expect(rows).toHaveLength(1);
  await show();
  await settleTurn(agent.id, context.paseo);
  expect(rows.map(row => row.kind)).toEqual([TIMELINE_KIND, TIMELINE_KIND, MOVED_KIND]);
  expect(rows[1]?.id).not.toBe(rows[0]?.id);
  expect(rows[2]?.id).toBe(rows[0]?.id);
  forgetAgent(agent.id);
});
