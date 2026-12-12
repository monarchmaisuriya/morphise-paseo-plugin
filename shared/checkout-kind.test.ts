import { expect, it } from "vitest";
import { isMainCheckout } from "./checkout-kind";

it("marks a project's own git folder as its main checkout, never a worktree or a plain folder", () => {
  expect(isMainCheckout({ kind: "local_checkout" })).toBe(true);
  expect(isMainCheckout({ kind: "checkout" })).toBe(true);
  expect(isMainCheckout({ kind: "worktree" })).toBe(false);
  expect(isMainCheckout({ kind: "directory" })).toBe(false);
});
