import { Icon } from "../../ui/kit";
import { useCallback, useEffect, useState } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Loading, ScrollView, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  swarmRawRpc,
  type SwarmRawOutput,
  type SwarmSnapshot,
} from "../../../shared/team/contracts";
import { type Translate, useI18n } from "../i18n";
import { EmptyBox, useSwarmTheme } from "../theme";

export interface RawTabProps {
  agentId: string;
  snapshot: SwarmSnapshot;
  theme: PluginTheme;
  compact?: boolean;
}

type RawFileKey = keyof SwarmRawOutput;

const RAW_FILES: ReadonlyArray<{ key: RawFileKey; label: string }> = [
  { key: "members", label: "members.json" },
  { key: "board", label: "board.jsonl" },
  { key: "plan", label: "plan.json" },
  { key: "view", label: "view.json" },
];

function formatBytes(t: Translate, content: string): string {
  const len = content.length;
  if (len === 0) return "0 B";
  if (len < 1024) return t("raw.chars", { count: len });
  return `${(len / 1024).toFixed(1)} KB`;
}

function countLines(content: string): number {
  if (!content) return 0;
  let lines = 1;
  for (let i = 0; i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10) lines += 1;
  }
  return lines;
}

export function RawTab({ agentId, snapshot, theme, compact = false }: RawTabProps) {
  const { t } = useI18n();
  const st = useSwarmTheme(theme);
  const fetchRaw = useRpc(swarmRawRpc);
  const toast = useToast();

  const [activeKey, setActiveKey] = useState<RawFileKey>("members");
  const [data, setData] = useState<SwarmRawOutput | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadRaw = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRaw({ agentId });
      setData(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [agentId, fetchRaw]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchRaw({ agentId })
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agentId, snapshot.swarmId, fetchRaw]);

  const activeFileMeta = RAW_FILES.find((item) => item.key === activeKey) ?? RAW_FILES[0];
  const content = data ? data[activeKey] : "";
  const lines = countLines(content);

  const handleCopy = () => {
    if (!content) {
      toast.show(t("raw.empty", { file: activeFileMeta.label }), { variant: "info" });
      return;
    }
    void copyText(content)
      .then(() => {
        toast.show(t("raw.copied", { file: activeFileMeta.label }), { variant: "success" });
      })
      .catch(() => {
        toast.error(t("raw.copyFailed", { file: activeFileMeta.label }));
      });
  };

  return (
    <View style={styles.root}>
      {/* Sub-tab bar + actions */}
      <View
        style={[
          styles.toolbar,
          {
            borderBottomColor: st.line,
            backgroundColor: st.colors.surface0,
            paddingHorizontal: compact ? 10 : 14,
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.subTabList}
        >
          {RAW_FILES.map((file) => {
            const isSelected = file.key === activeKey;
            const hasContent = Boolean(data?.[file.key]);
            return (
              <Pressable
                key={file.key}
                onPress={() => setActiveKey(file.key)}
                style={({ pressed }) => [
                  styles.subTabButton,
                  {
                    backgroundColor: isSelected
                      ? st.accentTint
                      : pressed
                        ? st.fillHover
                        : st.fill,
                    borderColor: isSelected ? st.accentBorder : st.line,
                    opacity: !hasContent && data && !isSelected ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.subTabLabel,
                    {
                      color: isSelected ? st.colors.accent : st.colors.foreground,
                      fontFamily: st.monoFont,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {file.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            onPress={handleCopy}
            disabled={!content}
            accessibilityLabel={t("raw.copyLabel", { file: activeFileMeta.label })}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: pressed ? st.fillHover : st.fill,
                borderColor: st.line,
                opacity: content ? 1 : 0.45,
              },
            ]}
          >
            <Icon name="Copy" size={13} color={st.colors.foreground} />
            {!compact ? (
              <Text style={[styles.actionText, { color: st.colors.foreground }]}>{t("copy")}</Text>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => {
              void loadRaw();
            }}
            disabled={loading}
            accessibilityLabel={t("raw.refreshLabel")}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: pressed ? st.fillHover : st.fill,
                borderColor: st.line,
                opacity: loading ? 0.6 : 1,
              },
            ]}
          >
            <Icon name="RefreshCw" size={13} color={st.colors.foreground} />
            {!compact ? (
              <Text style={[styles.actionText, { color: st.colors.foreground }]}>
                {loading ? t("raw.loading") : t("raw.refresh")}
              </Text>
            ) : null}
          </Pressable>
        </View>
      </View>

      {/* File meta strip */}
      {data && !error ? (
        <View
          style={[
            styles.metaBar,
            {
              borderBottomColor: st.line,
              backgroundColor: st.colors.surface1,
              paddingHorizontal: compact ? 10 : 14,
            },
          ]}
        >
          <Text
            style={[
              styles.metaText,
              { color: st.colors.foregroundMuted, fontFamily: st.monoFont },
            ]}
            numberOfLines={1}
          >
            {[activeFileMeta.label, t("raw.lines", { count: lines }), formatBytes(t, content)].join(" · ")}
          </Text>
          {snapshot.swarmId ? (
            <Text
              style={[
                styles.metaText,
                { color: st.colors.foregroundMuted, fontFamily: st.monoFont },
              ]}
              numberOfLines={1}
            >
              {t("raw.head", { seq: snapshot.head })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Content body */}
      {loading && !data ? (
        <View style={styles.center}>
          <Loading />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <EmptyBox
            icon="AlertTriangle"
            title={t("raw.readFailed", { file: activeFileMeta.label })}
            body={error}
            theme={theme}
            action={{
              label: t("retry"),
              onPress: () => {
                void loadRaw();
              },
            }}
          />
        </View>
      ) : !content ? (
        <View style={styles.center}>
          <EmptyBox
            icon="FileText"
            title={t("raw.empty", { file: activeFileMeta.label })}
            body={t("raw.emptyBody")}
            theme={theme}
          />
        </View>
      ) : (
        <ScrollView
          style={[styles.codeScroll, { backgroundColor: st.colors.surface0 }]}
          contentContainerStyle={[
            styles.codeContainer,
            { padding: compact ? 10 : 14 },
          ]}
        >
          <View
            style={[
              styles.codeBox,
              {
                backgroundColor: st.colors.surface1,
                borderColor: st.line,
              },
            ]}
          >
            <Text
              selectable
              style={[
                styles.codeText,
                {
                  color: st.colors.foreground,
                  fontFamily: st.monoFont,
                },
              ]}
            >
              {content}
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
  },
  toolbar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  subTabList: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingRight: 6,
  },
  subTabButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  subTabLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "500",
  },
  metaBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    gap: 8,
  },
  metaText: {
    fontSize: 11,
  },
  center: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  codeScroll: {
    flex: 1,
    width: "100%",
  },
  codeContainer: {
    width: "100%",
  },
  codeBox: {
    width: "100%",
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
  },
  codeText: {
    fontSize: 12,
    lineHeight: 18,
  },
});
