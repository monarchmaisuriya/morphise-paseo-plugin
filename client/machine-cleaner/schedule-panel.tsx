import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatBytes, formatWhen } from "../../shared/machine-cleaner/format";
import {
  SCHEDULE_KIND_LABEL,
  SCHEDULE_KINDS,
  scheduleRunNowRpc,
  scheduleStatusRpc,
  type ScheduleCadence,
  type ScheduleKind,
  type ScheduleRun,
} from "../../shared/machine-cleaner/schedule";
import { cleanerSettings } from "../../shared/machine-cleaner/settings";
import { Icon } from "../ui/kit";

type Colors = PluginScreenProps["theme"]["colors"];

const CADENCES: readonly { id: ScheduleCadence; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
];

function summary(run: ScheduleRun): string {
  if (run.error) return `failed: ${run.error}`;
  if (run.finishedAt === null) return "did not finish";
  const freed = run.freedBytes > 0 ? `, freed ${formatBytes(run.freedBytes)}` : "";
  return `removed ${run.removed}${freed}${run.skipped ? `, ${run.skipped} skipped` : ""}`;
}

// Scheduled cleanup, one line until opened: how often, and which kinds of item it may remove on its own. Only kinds that
// cannot hold work are offered; everything else stays a choice the person makes on the list above.
export function SchedulePanel({ colors }: { colors: Colors }) {
  const settings = useSettings(cleanerSettings);
  const readStatus = useRpc(scheduleStatusRpc);
  const runNow = useRpc(scheduleRunNowRpc);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<{ last: ScheduleRun | null; nextAt: number | null; running: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void readStatus({}).then(setStatus, () => setStatus(null));
  }, [readStatus]);
  const revision = settings.status === "ready" ? settings.revision : "";
  useEffect(refresh, [refresh, revision]);

  if (settings.status !== "ready") return null;
  const { values, saving } = settings;
  const cadence = values.scheduleCadence;
  const kinds = values.scheduleKinds;
  const save = (patch: { scheduleCadence?: ScheduleCadence; scheduleKinds?: ScheduleKind[] }) => {
    void settings.save({ ...values, ...patch }, settings.revision);
  };
  const toggleKind = (kind: ScheduleKind) =>
    save({ scheduleKinds: kinds.includes(kind) ? kinds.filter((value) => value !== kind) : SCHEDULE_KINDS.filter((value) => value === kind || kinds.includes(value)) });
  const allKinds = kinds.length === SCHEDULE_KINDS.length;
  const on = cadence !== "off" && kinds.length > 0;
  const headline = on
    ? `${cadence === "daily" ? "Daily" : "Weekly"} · ${kinds.length} kind${kinds.length === 1 ? "" : "s"}${status?.nextAt ? ` · next ${formatWhen(status.nextAt)}` : ""}`
    : cadence !== "off" ? "Choose what it may remove" : "Off";

  const run = async () => {
    setRunning(true);
    setMessage(null);
    try {
      const result = await runNow({});
      setMessage(`Ran now: ${summary(result)}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setRunning(false);
      refresh();
    }
  };

  return (
    <View style={{ gap: 12, paddingTop: 16, borderTopWidth: 1, borderColor: colors.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Scheduled cleanup: ${headline}`}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }}
      >
        <Icon name="CalendarClock" size={16} color={colors.foregroundMuted} />
        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: "600" }}>Scheduled cleanup</Text>
        <Text numberOfLines={1} style={{ color: on ? colors.foreground : colors.foregroundMuted, fontSize: 12, flexShrink: 1 }}>{headline}</Text>
        <View style={{ marginLeft: "auto" }}>
          <Icon name={open ? "ChevronUp" : "ChevronDown"} size={15} color={colors.foregroundMuted} />
        </View>
      </Pressable>

      {open ? (
        <View style={{ gap: 16 }}>
          <View accessibilityRole="radiogroup" accessibilityLabel="How often" style={{ flexDirection: "row", gap: 2, padding: 2, alignSelf: "flex-start", borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
            {CADENCES.map((option) => {
              const active = option.id === cadence;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active, disabled: saving }}
                  aria-checked={active}
                  accessibilityLabel={option.label}
                  disabled={saving}
                  onPress={() => save({ scheduleCadence: option.id })}
                  style={{ minHeight: 28, paddingHorizontal: 12, justifyContent: "center", borderRadius: 6, backgroundColor: active ? colors.surface2 : "transparent" }}
                >
                  <Text style={{ color: active ? colors.foreground : colors.foregroundMuted, fontSize: 12, fontWeight: active ? "600" : "400" }}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 28 }}>
              <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>It may remove</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={allKinds ? "Clear all kinds" : "Allow all kinds"}
                disabled={saving}
                onPress={() => save({ scheduleKinds: allKinds ? [] : [...SCHEDULE_KINDS] })}
                hitSlop={6}
              >
                <Text style={{ color: colors.accent, fontSize: 12 }}>{allKinds ? "Clear all" : "Select all"}</Text>
              </Pressable>
            </View>
            {SCHEDULE_KINDS.map((kind) => {
              const checked = kinds.includes(kind);
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: saving }}
                  aria-checked={checked}
                  accessibilityLabel={SCHEDULE_KIND_LABEL[kind].title}
                  disabled={saving}
                  onPress={() => toggleKind(kind)}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingHorizontal: 8, borderRadius: 8, backgroundColor: pressed ? colors.surface2 : "transparent" })}
                >
                  <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: checked ? colors.accent : colors.foregroundMuted, backgroundColor: checked ? colors.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {checked ? <Icon name="Check" size={13} color={colors.accentForeground} /> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.foreground, fontSize: 13 }}>{SCHEDULE_KIND_LABEL[kind].title}</Text>
                    <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{SCHEDULE_KIND_LABEL[kind].detail}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
            Only items the scan rates safe are removed, and each is checked again first. Worktrees with files, branches,
            plugin copies and large files always wait for you.
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: kinds.length === 0 || running }}
              disabled={kinds.length === 0 || running}
              onPress={() => void run()}
              style={({ pressed }) => ({ minHeight: 32, paddingHorizontal: 12, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: colors.border, opacity: kinds.length === 0 ? 0.45 : pressed ? 0.7 : 1 })}
            >
              <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: "600" }}>{running ? "Running…" : "Run now"}</Text>
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={{ color: colors.foregroundMuted, fontSize: 12, flexShrink: 1 }}>
              {message ?? (status?.last ? `Last run ${formatWhen(status.last.attemptedAt)}: ${summary(status.last)}` : kinds.length === 0 ? "Choose at least one kind to run it." : "Not run yet")}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
