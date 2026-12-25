// Three cards of Activities worked out from the brief: the one thing to do next, where the chat's time went, and the files it changed.
import { useState } from "react";
import { Text, View } from "react-native";
import { nextAction, timeline, type SpanKind } from "../shared/activity-insights";
import type { Brief } from "../shared/chat-brief";
import { formatElapsed } from "../shared/time-text";
import { useCardHue } from "./activities-look";
import { Group, ICON, RichText, Row, Section, surface, TextButton } from "./activities-parts";
import { Icon, type Tokens } from "./ui/kit";

/** The one thing to do next. Its header takes the state's colour only when the chat waits on the person or something failed. */
export function NextCard({ t, brief }: { t: Tokens; brief: Brief }) {
  const next = nextAction(brief);
  if (!next) return null;
  const tone = next.tone === "you" ? t.c.statusWarning : next.tone === "failed" ? t.c.statusDanger : undefined;
  return <Section t={t} icon={next.tone === "failed" ? "CircleAlert" : "ArrowRight"} title="Next" tone={tone}><RichText t={t} selectable numberOfLines={3} text={next.text} /></Section>;
}

const SPAN_LABEL: Record<SpanKind, string> = { working: "Working", waiting: "Waiting on you", idle: "Idle", failed: "Failed" };
const SPAN_ORDER: readonly SpanKind[] = ["working", "waiting", "idle", "failed"];
// Whole minutes, as "42m" or "1h 05m": a timeline is read at a glance, not to the second.
function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  return total < 1 ? "<1m" : total < 60 ? `${total}m` : `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

/** One thin bar across the chat, oldest time on the left, with what each colour is and how long it lasted under it. */
export function TimelineCard({ t, brief, now }: { t: Tokens; brief: Brief; now: Date }) {
  const working = useCardHue(t, "work");
  const found = timeline(brief, now.getTime());
  if (!found) return null;
  const color: Record<SpanKind, string> = { working, waiting: t.c.statusWarning, idle: surface.mark(t), failed: t.c.statusDanger };
  const shown = SPAN_ORDER.filter((kind) => found.totals[kind] > 0);
  // Every span stays visible while there are few; a long chat has too many for that.
  const least = found.spans.length <= 40 ? 2 : 0;
  return (
    <Section t={t} icon="ChartNoAxesGantt" title="Timeline" gap={t.space.sm}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Timeline: ${shown.map((kind) => `${SPAN_LABEL[kind]} ${minutes(found.totals[kind])}`).join(", ")}`} style={{ flexDirection: "row", height: 6, borderRadius: 3, overflow: "hidden", gap: least ? 1 : 0 }}>
        {found.spans.map((span, index) => <View key={index} style={{ flexGrow: span.ms, flexBasis: 0, minWidth: least, backgroundColor: color[span.kind] }} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: t.space.md, rowGap: 2 }}>
        {shown.map((kind) => (
          <View key={kind} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color[kind] }} />
            <Text style={[t.text.meta, { fontVariant: ["tabular-nums"] }]}>{`${SPAN_LABEL[kind]} ${minutes(found.totals[kind])}`}</Text>
          </View>
        ))}
      </View>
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
