import { expect, it } from "vitest";
import { createPrStatus } from "./pr-status";

const url = (number: number) => `https://github.com/acme/web/pull/${number}`;
const pr = (number: number) => ({ url: url(number), number, repo: "acme/web", at: null, status: null });
function setup() {
  let now = 0;
  const state = { value: "OPEN", fail: false };
  const calls: string[] = [], logs: string[] = [];
  const store = createPrStatus({
    now: () => now, log: (message) => { logs.push(message); },
    gh: async (args) => { calls.push(args[2]!); if (state.fail) throw new Error("gh is not signed in"); return JSON.stringify({ number: 1, url: args[2], title: "x", state: state.value, isDraft: false, reviewDecision: "APPROVED", mergeable: "MERGEABLE", statusCheckRollup: [] }); },
  });
  return { store, calls, logs, state, pass: (ms: number) => { now += ms; } };
}
const MINUTE = 60_000;

it("adds a status once GitHub answered, and says whether anything changed", async () => {
  const { store } = setup();
  expect(store.attach([pr(1)])[0]!.status).toBeNull();
  expect(await store.refresh([pr(1)], "auto")).toBe(true);
  expect(store.attach([pr(1)])[0]!.status).toMatchObject({ state: "open", checks: "none", review: "approved" });
});

it("asks at most once in 5 minutes on its own, and once in 30 seconds after a turn or a press", async () => {
  const { store, calls, pass } = setup();
  await Promise.all([store.refresh([pr(1)], "auto"), store.refresh([pr(1)], "auto")]);
  pass(4 * MINUTE); await store.refresh([pr(1)], "auto");
  expect(calls).toHaveLength(1);
  await store.refresh([pr(1)], "turn");
  pass(10_000); await store.refresh([pr(1)], "press");
  expect(calls).toHaveLength(2);
  pass(5 * MINUTE); expect(await store.refresh([pr(1)], "auto")).toBe(false);
  expect(calls).toHaveLength(3);
});

it("asks again about a merged pull request only on a press", async () => {
  const { store, calls, state, pass } = setup();
  state.value = "MERGED"; await store.refresh([pr(1)], "auto");
  pass(60 * MINUTE); await store.refresh([pr(1)], "auto"); await store.refresh([pr(1)], "turn");
  expect(calls).toHaveLength(1);
  await store.refresh([pr(1)], "press");
  expect(calls).toHaveLength(2);
});

it("keeps the last status when GitHub cannot be reached, logs a reason once, and does not hammer it", async () => {
  const { store, calls, logs, state, pass } = setup();
  await store.refresh([pr(1)], "auto");
  state.fail = true;
  for (let index = 0; index < 3; index++) { pass(6 * MINUTE); await store.refresh([pr(1)], "auto"); await store.refresh([pr(1)], "auto"); }
  expect(calls).toHaveLength(4);
  expect(logs).toHaveLength(1);
  expect(store.attach([pr(1)])[0]!.status?.state).toBe("open");
});

it("counts the 5 minutes from the question, however long GitHub takes to answer", async () => {
  let now = 0, calls = 0;
  const store = createPrStatus({ now: () => now, log: () => {}, gh: async () => { calls++; now += 20_000; return JSON.stringify({ number: 1, url: url(1), title: "x", state: "OPEN", statusCheckRollup: [] }); } });
  await store.refresh([pr(1)], "auto");
  now = 5 * MINUTE;
  await store.refresh([pr(1)], "auto");
  expect(calls).toBe(2);
});
