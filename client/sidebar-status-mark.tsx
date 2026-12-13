import { View } from "react-native";
import type { Indicator } from "../shared/profile";
import { SIDEBAR_INDICATOR_GEOMETRY } from "../shared/polish/sidebar-status";
import { STATUS_DOT_LABELS, statusDot, type PullRequestState } from "../shared/status-dot";
import { statusDotColor } from "./ui/hues";
import type { Tokens } from "./ui/kit";
import { statusTooltip } from "../shared/status-tooltip";
import { useTooltip } from "./web";
import { STATUS_DOT_ATTRIBUTE, STATUS_PULSE_ATTRIBUTE } from "./polish/web/status-dots";

// A chat's or workspace's status: one dot in its state's colour, pulsing while it is live or not yet looked at (the pulse
// itself is the shared status-dot stylesheet, so sidebar rows and agent tabs pulse alike and reduced motion stills both).
export function SidebarStatusMark({ indicator, pullRequest = null, colors, reason, enteredAt, now = Date.now() }: { indicator: Indicator; pullRequest?: PullRequestState | null; nested?: boolean; colors: Tokens["c"]; reason?: string | null; enteredAt?: string | null; now?: number }) {
  const mark = statusDot(indicator, pullRequest);
  const explanation = `${mark ? `${STATUS_DOT_LABELS[mark.dot]}. ` : ""}${statusTooltip(indicator, reason, enteredAt, now)}`;
  const tooltip = useTooltip(explanation, colors);
  const size = SIDEBAR_INDICATOR_GEOMETRY.ring;
  return <View ref={tooltip} style={{ width: Math.max(16, size), height: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <View testID={`morphise-sidebar-status-${indicator}`} accessibilityLabel={explanation} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {mark ? <View {...({ dataSet: { [STATUS_DOT_ATTRIBUTE]: mark.dot, [STATUS_PULSE_ATTRIBUTE]: mark.pulse ? "on" : "off" } } as object)} testID={`morphise-status-dot-${mark.dot}`} style={{ width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: STATUS_DOT_SIZE / 2, backgroundColor: statusDotColor(colors, mark.dot) }} /> : null}
    </View>
  </View>;
}

export const STATUS_DOT_SIZE = 6;
