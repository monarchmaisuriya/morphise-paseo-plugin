import { View } from "react-native";
import type { Indicator } from "../shared/profile";
import { SIDEBAR_INDICATOR_GEOMETRY } from "../shared/polish/sidebar-status";
import { STATUS_DOT_LABELS, statusDot } from "../shared/status-dot";
import type { Tokens } from "./ui/kit";
import { statusTooltip } from "../shared/status-tooltip";
import { useTooltip } from "./web";
import { StatusSpinner } from "./status-spinner";

// A chat's or workspace's status: one mini spinner in its state's colour, fast while working and slow otherwise.
export function SidebarStatusMark({ indicator, colors, reason, enteredAt, now = Date.now() }: { indicator: Indicator; nested?: boolean; colors: Tokens["c"]; reason?: string | null; enteredAt?: string | null; now?: number }) {
  const mark = statusDot(indicator);
  const explanation = `${mark ? `${STATUS_DOT_LABELS[mark.dot]}. ` : ""}${statusTooltip(indicator, reason, enteredAt, now)}`;
  const tooltip = useTooltip(explanation, colors);
  const size = SIDEBAR_INDICATOR_GEOMETRY.ring;
  return <View ref={tooltip} style={{ width: Math.max(16, size), height: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <View testID={`morphise-sidebar-status-${indicator}`} accessibilityLabel={explanation} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {mark ? <StatusSpinner dot={mark.dot} spin={mark.spin} colors={colors} size={STATUS_DOT_SIZE} stroke={1.5} testID={`morphise-status-dot-${mark.dot}`} /> : null}
    </View>
  </View>;
}

export const STATUS_DOT_SIZE = 8;
