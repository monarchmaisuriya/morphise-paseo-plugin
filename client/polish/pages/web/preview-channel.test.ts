import { expect, it, vi } from "vitest";
import { previewChannel, choiceScope } from "./preview-channel";

it("routes only the current frame's session, then unsubscribes", () => {
  const frame = { postMessage: vi.fn() };
  const bridge = previewChannel("abc", () => frame);
  const receive = vi.fn();
  const off = bridge.listen(receive);
  const payload = { type: "review-target" };
  bridge.post(payload);
  const data = frame.postMessage.mock.calls[0]![0];
  expect(data).toEqual({ type: "morphise-preview", version: 1, session: "abc", payload });
  bridge.receive({}, data);
  bridge.receive(frame, { ...data, session: "old" });
  bridge.receive(frame, { ...data, version: 2 });
  bridge.receive(frame, { ...data, payload: [] });
  bridge.receive(frame, { ...data, type: "cp-html-ask" });
  expect(receive).not.toHaveBeenCalled();
  bridge.receive(frame, data);
  off();
  bridge.receive(frame, data);
  expect(receive.mock.calls).toEqual([[payload]]);
});

it("keeps choices scoped to one published self-contained occurrence", () => {
  const page = { hostId: "server", workspaceId: "ws", agentId: "chat", sourceCallId: "call", id: "a".repeat(64), html: "<!-- morphise-resources: self-contained-v1 -->\n<p>test</p>" };
  const scope = choiceScope(page);
  expect(scope).toBeTruthy();
  expect(choiceScope({ ...page, html: "<p>external resources</p>" })).toBeUndefined();
  for (const name of ["hostId", "workspaceId", "agentId", "sourceCallId", "id"]) {
    expect(choiceScope({ ...page, [name]: "" })).toBeUndefined();
    expect(choiceScope({ ...page, [name]: "b".repeat(64) })).not.toEqual(scope);
  }
});
