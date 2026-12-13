import { SettingsCard } from "@getpaseo/plugin/client/ui";
import { SettingsSection } from "../settings-section";
import { Text, View } from "react-native";
import type { SidebarIndicatorLayout, SidebarStatusSettings } from "../../shared/polish/sidebar-status";
import { STATUS_DOTS, STATUS_DOT_LABELS } from "../../shared/status-dot";
import { tokens } from "../ui/kit";
import { statusDotColor } from "../ui/hues";
import { STATUS_DOT_ATTRIBUTE, STATUS_PULSE_ATTRIBUTE } from "../polish/web/status-dots";
import { STATUS_DOT_SIZE } from "../sidebar-status-mark";
import type { Form } from "./fields";

const HINTS: Record<(typeof STATUS_DOTS)[number], string> = {
  waiting_on_you: "A permission or question waits for you.",
  running: "Working, or waiting on its own background work.",
  failed: "The agent stopped with an error.",
  done_pr_open: "Finished; its branch has an open or draft pull request.",
  done_pr_merged: "Finished; its pull request is merged.",
  done_unread: "Finished with no pull request, not yet opened.",
  done_nothing: "Finished with no pull request, or a closed one; already seen.",
};

// The status dots, shown as a legend: one pulsing dot per state, the same in the sidebar and on agent tabs. The earlier ring
// style, ring colours and rotation speeds no longer apply; their saved values are kept but unused.
export function SidebarStatusSettings({ form }: { form: Form; value?: SidebarStatusSettings; onChange(value?: SidebarStatusSettings): void; layoutValue?: SidebarIndicatorLayout; onLayoutChange(value?: SidebarIndicatorLayout): void }) {
  const t = tokens(form.theme, form.compact);
  return <SettingsSection title="Status dots" info="One dot per chat and workspace, in the sidebar and on agent tabs. Live, failed and unread states pulse; a finished chat you have opened holds still. Reduced motion stops the pulse.">
    <SettingsCard>
      {STATUS_DOTS.map((dot) => <View key={dot} testID={`morphise-status-legend-${dot}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
        <View style={{ width: 16, alignItems: "center" }}>
          <View {...({ dataSet: { [STATUS_DOT_ATTRIBUTE]: dot, [STATUS_PULSE_ATTRIBUTE]: dot === "done_pr_merged" || dot === "done_nothing" || dot === "done_pr_open" ? "off" : "on" } } as object)} style={{ width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: STATUS_DOT_SIZE / 2, backgroundColor: statusDotColor(t.c, dot) }} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={t.text.label}>{STATUS_DOT_LABELS[dot]}</Text>
          <Text style={t.text.meta}>{HINTS[dot]}</Text>
        </View>
      </View>)}
    </SettingsCard>
  </SettingsSection>;
}
