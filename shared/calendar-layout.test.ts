import { expect, it } from "vitest";
import { durationText } from "./calendar-layout";

it("formats short durations without rounding them into decimal hours", () => {
  expect(durationText(35000)).toBe("35 sec");
  expect(durationText(720000)).toBe("12 min");
  expect(durationText(4800000)).toBe("1 h 20 min");
});
