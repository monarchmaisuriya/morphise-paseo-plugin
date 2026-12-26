import { Platform } from "react-native";
import { STATUS_SPIN_MS } from "../../../shared/status-dot";
import { applyStyleSheet } from "../../web";

// The turning every status spinner shares (sidebar rows, agent tabs): fast while working, slow otherwise. react-native-web
// writes a `dataSet` key as a kebab-case data attribute (statusSpin -> data-status-spin).
export const STATUS_DOT_ATTRIBUTE = "statusDot";
export const STATUS_SPIN_ATTRIBUTE = "statusSpin";
export const RUNNING_COLOR = "var(--colors-status-dot-running, var(--morphise-running-color, #5caaf6))";
const PARENT_RING = '[data-testid="composer-parent-agent-pill"] :is([data-testid="status-ring"], [data-testid="status-waiting-ring"])';
const SPIN = "data-status-spin";

export const STATUS_DOTS_CSS = `@keyframes morphise-status-spin { to { transform: rotate(360deg); } }
${(["fast", "slow"] as const).map((spin) => `[${SPIN}="${spin}"] { animation: morphise-status-spin ${STATUS_SPIN_MS[spin]}ms linear infinite; }`).join("\n")}
${PARENT_RING} > * { display: none !important; }
${PARENT_RING} {
  box-sizing: border-box;
  background: transparent !important;
  border: 1.5px solid color-mix(in srgb, ${RUNNING_COLOR} 30%, transparent) !important;
  border-top-color: ${RUNNING_COLOR} !important;
  border-radius: 50% !important;
  animation: morphise-status-spin ${STATUS_SPIN_MS.fast}ms linear infinite;
}
@media (prefers-reduced-motion: reduce) { ${PARENT_RING}, [${SPIN}] { animation: none !important; } }`;

export function installStatusDots(): () => void {
  if (Platform.OS !== "web") return () => {};
  return applyStyleSheet(STATUS_DOTS_CSS);
}
