// Presentation accents, not status colors. Provider artwork belongs to the host.
export function providerIconColor(provider: string, fallback: string): string {
  const colors: Readonly<Record<string, string>> = { claude: "#dca285", codex: "#79c9b5", copilot: "#b6a3ed", opencode: "#8fbaf0", pi: "#e3b871", omp: "#a5b4ef", antigravity: "#8ab4f8", kiro: "#c9a2ed", minimax: "#ef9fa9" };
  return Object.prototype.hasOwnProperty.call(colors, provider) ? colors[provider]! : fallback;
}
