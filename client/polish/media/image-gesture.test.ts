import { expect, it } from "vitest";
import { zoomImage } from "./image-gesture";

it("keeps the image point under the pointer fixed while zooming and clamps scale", () => {
  expect(zoomImage({ scale: 1, x: 0, y: 0 }, 2, { x: 50, y: 20 })).toEqual({ scale: 2, x: -50, y: -20 });
  expect(zoomImage({ scale: 2, x: -50, y: -20 }, 0.5, { x: 50, y: 20 })).toEqual({ scale: 1, x: 0, y: 0 });
  expect(zoomImage({ scale: 8, x: 0, y: 0 }, 2, { x: 0, y: 0 }).scale).toBe(8);
  expect(() => zoomImage({ scale: 1, x: 0, y: 0 }, Number.NaN, { x: 0, y: 0 })).toThrow("finite");
});
