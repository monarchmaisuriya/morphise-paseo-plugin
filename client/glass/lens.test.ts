import { expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
const { lensMap } = await import("./web");

const at = (map: Uint8ClampedArray, w: number, x: number, y: number) => [map[(y * w + x) * 4]!, map[(y * w + x) * 4 + 1]!];

it("leaves the middle of a pane flat and bends only near its rim, pulling pixels in from further inside", () => {
  const w = 200, h = 100, map = lensMap(w, h, 18, 20);
  expect(at(map, w, 100, 50)).toEqual([128, 128]);
  expect(at(map, w, 30, 50)).toEqual([128, 128]);
  const [leftX] = at(map, w, 1, 50), [rightX] = at(map, w, 198, 50);
  const [, topY] = at(map, w, 100, 1), [, bottomY] = at(map, w, 100, 98);
  expect(leftX).toBeGreaterThan(200);
  expect(rightX).toBeLessThan(60);
  expect(topY).toBeGreaterThan(200);
  expect(bottomY).toBeLessThan(60);
  expect(at(map, w, 10, 50)[0]).toBeLessThan(leftX);
});
