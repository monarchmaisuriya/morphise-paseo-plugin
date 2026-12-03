import { expect, it } from "vitest";
import { CURSOR_DARK } from "./cursor-theme";

it("keeps Cursor Dark surfaces neutral with the linked theme's blue button accent", () => {
  const { accent, ...neutral } = CURSOR_DARK.colors;
  for (const color of [...Object.values(neutral), CURSOR_DARK.sidebar]) {
    expect(color.slice(1, 3), color).toBe(color.slice(3, 5));
    expect(color.slice(3, 5), color).toBe(color.slice(5, 7));
  }
  expect(CURSOR_DARK.colors.background).toBe("#141414");
  expect(accent).toBe("#4c9df3");
});

it("keeps primary and secondary text readable on neutral raised and control surfaces", () => {
  const luminance = (hex: string) => {
    const value = parseInt(hex.slice(1, 3), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  for (const front of [CURSOR_DARK.colors.foreground, CURSOR_DARK.colors.mutedForeground, CURSOR_DARK.colors.ring]) {
    for (const back of [CURSOR_DARK.colors.background, CURSOR_DARK.colors.raised, CURSOR_DARK.colors.control]) {
      expect((luminance(front) + 0.05) / (luminance(back) + 0.05), `${front} on ${back}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
