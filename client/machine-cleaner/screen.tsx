// Adapted from Machine Cleaner by dutchakdev (MIT, https://github.com/dutchakdev/paseo-plugin-machine-cleaner, v1.2.0
// commit 62f34eded9088a0869cd40b2e1889606605e3329); see NOTICE.md. Nothing is ticked for removal until you tick it.
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { Modal, useToast } from "@getpaseo/plugin/client/ui";
import { Icon } from "../ui/kit";
import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text as NativeText, type TextProps, StyleSheet, TextInput, View } from "react-native";
import type { Artifact, ArtifactFact, CleanupGroup, DiskUsage } from "../../shared/machine-cleaner/cleanup";
import {
  cachesRpc,
  cleanItemRpc,
  diskUsageRpc,
  largeFilesRpc,
  measureRpc,
  scanRpc,
} from "../../shared/machine-cleaner/cleanup";
import { formatBytes, formatWhen, isoToMs } from "../../shared/machine-cleaner/format";
import { estimateSelection, isLowSpace } from "./space";
import {
  cleanSelected,
  configure,
  dismissError,
  ensureHost,
  getSnapshot,
  startScan,
  subscribe,
  selectCategory,
  toggleGroup,
  toggleItem,
} from "./scan-store";
import { Advanced } from "./advanced";
import { SchedulePanel } from "./schedule-panel";

type Colors = PluginScreenProps["theme"]["colors"];
type CategoryId = "all" | "paseo" | "caches" | "large-files";
const CATEGORY_OPTIONS: readonly { id: CategoryId; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "paseo", label: "Paseo" },
  { id: "caches", label: "Caches" },
  { id: "large-files", label: "Large files" },
];

function riskColor(risk: Artifact["risk"], colors: Colors): string {
  if (risk === "destructive") return colors.statusDanger;
  if (risk === "review") return colors.statusWarning;
  return colors.statusSuccess;
}

function factColor(fact: ArtifactFact, colors: Colors): string {
  switch (fact.tone) {
    case "danger":
      return colors.statusDanger;
    case "warning":
      return colors.statusWarning;
    case "success":
      return colors.statusSuccess;
    case "muted":
      return colors.foregroundMuted;
    default:
      return colors.foreground;
  }
}

function matchesQuery(item: Artifact, query: string): boolean {
  if (!query) return true;
  const needle = query.toLowerCase();
  return (
    item.title.toLowerCase().includes(needle) ||
    item.detail.toLowerCase().includes(needle) ||
    (item.path ?? "").toLowerCase().includes(needle) ||
    item.facts.some((fact) => `${fact.label} ${fact.value}`.toLowerCase().includes(needle))
  );
}

function Checkbox({
  checked,
  onPress,
  colors,
  label,
  disabled,
}: {
  checked: boolean | "mixed";
  onPress(): void;
  colors: Colors;
  label: string;
  disabled?: boolean;
}) {
  const on = checked !== false;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: disabled ?? false }}
      aria-checked={checked}
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 20,
        height: 20,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: on ? colors.accent : colors.foregroundMuted,
        backgroundColor: on ? colors.accent : "transparent",
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      {checked === true ? <Icon name="Check" size={13} color={colors.accentForeground} /> : checked === "mixed" ? <Icon name="Minus" size={13} color={colors.accentForeground} /> : null}
    </Pressable>
  );
}

function ActionButton({
  label,
  icon,
  onPress,
  colors,
  variant,
  disabled,
  busy,
  compact,
}: {
  label: string;
  icon?: string;
  onPress(): void;
  colors: Colors;
  variant: "primary" | "secondary" | "danger" | "ghost";
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
}) {
  const background =
    variant === "primary"
      ? colors.accent
      : variant === "danger"
        ? colors.statusDanger
        : variant === "ghost"
          ? "transparent"
          : colors.surface2;
  const foreground =
    variant === "primary" || variant === "danger" ? colors.accentForeground : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled ?? false, busy: busy ?? false }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: compact ? 14 : 18,
        paddingVertical: compact ? 10 : 11,
        borderRadius: 9,
        backgroundColor: background,
        borderWidth: variant === "ghost" ? 1 : 0,
        borderColor: colors.border,
        opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        <Icon name={icon} size={16} color={foreground} />
      ) : null}
      <Text style={{ color: foreground, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  colors,
  label,
  disabled,
}: {
  value: T;
  options: readonly { id: T; label: string }[];
  onChange(value: T): void;
  colors: Colors;
  label: string;
  disabled?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 2,
        padding: 3,
        borderRadius: 9,
        backgroundColor: colors.surface1,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: active, disabled: disabled ?? false }}
            disabled={disabled}
            onPress={() => onChange(option.id)}
            style={({ pressed }) => ({
              minHeight: 28,
              paddingHorizontal: 11,
              justifyContent: "center",
              borderRadius: 7,
              backgroundColor: pressed || active ? colors.surface2 : "transparent",
            })}
          >
            <Text
              style={{
                color: active ? colors.foreground : colors.foregroundMuted,
                fontSize: 12,
                fontWeight: active ? "600" : "500",
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const RISK_WORD: Record<Artifact["risk"], string | null> = { safe: null, review: "Review", destructive: "Risky" };

function ArtifactRow({
  item,
  checked,
  onToggle,
  onShowDetails,
  colors,
}: {
  item: Artifact;
  checked: boolean;
  onToggle(): void;
  onShowDetails(): void;
  colors: Colors;
}) {
  const word = RISK_WORD[item.risk];
  const size = item.bytesKnown ? formatBytes(item.bytes) : "—";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight: 44,
          paddingVertical: 8,
          paddingHorizontal: 8,
          borderRadius: 8,
          backgroundColor: pressed ? colors.surface2 : "transparent",
        })}
      >
        <Checkbox checked={checked} onPress={onToggle} colors={colors} label={`Select ${item.title}`} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 14, fontWeight: "500", flexShrink: 1 }}>
              {item.title}
            </Text>
            {word ? (
              <Text style={{ color: riskColor(item.risk, colors), fontSize: 12, fontWeight: "600" }}>{word}</Text>
            ) : null}
          </View>
          <Text numberOfLines={1} style={{ color: colors.foregroundMuted, fontSize: 12 }}>
            {item.detail}
          </Text>
        </View>
        <Text style={{ color: colors.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>
          {item.kind === "branch" ? "ref only" : size}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Details for ${item.title}`}
        hitSlop={8}
        onPress={onShowDetails}
        style={({ pressed }) => ({ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: pressed ? colors.surface2 : "transparent" })}
      >
        <Icon name="Info" size={15} color={colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}

// One group of findings: a header whose box ticks or clears every item in it (half-ticked when some are), then its rows.
function GroupSection({
  group,
  selected,
  onToggleItem,
  onToggleGroup,
  onShowDetails,
  colors,
}: {
  group: CleanupGroup;
  selected: Set<string>;
  onToggleItem(id: string): void;
  onToggleGroup(group: CleanupGroup): void;
  onShowDetails(item: Artifact): void;
  colors: Colors;
}) {
  const selectedCount = group.items.filter((item) => selected.has(item.id)).length;
  const state = selectedCount === 0 ? false : selectedCount === group.items.length ? true : "mixed";
  return (
    <View style={{ gap: 2 }}>
      <Pressable
        onPress={() => onToggleGroup(group)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, backgroundColor: pressed ? colors.surface2 : "transparent" })}
      >
        <Checkbox checked={state} onPress={() => onToggleGroup(group)} colors={colors} label={`Select all in ${group.title}`} />
        <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 13, fontWeight: "600", flexShrink: 1 }}>
          {group.title}
        </Text>
        <Text style={{ color: colors.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums"], marginLeft: "auto" }}>
          {selectedCount > 0 ? `${selectedCount} of ${group.items.length}` : group.items.length} · {formatBytes(group.bytes)}
        </Text>
      </Pressable>
      {group.items.map((item) => (
        <ArtifactRow
          key={item.id}
          item={item}
          checked={selected.has(item.id)}
          onToggle={() => onToggleItem(item.id)}
          onShowDetails={() => onShowDetails(item)}
          colors={colors}
        />
      ))}
    </View>
  );
}

const DISK_REFRESH_MS = 60_000;

function DiskMeter({ colors, token, cleaning }: { colors: Colors; token: string; cleaning: boolean }) {
  const readDisk = useRpc(diskUsageRpc);
  const [disk, setDisk] = useState<DiskUsage | null>();

  useEffect(() => {
    if (cleaning) return;
    let active = true;
    async function refresh() {
      const result = await readDisk({}).catch(() => null);
      if (!active) return;
      setDisk(result);
      timer = setTimeout(refresh, DISK_REFRESH_MS);
    }
    // Opening the screen can replace the scan token in the same render cycle.
    let timer = setTimeout(refresh, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [readDisk, token, cleaning]);

  const usedPercent = disk ? 100 * disk.usedBytes / disk.totalBytes : 0;
  const reserved = disk ? disk.totalBytes - disk.usedBytes - disk.availableBytes : 0;
  const low = disk && isLowSpace(disk);
  const color = low ? colors.statusWarning : colors.foregroundMuted;
  const caption = { color: colors.foregroundMuted, fontSize: 12 } as const;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, rowGap: 2 }}>
        <Text style={{ color: colors.foreground, fontSize: 20, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
          {disk ? formatBytes(disk.availableBytes) : "—"}
        </Text>
        <Text style={caption}>{disk ? "free" : disk === null ? "Disk usage unavailable" : "Reading disk usage…"}</Text>
        {low ? <Text style={{ color: colors.statusWarning, fontSize: 12, fontWeight: "600" }}>Low space</Text> : null}
        {disk ? (
          <Text style={{ ...caption, marginLeft: "auto", fontVariant: ["tabular-nums"] }}>
            {formatBytes(disk.usedBytes)} of {formatBytes(disk.totalBytes)} used
          </Text>
        ) : null}
      </View>
      {disk ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Disk ${Math.round(usedPercent)}% used`}
          aria-valuemin={0}
          aria-valuenow={Math.round(usedPercent)}
          aria-valuemax={100}
          style={{ flexDirection: "row", height: 6, overflow: "hidden", borderRadius: 3, backgroundColor: colors.surface2 }}
        >
          <View style={{ width: `${usedPercent}%`, backgroundColor: color }} />
          {reserved > 0 ? (
            <View style={{ width: `${100 * reserved / disk.totalBytes}%`, backgroundColor: colors.foregroundMuted, opacity: 0.5 }} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const FontScale = createContext(1);
function Text({ style, ...props }: TextProps) {
  const scale = useContext(FontScale);
  const { fontSize, lineHeight } = StyleSheet.flatten(style) ?? {};
  return <NativeText {...props} style={[style, fontSize ? { fontSize: fontSize * scale } : null,
    lineHeight ? { lineHeight: lineHeight * scale } : null]} />;
}

export function CleanerScreen(props: PluginScreenProps) {
  const theme = props.theme as PluginScreenProps["theme"] & { fontSize?: { base: number } };
  return <FontScale.Provider value={(theme.fontSize?.base ?? 14) / 14}>
    <CleanerContent {...props} />
  </FontScale.Provider>;
}

function CleanerContent({ theme, layout, host }: PluginScreenProps) {
  const colors = theme.colors;
  const compact = layout.compact;
  const fontScale = useContext(FontScale);
  const stackRiskBars = compact || fontScale > 1.15;
  const toast = useToast();

  const disk = useRpc(diskUsageRpc);
  const scanRpcFn = useRpc(scanRpc);
  const cachesRpcFn = useRpc(cachesRpc);
  const largeFilesRpcFn = useRpc(largeFilesRpc);
  const measureRpcFn = useRpc(measureRpc);
  const cleanItemRpcFn = useRpc(cleanItemRpc);

  useEffect(() => {
    configure({
      available: async () => (await disk({}))?.availableBytes,
      scan: scanRpcFn,
      caches: cachesRpcFn,
      largeFiles: largeFilesRpcFn,
      measure: measureRpcFn,
      cleanItem: cleanItemRpcFn,
    });
    ensureHost(host.id);
    const state = getSnapshot();
    if (!state.scan && !state.busy) void startScan("deep");
  }, [host.id, disk, scanRpcFn, cachesRpcFn, largeFilesRpcFn, measureRpcFn, cleanItemRpcFn]);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const { scan, selected, busy, phase, progress, error, failures, lastRun, lastTitles } = snapshot;

  const [category, setCategory] = useState<CategoryId>("all");
  const [showDetails, setShowDetails] = useState(false);
  const [query, setQuery] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<Artifact | null>(null);
  const previousBusy = useRef<"quick" | "deep" | "clean" | null>(null);

  useEffect(() => {
    if (previousBusy.current === "clean" && busy === null && lastRun) {
      const failed = lastRun.results.filter((entry) => !entry.ok);
      const trashNote =
        lastRun.trashedBytes > 0 ? ` · ${formatBytes(lastRun.trashedBytes)} moved to the Trash` : "";
      if (failed.length === 0) {
        toast.show(
          lastRun.freedBytes > 0 || lastRun.trashedBytes > 0
            ? `Removed ~${formatBytes(lastRun.freedBytes)}${trashNote}`
            : "Cleanup finished",
          { variant: "success" },
        );
      } else if (failed.length === lastRun.results.length) {
        toast.error("Nothing could be removed");
      } else {
        toast.show(
          `Removed ${lastRun.results.length - failed.length}, ${failed.length} failed`,
          { variant: "warning" },
        );
      }
    }
    previousBusy.current = busy;
  }, [busy, lastRun, toast]);

  const runDeep = useCallback(() => {
    void startScan("deep");
  }, []);

  const runClean = useCallback(() => {
    setConfirmOpen(false);
    setShowDetails(true);
    void cleanSelected();
  }, []);

  const items = useMemo(() => (scan ? scan.groups.flatMap((group) => group.items) : []), [scan]);
  const selectedItems = useMemo(() => items.filter((item) => selected.has(item.id)), [items, selected]);
  const { selectedBytes, immediateBytes, trashBytes, unknownCount } = useMemo(
    () => estimateSelection(selectedItems),
    [selectedItems],
  );
  const selectedSize = selectedBytes === null ? "—" : formatBytes(selectedBytes);
  const destructiveItems = useMemo(
    () => selectedItems.filter((item) => item.risk === "destructive"),
    [selectedItems],
  );
  const reviewItems = useMemo(
    () => selectedItems.filter((item) => item.risk === "review"),
    [selectedItems],
  );

  const filteredGroups = useMemo(() => {
    if (!scan) return [];
    return scan.groups
      .filter((group) => category === "all" || group.category === category)
      .map((group) => {
        const visible = group.items.filter((item) => matchesQuery(item, query));
        return {
          ...group,
          items: visible,
          bytes: visible.reduce((sum, item) => sum + (item.bytesKnown ? item.bytes : 0), 0),
        };
      })
      .filter((group) => group.items.length > 0);
  }, [scan, category, query]);

  // "Select all" acts on what the list shows now (the category and search applied), never on hidden items.
  const visibleItems = useMemo(() => filteredGroups.flatMap((group) => group.items), [filteredGroups]);
  const visibleBytes = visibleItems.reduce((sum, item) => sum + (item.bytesKnown ? item.bytes : 0), 0);
  const safeVisible = useMemo(() => visibleItems.filter((item) => item.risk === "safe"), [visibleItems]);
  const shownSelected = visibleItems.filter((item) => selected.has(item.id)).length;
  const allState: boolean | "mixed" = shownSelected === 0 ? false : shownSelected === visibleItems.length ? true : "mixed";
  const toggleAllVisible = () => selectCategory(visibleItems.map((item) => item.id), allState !== true);
  const selectSafeVisible = () => {
    selectCategory(visibleItems.map((item) => item.id), false);
    selectCategory(safeVisible.map((item) => item.id), true);
  };

  const scanLabel = scan
    ? `${scan.mode === "deep" ? "Deep" : "Quick"} scan · ${formatWhen(isoToMs(scan.scannedAt) ?? Date.now())}`
    : "Not scanned yet";
  const phaseLabels = {
    quick: "Reading Paseo state…",
    filesAndCaches: "Scanning caches and large files…",
    caches: "Scanning caches…",
    large: "Scanning large files…",
    measure: "Measuring sizes…",
    clean: "Cleaning…",
  };
  const phaseLabel = progress
    ? `${progress.label} · ${progress.current}/${progress.total}`
    : phase && phaseLabels[phase];
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface0 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: compact ? 16 : 24, paddingBottom: 32, gap: 24, maxWidth: 820, width: "100%", alignSelf: "center" }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <View style={{ flexGrow: 1, flexBasis: 220, minWidth: 0, gap: 4 }}>
            <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "600" }}>
              Cleaner
            </Text>
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ color: colors.foregroundMuted, fontSize: 12 }}>
              {host.label} · {phaseLabel ?? scanLabel}
              {scan?.partial && !busy ? " · partial" : ""}
            </Text>
          </View>
          <ActionButton
            label="Scan again"
            icon="RefreshCw"
            variant="ghost"
            onPress={runDeep}
            busy={busy === "deep" || busy === "quick"}
            disabled={busy !== null}
            colors={colors}
            compact
          />
        </View>

        <DiskMeter key={host.id} colors={colors} token={snapshot.token} cleaning={busy === "clean"} />

        <Advanced key={"review-" + host.id} colors={colors} history={snapshot.history} />

        {error ? (
          <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.statusDanger }}>
            <Icon name="TriangleAlert" size={16} color={colors.statusDanger} />
            <Text style={{ color: colors.foreground, fontSize: 13, flex: 1 }}>{error}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={dismissError} hitSlop={8}>
              <Icon name="X" size={15} color={colors.foregroundMuted} />
            </Pressable>
          </View>
        ) : null}

        {!scan && busy ? (
          <View style={{ paddingVertical: 32, alignItems: "center", gap: 12 }}>
            <ActivityIndicator color={colors.foregroundMuted} />
            <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>Looking for what can be cleaned…</Text>
          </View>
        ) : null}

        {scan ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <Segmented<CategoryId> value={category} options={CATEGORY_OPTIONS} onChange={setCategory} colors={colors} label="Show" />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexGrow: 1, flexBasis: 180, minHeight: 32, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
                <Icon name="Search" size={14} color={colors.foregroundMuted} />
                <TextInput
                  accessibilityLabel="Search findings"
                  placeholder="Search"
                  placeholderTextColor={colors.foregroundMuted}
                  value={query}
                  onChangeText={setQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{ flex: 1, minWidth: 0, padding: 0, color: colors.foreground, fontSize: 13 }}
                />
              </View>
            </View>

            {visibleItems.length > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: colors.border }}>
                <Checkbox checked={allState} onPress={toggleAllVisible} colors={colors} label={`Select all ${visibleItems.length} shown`} />
                <Pressable accessibilityRole="button" accessibilityLabel={allState === true ? "Clear selection" : `Select all ${visibleItems.length} shown`} onPress={toggleAllVisible} style={{ flexShrink: 1 }}>
                  <Text style={{ color: colors.foreground, fontSize: 13 }}>
                    {allState === true ? "Clear selection" : `Select all ${visibleItems.length}`}
                  </Text>
                </Pressable>
                {safeVisible.length > 0 && safeVisible.length < visibleItems.length ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Select the ${safeVisible.length} safe items`} onPress={selectSafeVisible} hitSlop={6}>
                    <Text style={{ color: colors.accent, fontSize: 13 }}>Select safe only</Text>
                  </Pressable>
                ) : null}
                <Text style={{ color: colors.foregroundMuted, fontSize: 12, marginLeft: "auto", fontVariant: ["tabular-nums"] }}>
                  {visibleItems.length} items · {formatBytes(visibleBytes)}
                </Text>
              </View>
            ) : null}

            {filteredGroups.map((group) => (
              <GroupSection
                key={group.id}
                group={group}
                selected={selected}
                onToggleItem={toggleItem}
                onToggleGroup={toggleGroup}
                onShowDetails={setDetailItem}
                colors={colors}
              />
            ))}

            {filteredGroups.length === 0 ? (
              <View style={{ paddingVertical: 32, alignItems: "center", gap: 8 }}>
                <Icon name="Sparkles" size={22} color={colors.foregroundMuted} />
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: "600" }}>
                  {query || category !== "all" ? "Nothing matches" : "Nothing to clean"}
                </Text>
                <Text style={{ color: colors.foregroundMuted, fontSize: 12, textAlign: "center" }}>
                  {query || category !== "all" ? "Clear the search or show everything." : "This machine has no leftovers right now."}
                </Text>
                {query || category !== "all" ? (
                  <ActionButton label="Show everything" variant="ghost" onPress={() => { setQuery(""); setCategory("all"); }} colors={colors} compact />
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {scan && (scan.warnings.length > 0 || lastRun || failures.length > 0) ? (
          <View style={{ gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDetails }} onPress={() => setShowDetails(!showDetails)} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 }}>
              <Icon name={showDetails ? "ChevronDown" : "ChevronRight"} size={14} color={colors.foregroundMuted} />
              <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>
                {lastRun ? `Last cleanup removed ~${formatBytes(lastRun.freedBytes)}` : "Scan notes"}
                {failures.length > 0 ? ` · ${failures.length} not removed` : ""}
                {scan.warnings.length > 0 ? ` · ${scan.warnings.length} note${scan.warnings.length === 1 ? "" : "s"}` : ""}
              </Text>
            </Pressable>
            {showDetails ? (
              <View style={{ gap: 4, paddingLeft: 20 }}>
                {lastRun?.results.filter((entry) => !entry.ok).map((entry, index) => (
                  <Text key={`${entry.id}:${index}`} style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
                    {lastTitles[entry.id] ?? entry.id}: {entry.message ?? "skipped"}
                  </Text>
                ))}
                {scan.warnings.map((warning: string, index: number) => (
                  <Text key={`${index}:${warning}`} style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>{warning}</Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <SchedulePanel colors={colors} />
      </ScrollView>

      {selectedItems.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1, paddingHorizontal: compact ? 16 : 24, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: "600" }}>
              {selectedItems.length} selected · {selectedSize}
            </Text>
            {destructiveItems.length + reviewItems.length > 0 ? (
              <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>
                {[destructiveItems.length ? `${destructiveItems.length} risky` : "", reviewItems.length ? `${reviewItems.length} to review` : ""].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
          </View>
          <ActionButton label="Clear" variant="ghost" onPress={() => selectCategory(selectedItems.map((item) => item.id), false)} disabled={busy !== null} colors={colors} compact />
          <ActionButton label="Clean" icon="Trash2" variant="primary" onPress={() => setConfirmOpen(true)} disabled={busy !== null} busy={busy === "clean"} colors={colors} compact />
        </View>
      ) : null}

      <Modal
        open={detailItem !== null}
        onOpenChange={(open) => {
          if (!open) setDetailItem(null);
        }}
        title={detailItem?.title ?? "Item"}
        icon={
          detailItem ? (
            <Icon
              name={detailItem.risk === "destructive" ? "AlertTriangle" : "Info"}
              size={18}
              color={riskColor(detailItem.risk, colors)}
            />
          ) : null
        }
      >
        <Modal.Content>
          {detailItem ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: riskColor(detailItem.risk, colors),
                  }}
                />
                <Text style={{ color: riskColor(detailItem.risk, colors), fontSize: 13, fontWeight: "600" }}>
                  {detailItem.risk === "destructive"
                    ? "Destructive — data can be lost"
                    : detailItem.risk === "review"
                      ? "Review before removing"
                      : "Safe to remove"}
                </Text>
              </View>
              <Text style={{ color: colors.foregroundMuted, fontSize: 12.5, lineHeight: 18 }}>
                {detailItem.detail}
              </Text>
              <View style={{ gap: 6 }}>
                {detailItem.facts.map((fact, index) => (
                  <View
                    key={`${fact.label}:${index}`}
                    style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}
                  >
                    <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{fact.label}</Text>
                    <Text
                      style={{
                        color: fact.tone === "default" ? colors.foreground : factColor(fact, colors),
                        fontSize: 12,
                        fontWeight: "500",
                        flexShrink: 1,
                        textAlign: "right",
                      }}
                    >
                      {fact.value}
                    </Text>
                  </View>
                ))}
              </View>
              {detailItem.path ? (
                <View style={{ gap: 3 }}>
                  <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>Path</Text>
                  <Text selectable style={{ color: colors.foreground, fontSize: 11.5, lineHeight: 16 }}>
                    {detailItem.path}
                  </Text>
                </View>
              ) : null}
              {detailItem.meta.dirtyFiles && detailItem.meta.dirtyFiles !== "0" ? (
                <Text style={{ color: colors.statusDanger, fontSize: 12.5, lineHeight: 18 }}>
                  {detailItem.meta.dirtyFiles} uncommitted file
                  {detailItem.meta.dirtyFiles === "1" ? "" : "s"} will be deleted with this folder.
                </Text>
              ) : null}
              {detailItem.meta.commitsAhead && detailItem.meta.commitsAhead !== "0" ? (
                <Text style={{ color: colors.statusWarning, fontSize: 12.5, lineHeight: 18 }}>
                  {detailItem.meta.commitsAhead} commit
                  {detailItem.meta.commitsAhead === "1" ? " is" : "s are"} only in this branch. The branch
                  itself stays.
                </Text>
              ) : null}
              {detailItem.meta.unreachableCommits && detailItem.meta.unreachableCommits !== "0" ? (
                <Text style={{ color: colors.statusDanger, fontSize: 12.5, lineHeight: 18 }}>
                  {detailItem.meta.unreachableCommits} commit
                  {detailItem.meta.unreachableCommits === "1" ? " is" : "s are"} on a detached HEAD that no
                  branch, tag or remote reaches. Removing the worktree leaves{" "}
                  {detailItem.meta.unreachableCommits === "1" ? "it" : "them"} only in the reflog.
                </Text>
              ) : null}
              {detailItem.meta.ignoredFiles && detailItem.meta.ignoredFiles !== "0" ? (
                <Text style={{ color: colors.statusWarning, fontSize: 12.5, lineHeight: 18 }}>
                  {detailItem.meta.ignoredFiles} ignored file
                  {detailItem.meta.ignoredFiles === "1" ? "" : "s"} that are not build output (such as .env)
                  will be deleted with this folder.
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <ActionButton
                  label="Close"
                  variant="secondary"
                  onPress={() => setDetailItem(null)}
                  colors={colors}
                  compact
                />
                <ActionButton
                  label={selected.has(detailItem.id) ? "Deselect" : "Select"}
                  icon={selected.has(detailItem.id) ? "X" : "Check"}
                  variant="primary"
                  onPress={() => {
                    toggleItem(detailItem.id);
                    setDetailItem(null);
                  }}
                  colors={colors}
                  compact
                />
              </View>
            </View>
          ) : null}
        </Modal.Content>
      </Modal>

      <Modal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Clean ${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"}?`}
        icon={<Icon name="Trash2" size={18} color={colors.foregroundMuted} />}
      >
        <Modal.Content>
          <View style={{ gap: 12 }}>
            <Text style={{ color: colors.foreground, fontSize: 14, lineHeight: 20 }}>
              {immediateBytes !== null ? `Frees ${immediateBytes > 0 ? "up to " : ""}${formatBytes(immediateBytes)} now` : "Size not measured yet"}
              {trashBytes > 0 ? `, and moves ${formatBytes(trashBytes)} to the Trash` : ""}.
            </Text>
            {destructiveItems.length > 0 ? (
              <Text style={{ color: colors.statusDanger, fontSize: 13, lineHeight: 19 }}>
                {destructiveItems.length} can lose data (uncommitted files or commits on no branch).
              </Text>
            ) : null}
            {reviewItems.length > 0 ? (
              <Text style={{ color: colors.statusWarning, fontSize: 13, lineHeight: 19 }}>
                {reviewItems.length} {reviewItems.length === 1 ? "needs" : "need"} a look first (unmerged commits or plugin state).
              </Text>
            ) : null}
            {selectedItems.some((item) => item.meta.sharedWithProjects === "1") ? (
              <Text style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
                pnpm and Bun caches share files with projects, so they can free much less than their size.
              </Text>
            ) : null}
            <Text style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
              Each item is checked again first and skipped if it changed. Large files go to the Trash.
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
              <ActionButton label="Cancel" variant="ghost" onPress={() => setConfirmOpen(false)} colors={colors} compact />
              <ActionButton label="Clean" icon="Trash2" variant="danger" onPress={() => void runClean()} colors={colors} compact />
            </View>
          </View>
        </Modal.Content>
      </Modal>
    </View>
  );
}
