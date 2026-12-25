// The channels of a colour a theme gives as #rgb, #rrggbb, #rrggbbaa, rgb() or rgba() (alpha 0 to 1);
// null for any other form.
function channels(color: string): { red: number; green: number; blue: number; alpha: number } | null {
  const value = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex.slice(0, 6);
    const [red, green, blue] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
    return { red, green, blue, alpha: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1 };
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value);
  if (rgb) return { red: Number(rgb[1]), green: Number(rgb[2]), blue: Number(rgb[3]), alpha: rgb[4] === undefined ? 1 : Number(rgb[4]) };
  return null;
}

// A colour at the given opacity (0 to 1); null for a form `channels` does not read, so callers pick
// a visible fallback instead of an invalid colour string.
export function withAlpha(color: string, alpha: number): string | null {
  const parts = channels(color);
  return parts ? `rgba(${parts.red}, ${parts.green}, ${parts.blue}, ${+(parts.alpha * alpha).toFixed(3)})` : null;
}

// Paseo themes have no blue or purple, so these two hues are fixed; both read on light and dark.
export const BLUE = "#4c8dff";
export const PURPLE = "#a371f7";
/** What an Activities card is about: work under way, agents and pull requests, or things made and measured. */
export type CardHue = "work" | "teamwork" | "output";
// Deeper on light themes, so an icon keeps 3:1 contrast on a card's gray there too.
const CARD_HUES = { dark: { teamwork: PURPLE, output: "#3fb5a3" }, light: { teamwork: "#7d4fd8", output: "#12796d" } } as const;
export function cardHue(colors: StatusColors, hue: CardHue): string {
  return hue === "work" ? statusColor(colors, "running") : CARD_HUES[isDarkSurface(colors.surface0) ? "dark" : "light"][hue];
}
// A due reminder: orange, apart from the amber of "waiting on you".
export const REMINDER_DUE = "#e8873a";
// Priority marks: High a slightly darker yellow, Medium a light yellow, each in a shade that keeps 3:1 contrast against
// the theme's background (light yellow on a white page would not).
export const PRIORITY_YELLOWS = { dark: { high: "#d9a62a", medium: "#f0d77a" }, light: { high: "#a87a0c", medium: "#c9a227" } } as const;
// Done is gray: the theme's muted text colour, drawn faint in the sidebar (as in 0.7).
export const DONE_OPACITY = 0.6;

type StatusColors = { statusWarning: string; statusDanger: string; statusSuccess: string; foregroundMuted: string; foreground: string; surface0: string };
type Status = "needs_input" | "failed" | "running" | "waiting" | "attention" | "done";

// Paseo's own running dot (its statusDotRunning, Paseo 0.16), which plugin themes do not carry:
// a lighter blue on dark backgrounds, a deeper one on light.
const RUNNING_ON_DARK = "#5caaf6";
const RUNNING_ON_LIGHT = "#268ae0";

/** Whether a background is dark, by its brightness; a form `channels` does not read (a colour name) counts as dark, as Paseo's default theme is. */
export function isDarkSurface(color: string): boolean {
  const parts = channels(color);
  return !parts || 0.299 * parts.red + 0.587 * parts.green + 0.114 * parts.blue < 128;
}

// One colour per status, used wherever a status is drawn: waiting on you amber, failed red,
// running Paseo's blue, finished but unread green, done gray (drawn at DONE_OPACITY in the sidebar).
export function statusColor(colors: StatusColors, status: Status): string {
  if (status === "needs_input") return colors.statusWarning;
  if (status === "failed") return colors.statusDanger;
  // Waiting on background work or other agents: Paseo 0.21 draws it with the running blue.
  if (status === "running" || status === "waiting") return isDarkSurface(colors.surface0) ? RUNNING_ON_DARK : RUNNING_ON_LIGHT;
  if (status === "attention") return colors.statusSuccess;
  return colors.foregroundMuted;
}

/** The colour of each status spinner (shared/status-dot.ts): the theme's own status colours and Paseo's running blue; a
 * finished chat not yet looked at is green. */
export function statusDotColor(colors: StatusColors, dot: "waiting_on_you" | "running" | "failed" | "done_unread"): string {
  if (dot === "waiting_on_you") return colors.statusWarning;
  if (dot === "running") return isDarkSurface(colors.surface0) ? RUNNING_ON_DARK : RUNNING_ON_LIGHT;
  if (dot === "failed") return colors.statusDanger;
  return colors.statusSuccess;
}

// Letter tiles for projects, as Paseo's own sidebar draws them; picked by the project's name.
// Project tiles take a hue, never gray, white or black, so every project reads as its own.
const TILE_COLORS = [
  "#b05c80", // rose
  "#c08a3e", // amber
  "#4f9a8f", // teal
  "#5b7fc7", // blue
  "#8a6cc7", // violet
  "#c76b5b", // coral
  "#6b9a4f", // green
  "#3a9cc4", // cyan
  "#6a5fd1", // indigo
  "#b54fb0", // magenta
  "#c24d5e", // crimson
  "#d07a2f", // orange
  "#2e9a76", // emerald
  "#8e4f8f", // plum
  "#a5553a", // brick
  "#b08d2a", // mustard
];
export function tileColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
}
