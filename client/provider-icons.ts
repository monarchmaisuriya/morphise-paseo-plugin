// Presentation accents, not status colors. Provider artwork belongs to the host. Each is saturated enough (lightness about
// 0.64) to read as its own hue at 10-14px on a dark surface, not as white.
export function providerIconColor(provider: string, fallback: string): string {
  const colors: Readonly<Record<string, string>> = { claude: "#dca285", codex: "#4fc9a8", copilot: "#8f72e6", opencode: "#5d9be9", pi: "#e3b871", omp: "#6f86e6", antigravity: "#5290f5", kiro: "#a665e1", minimax: "#e56272" };
  return Object.prototype.hasOwnProperty.call(colors, provider) ? colors[provider]! : fallback;
}
