import { expect, it, vi } from "vitest";
import { briefLines } from "../shared/chat-brief";
import { followChatLines } from "./chat-lines";

function fakeClient(answers: (() => Promise<unknown>)[]) {
  let push: () => void = () => {};
  let released = 0;
  const client = {
    rpc: vi.fn(async (contract: unknown) => { expect(contract).toBe(briefLines); return (answers.shift() ?? (async () => ({ lines: [] })))(); }),
    subscribe: (_contract: unknown, _input: unknown, onEvent: () => void) => { push = onEvent; return { ready: Promise.resolve(), release: () => { released++; } }; },
  };
  return { client, push: () => push(), released: () => released };
}
const line = (text: string) => ({ agentId: "a", kind: "question", text });
const settle = () => new Promise((done) => setTimeout(done, 0));

it("reads every line at the start and again when one changes, then lets go", async () => {
  const fake = fakeClient([async () => ({ lines: [line("Merge?")] }), async () => ({ lines: [] })]);
  const { store, stop } = followChatLines(fake.client as never);
  await settle();
  expect(store.get().get("a")?.text).toBe("Merge?");
  fake.push();
  await settle();
  expect(store.get().size).toBe(0);
  stop();
  expect(fake.released()).toBe(1);
});

it("keeps the newest answer when an older one arrives late, and the last one when a read fails", async () => {
  let late: (value: unknown) => void = () => {};
  const fake = fakeClient([() => new Promise((done) => { late = done; }), async () => ({ lines: [line("New")] }), async () => { throw new Error("offline"); }]);
  const { store } = followChatLines(fake.client as never);
  fake.push();
  await settle();
  late({ lines: [line("Old")] });
  await settle();
  expect(store.get().get("a")?.text).toBe("New");
  fake.push();
  await settle();
  expect(store.get().get("a")?.text).toBe("New");
});

it("keeps the object of a line that did not change, so its row is not redrawn", async () => {
  const fake = fakeClient([async () => ({ lines: [line("Merge?"), { agentId: "b", kind: "paste", text: "RCA" }] }), async () => ({ lines: [line("Merge?"), { agentId: "b", kind: "paste", text: "PR" }] })]);
  const { store } = followChatLines(fake.client as never);
  await settle();
  const before = store.get();
  fake.push();
  await settle();
  expect(store.get().get("a")).toBe(before.get("a"));
  expect(store.get().get("b")?.text).toBe("PR");
});
