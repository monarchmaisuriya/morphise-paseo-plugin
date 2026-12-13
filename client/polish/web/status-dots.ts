import { Platform } from "react-native";
import { STATUS_SPIN_MS } from "../../../shared/status-dot";
import { applyStyleSheet } from "../../web";

// The turning every status spinner shares (sidebar rows, agent tabs): fast while working, slow otherwise. react-native-web
// writes a `dataSet` key as a kebab-case data attribute (statusSpin -> data-status-spin).
export const STATUS_DOT_ATTRIBUTE = "statusDot";
export const STATUS_SPIN_ATTRIBUTE = "statusSpin";
const SPIN = "data-status-spin";

export const STATUS_DOTS_CSS = `@keyframes morphise-status-spin { to { transform: rotate(360deg); } }
${(["fast", "slow"] as const).map((spin) => `[${SPIN}="${spin}"] { animation: morphise-status-spin ${STATUS_SPIN_MS[spin]}ms linear infinite; }`).join("\n")}
@media (prefers-reduced-motion: reduce) { [${SPIN}] { animation: none !important; } }`;

export function installStatusDots(): () => void {
  if (Platform.OS !== "web") return () => {};
  return applyStyleSheet(STATUS_DOTS_CSS);
}
