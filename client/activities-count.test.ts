import { expect, it } from "vitest";
import { activitiesCount } from "./activities-target";

it("counts open prompts, questions and members waiting on you", () => {
  expect(activitiesCount(null)).toBe(0);
  const brief = { permissions: [{ id: "p", title: "Run" }], questions: [{ id: "q" }, { id: "r" }] };
  expect(activitiesCount({ brief, members: [{ needsYou: 2 }, { needsYou: 0 }], helper: true } as never)).toBe(5);
  expect(activitiesCount({ brief: null, members: [], helper: false })).toBe(0);
});
