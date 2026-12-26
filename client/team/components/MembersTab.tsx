import { Icon } from "../../ui/kit";
import { useMemo, useState } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SwarmMember, SwarmSnapshot } from "../../../shared/team/contracts";
import { roleText, type Translate, useI18n } from "../i18n";
import { activityText } from "../server-text";
import {
  Badge,
  CompactSwitch,
  EmptyBox,
  StatusDot,
  useSwarmTheme,
  formatShortModel,
} from "../theme";

export interface MembersTabProps {
  snapshot: SwarmSnapshot;
  theme: PluginTheme;
  compact?: boolean;
  onSelectMember: (memberName: string) => void;
  onPrefillComposer: (text: string) => void;
}

const STATUS_ORDER: Record<string, number> = {
  working: 0,
  waiting: 1,
  killed: 2,
};

function compareMembers(a: SwarmMember, b: SwarmMember): number {
  const rankA = STATUS_ORDER[a.status] ?? 3;
  const rankB = STATUS_ORDER[b.status] ?? 3;
  if (rankA !== rankB) {
    return rankA - rankB;
  }
  const coordA = a.role === "coordinator" ? 0 : 1;
  const coordB = b.role === "coordinator" ? 0 : 1;
  if (coordA !== coordB) {
    return coordA - coordB;
  }
  return a.name.localeCompare(b.name);
}

function formatStatusWithWake(t: Translate, member: SwarmMember): string {
  if (member.status === "working") {
    return t("members.active");
  }
  if (member.status === "killed") {
    return t("members.killed");
  }
  const wake = member.wakeMode.trim().toLowerCase();
  if (wake === "mentions" || wake === "mentions_only") {
    return t("members.waitingMentions");
  }
  if (wake === "any" || wake === "all") {
    return t("members.waitingAny");
  }
  if (wake) {
    return t("members.waitingOther", { mode: member.wakeMode });
  }
  return t("members.waiting");
}

export function MembersTab({
  snapshot,
  theme,
  compact = false,
  onSelectMember,
  onPrefillComposer,
}: MembersTabProps) {
  const { t, relative } = useI18n();
  const st = useSwarmTheme(theme);
  const [showKilled, setShowKilled] = useState(false);

  const sortedMembers = useMemo(
    () => [...snapshot.members].sort(compareMembers),
    [snapshot.members],
  );

  const killedCount = useMemo(
    () => sortedMembers.filter((m) => m.status === "killed").length,
    [sortedMembers],
  );

  const visibleMembers = useMemo(
    () => (showKilled ? sortedMembers : sortedMembers.filter((m) => m.status !== "killed")),
    [sortedMembers, showKilled],
  );

  const activeTotal = useMemo(
    () => sortedMembers.filter((m) => m.status === "working").length,
    [sortedMembers],
  );
  const waitingTotal = useMemo(
    () => sortedMembers.filter((m) => m.status === "waiting").length,
    [sortedMembers],
  );

  const summaryParts = [
    t("countActive", { count: activeTotal }),
    t("countWaiting", { count: waitingTotal }),
    ...(killedCount > 0 ? [t("countKilled", { count: killedCount })] : []),
  ];

  return (
    <View style={[styles.container, { backgroundColor: st.colors.surface0 }]}>
      <View style={[styles.toolbar, { borderBottomColor: st.line }]}>
        <Text
          style={[styles.toolbarMeta, { color: st.colors.foregroundMuted }]}
          numberOfLines={1}
        >
          {summaryParts.join(" · ")}
        </Text>
        {killedCount > 0 ? (
          <CompactSwitch
            value={showKilled}
            onValueChange={setShowKilled}
            label={t("members.showKilled", { count: killedCount })}
            theme={theme}
          />
        ) : null}
      </View>

      {visibleMembers.length === 0 ? (
        <EmptyBox
          icon="Users"
          title={killedCount > 0 ? t("members.allKilled") : t("noMembersYet")}
          body={
            killedCount > 0
              ? t("members.allKilledBody")
              : t("members.emptyBody")
          }
          theme={theme}
          action={
            killedCount > 0
              ? { label: t("members.showKilled", { count: killedCount }), onPress: () => setShowKilled(true) }
              : undefined
          }
        />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.listContent, compact ? styles.listContentCompact : null]}
        >
          {visibleMembers.map((member) => {
            const isYou = snapshot.member !== null && snapshot.member === member.name;
            const isKilled = member.status === "killed";
            const shortModel = formatShortModel(member.model);
            const showRoleBadge =
              member.role === "coordinator" ||
              member.role === "monitor" ||
              member.role === "narrator" ||
              (member.role !== "" && member.role !== "worker");
            const showWorkspaceBadge =
              Boolean(member.workspaceMode) && member.workspaceMode !== "inherit";
            const lastPostRel = relative(member.lastPostTime);

            return (
              <View
                key={member.name}
                style={[
                  styles.card,
                  {
                    backgroundColor: st.colors.surface1,
                    borderColor: isYou ? st.accentBorder : st.colors.border,
                    opacity: isKilled ? 0.72 : 1,
                  },
                ]}
              >
                <View style={[styles.topRow, compact ? styles.topRowCompact : null]}>
                  <View style={styles.identityWrap}>
                    <StatusDot status={member.status} theme={theme} size={8} />
                    <Text
                      style={[
                        styles.memberName,
                        { color: isKilled ? st.colors.foregroundMuted : st.colors.foreground },
                        isKilled ? styles.strikethrough : null,
                      ]}
                      numberOfLines={1}
                    >
                      {member.name}
                    </Text>
                    {isYou ? <Badge label={t("members.you")} theme={theme} tone="accent" /> : null}
                    {showRoleBadge && roleText(t, member.role).toLowerCase() !== member.name.toLowerCase() ? (
                      <Badge
                        label={roleText(t, member.role)}
                        theme={theme}
                        tone={member.role === "coordinator" ? "accent" : "neutral"}
                      />
                    ) : null}
                    {shortModel ? (
                      <Badge label={shortModel} theme={theme} tone="neutral" mono />
                    ) : null}
                    {showWorkspaceBadge && member.workspaceMode ? (
                      <Badge
                        label={member.workspaceMode === "share" ? t("members.ownWorkspace") : member.workspaceMode}
                        theme={theme}
                        tone="neutral"
                        mono
                      />
                    ) : null}
                  </View>

                  <View style={styles.actionsRow}>
                    <Pressable
                      onPress={() => onSelectMember(member.name)}
                      accessibilityRole="button"
                      accessibilityLabel={t("members.openTranscript", { name: member.name })}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        {
                          backgroundColor: pressed ? st.fillStrong : st.fill,
                        },
                      ]}
                    >
                      <Icon name="FileText" size={12} color={st.colors.foreground} />
                      <Text style={[styles.actionBtnText, { color: st.colors.foreground }]}>
                        {t("members.transcript")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => onPrefillComposer(`@${member.name} `)}
                      accessibilityRole="button"
                      accessibilityLabel={t("members.mentionLabel", { name: member.name })}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        {
                          backgroundColor: pressed ? st.fillStrong : "transparent",
                          borderWidth: 1,
                          borderColor: st.line,
                        },
                      ]}
                    >
                      <Text style={[styles.actionBtnText, { color: st.colors.foregroundMuted }]}>
                        {t("members.mention")}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.statsRow}>
                  <Text style={[styles.statText, { color: st.colors.foregroundMuted }]}>
                    {formatStatusWithWake(t, member)}
                  </Text>
                  <Text style={[styles.statDot, { color: st.faint }]}>·</Text>
                  <Text style={[styles.statText, { color: st.colors.foregroundMuted }]}>
                    {t("steps", { count: member.steps })}
                  </Text>
                  <Text style={[styles.statDot, { color: st.faint }]}>·</Text>
                  <Text style={[styles.statText, { color: st.colors.foregroundMuted }]}>
                    {t("posts", { count: member.posts })}
                  </Text>
                  {lastPostRel ? (
                    <>
                      <Text style={[styles.statDot, { color: st.faint }]}>·</Text>
                      <Text style={[styles.statText, { color: st.colors.foregroundMuted }]}>
                        {t("members.last", { when: lastPostRel })}
                      </Text>
                    </>
                  ) : null}
                  {member.unread > 0 ? (
                    <Badge
                      label={t("unread", { count: member.unread })}
                      theme={theme}
                      tone="accent"
                    />
                  ) : null}
                </View>

                {member.status === "working" && member.activity ? (
                  <View style={[styles.activityStrip, { backgroundColor: st.fill }]}>
                    <Icon
                      name={
                        member.activityKind === "thinking"
                          ? "Brain"
                          : member.activityKind === "tool"
                            ? "Wrench"
                            : "Activity"
                      }
                      size={12}
                      color={st.colors.statusSuccess}
                    />
                    <Text
                      style={[styles.activityText, { color: st.colors.foreground }]}
                      numberOfLines={2}
                    >
                      {activityText(t, member)}
                    </Text>
                  </View>
                ) : null}

                {member.failure ? (
                  <View
                    style={[
                      styles.callout,
                      {
                        backgroundColor:
                          member.failure.kind === "quota" ? st.warningTint : st.dangerTint,
                        borderLeftColor:
                          member.failure.kind === "quota"
                            ? st.colors.statusWarning
                            : st.colors.statusDanger,
                      },
                    ]}
                  >
                    <Icon
                      name={member.failure.kind === "quota" ? "AlertTriangle" : "AlertCircle"}
                      size={13}
                      color={
                        member.failure.kind === "quota"
                          ? st.colors.statusWarning
                          : st.colors.statusDanger
                      }
                    />
                    <View style={styles.calloutBody}>
                      <Text
                        style={[
                          styles.calloutTitle,
                          {
                            color:
                              member.failure.kind === "quota"
                                ? st.colors.statusWarning
                                : st.colors.statusDanger,
                          },
                        ]}
                      >
                        {member.failure.kind === "quota" ? t("members.quota") : t("members.error")}
                      </Text>
                      <Text
                        style={[styles.calloutText, { color: st.colors.foreground }]}
                        numberOfLines={3}
                      >
                        {member.failure.text}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {member.replyAsk ? (
                  <View
                    style={[
                      styles.callout,
                      {
                        backgroundColor: st.accentTint,
                        borderLeftColor: st.colors.accent,
                      },
                    ]}
                  >
                    <Icon name="MessageSquare" size={13} color={st.colors.accent} />
                    <View style={styles.calloutBody}>
                      <Text style={[styles.calloutTitle, { color: st.colors.accent }]}>
                        {t("members.needsInput")}
                      </Text>
                      <Text
                        style={[styles.calloutText, { color: st.colors.foreground }]}
                        numberOfLines={3}
                      >
                        {member.replyAsk}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
  },
  toolbar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  toolbarMeta: {
    fontSize: 12,
    fontWeight: "500",
    flexShrink: 1,
  },
  scroll: {
    flex: 1,
    width: "100%",
  },
  listContent: {
    width: "100%",
    padding: 14,
    gap: 10,
    paddingBottom: 28,
  },
  listContentCompact: {
    padding: 10,
    gap: 8,
  },
  card: {
    width: "100%",
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  topRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  topRowCompact: {
    gap: 8,
  },
  identityWrap: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
    minWidth: 160,
  },
  memberName: {
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  strikethrough: {
    textDecorationLine: "line-through",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  actionBtn: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: "500",
  },
  statsRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  statText: {
    fontSize: 12,
  },
  statDot: {
    fontSize: 12,
  },
  activityStrip: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  activityText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  callout: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    borderLeftWidth: 2.5,
  },
  calloutBody: {
    flex: 1,
    gap: 2,
  },
  calloutTitle: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  calloutText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
