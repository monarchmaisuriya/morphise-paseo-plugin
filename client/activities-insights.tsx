// Activities cards worked out from the brief: where the chat's time went, and the files it changed.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { timeline, timelineWindowMs, TIMELINE_HOURS, type TimelineHours, type SpanKind } from "../shared/activity-insights";
import type { Brief } from "../shared/chat-brief";
import { formatElapsed } from "../shared/time-text";
import { useCardHue } from "./activities-look";
import { Group, ICON, Row, Section, surface, TextButton } from "./activities-parts";
import { Icon, IconButton, type Tokens } from "./ui/kit";

const SPAN_LABEL: Record<SpanKind, string> = { working: "Working", waiting: "Waiting on you", idle: "Idle", failed: "Failed", unrecorded: "Unrecorded" };
const SPAN_ORDER: readonly SpanKind[] = ["working", "waiting", "idle", "failed", "unrecorded"];
const DETAILS_SHOWN = 6;
const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const dateAndTime = (at: number) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
// Whole minutes, as "42m" or "1h 05m": a timeline is read at a glance, not to the second.
function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  return total < 1 ? "<1m" : total < 60 ? `${total}m` : `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

/** Chronological activity, oldest on the left, followed by each state's recorded duration. */
export function TimelineCard({ t, brief, now }: { t: Tokens; brief: Brief; now: Date }) {
  const [details, setDetails] = useState(false);
  const [more, setMore] = useState(false);
  const [hours, setHours] = useState<TimelineHours>(24);
  const working = useCardHue(t, "work");
  const found = timeline(brief, now.getTime(), hours);
  if (!brief.activity.some((turn) => turn.at && (turn.endedAt || brief.state === "working"))) return null;
  const from = +now - timelineWindowMs(hours);
  const range = `Last ${hours} ${hours === 1 ? "hour" : "hours"}`;
  const color: Record<SpanKind, string> = { working, waiting: t.c.statusWarning, idle: surface.mark(t), failed: t.c.statusDanger, unrecorded: t.c.border };
  const shown = SPAN_ORDER.filter((kind) => found.totals[kind] > 0);
  const recent = found.spans.slice().reverse();
  return (
    <Section t={t} icon="ChartNoAxesGantt" title="Timeline" gap={t.space.sm} action={<View style={{ flexDirection: "row", alignItems: "center" }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Timeline range" style={{ flexDirection: "row", alignItems: "center" }}>
        {TIMELINE_HOURS.map((value) => <Pressable key={value} testID="activities-timeline-range" accessibilityRole="radio" accessibilityLabel={`${value}h`} accessibilityState={{ checked: value === hours }} aria-checked={value === hours} onPress={() => { setHours(value); setMore(false); }} style={{ minWidth: 24, minHeight: t.compact ? 44 : 24, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" }}>
          <Text style={[t.text.small, value === hours ? { color: t.c.foreground, textDecorationLine: "underline" } : null]}>{value}h</Text>
        </Pressable>)}
      </View>
      <IconButton t={t} size="sm" icon={details ? "ChevronUp" : "ChevronDown"} label={details ? "Hide timeline details" : "Show timeline details"} onPress={() => { setDetails(!details); setMore(false); }} />
    </View>}>
      <View accessible accessibilityRole="image" accessibilityLabel={`${range}: ${shown.map((kind) => `${SPAN_LABEL[kind]} ${minutes(found.totals[kind])}`).join(", ")}`} style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden" }}>
        {found.spans.map((span) => <View key={span.start} style={{ flexGrow: span.ms, flexBasis: 0, minWidth: 0, backgroundColor: color[span.kind] }} />)}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={t.text.meta}>{new Date(from).toDateString() === now.toDateString() ? clock(from) : dateAndTime(from)}</Text><Text style={t.text.meta}>Up to now</Text></View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.md }}>
        {shown.map((kind) => (
          <View key={kind} accessible accessibilityLabel={`${SPAN_LABEL[kind]} ${minutes(found.totals[kind])}`} style={{ flexGrow: 1, flexBasis: 80, minWidth: 0, gap: t.space.xs }}>
            <Text style={[t.text.body, { fontWeight: "600", fontVariant: ["tabular-nums"] }]}>{minutes(found.totals[kind])}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color[kind] }} />
              <Text style={[t.text.meta, { flexShrink: 1 }]}>{SPAN_LABEL[kind]}</Text>
            </View>
          </View>
        ))}
      </View>
      {details ? <View testID="activities-timeline-details" style={{ gap: t.space.xs }}>
        <Text style={t.text.meta}>{dateAndTime(from)} to {dateAndTime(+now)} · local time</Text>
        {found.totals.unrecorded > 0 ? <Text style={t.text.meta}>Unrecorded time is outside known activity, including gaps in the available history.</Text> : null}
        {(more ? recent : recent.slice(0, DETAILS_SHOWN)).map((span) => <Row key={span.start} t={t}>
          <View style={{ flex: 1, minWidth: 0 }}><Text style={t.text.body}>{SPAN_LABEL[span.kind]}</Text><Text style={t.text.meta}>{dateAndTime(span.start)} to {dateAndTime(span.end)}</Text></View>
          <Text style={t.text.meta}>{minutes(span.ms)}</Text>
        </Row>)}
        {recent.length > DETAILS_SHOWN ? <TextButton t={t} icon={more ? "ChevronUp" : "ChevronDown"} label={more ? "Show fewer periods" : `Show all ${recent.length} periods`} onPress={() => setMore(!more)} /> : null}
      </View> : null}
    </Section>
  );
}

const FILES_SHOWN = 6;
/** The files the chat edited or wrote, the latest change first: the name, its folder, and whether the chat made it. */
export function ChangedFiles({ t, brief, now }: { t: Tokens; brief: Brief; now: Date }) {
  const [all, setAll] = useState(false);
  if (!brief.changed.length) return null;
  const files = brief.changed.toReversed();
  const made = files.filter((file) => file.created).length;
  return (
    <Group t={t} icon="FileDiff" title="Files changed" summary={made ? `${files.length} · ${made} new` : files.length} defaultOpen={files.length <= FILES_SHOWN}>
      {(all ? files : files.slice(0, FILES_SHOWN)).map((file) => {
        const folder = file.path.slice(0, -file.name.length).replace(/[\\/]$/, "");
        return (
          <Row key={file.path} t={t}>
            <Icon name={file.created ? "FilePlus" : "FilePen"} size={ICON} color={t.c.foregroundMuted} />
            <Text numberOfLines={1} style={[t.text.body, { flexShrink: 0, maxWidth: "60%" }]}>{file.name}</Text>
            <Text numberOfLines={1} ellipsizeMode="head" style={[t.text.meta, { flex: 1, minWidth: 0 }]}>{folder}</Text>
            <Text style={t.text.meta}>{[file.created ? "New" : "Edited", file.at && formatElapsed(file.at, now)].filter(Boolean).join(" · ")}</Text>
          </Row>
        );
      })}
      {files.length > FILES_SHOWN ? <TextButton t={t} icon={all ? "ChevronUp" : "ChevronDown"} label={all ? "Show fewer files" : `Show all ${files.length} files`} onPress={() => setAll(!all)} /> : null}
    </Group>
  );
}
