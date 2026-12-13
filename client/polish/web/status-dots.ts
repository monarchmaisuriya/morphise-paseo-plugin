import { Platform } from "react-native";
import { STATUS_DOTS, STATUS_DOT_PULSE_MS } from "../../../shared/status-dot";
import { applyStyleSheet } from "../../web";

// The pulse every status dot shares (sidebar rows, agent tabs): the dot fades to 35% and back, quicker for live and urgent
// states. react-native-web writes a `dataSet` key as a kebab-case data attribute (statusDot -> data-status-dot).
export const STATUS_DOT_ATTRIBUTE = "statusDot";
export const STATUS_PULSE_ATTRIBUTE = "statusPulse";
const DOT = "data-status-dot", PULSE = "data-status-pulse";

export const STATUS_DOTS_CSS = `@keyframes morphise-status-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
${STATUS_DOTS.map((dot) => `[${DOT}="${dot}"][${PULSE}="on"] { animation: morphise-status-pulse ${STATUS_DOT_PULSE_MS[dot]}ms ease-in-out infinite; }`).join("\n")}
@media (prefers-reduced-motion: reduce) { [${DOT}][${PULSE}="on"] { animation: none !important; } }`;

export function installStatusDots(): () => void {
  if (Platform.OS !== "web") return () => {};
  return applyStyleSheet(STATUS_DOTS_CSS);
}
