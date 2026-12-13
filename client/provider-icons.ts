// Presentation accents, not status colors. Provider artwork belongs to the host. Each is saturated enough (lightness about
// 0.64) to read as its own hue at 10-14px on a dark surface, not as white. Codex and OpenCode have monochrome logos, so they
// take the fallback: the theme's text colour.
// Providers whose logo is monochrome: drawn in the surface's text colour (white on the dark theme), never a tint.
export const MONOCHROME_PROVIDERS: ReadonlySet<string> = new Set(["codex", "opencode"]);
export function providerIconColor(provider: string, fallback: string): string {
  const colors: Readonly<Record<string, string>> = { claude: "#dca285", copilot: "#8f72e6", pi: "#e3b871", omp: "#6f86e6", antigravity: "#5290f5", kiro: "#a665e1", minimax: "#e56272" };
  return Object.prototype.hasOwnProperty.call(colors, provider) ? colors[provider]! : fallback;
}
