import { useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { cancelRpc, inspectRpc, type Inspection, type Report } from "../../shared/machine-cleaner/cleanup";
import { formatBytes } from "../../shared/machine-cleaner/format";
import type { Receipt } from "./scan-store";

const modes = {
  disk: ["Storage", "Choose a folder to explore it. Linked files count once. Changes compare complete scans in this view."],
  projects: ["Projects", "Build folders with matching manifests. Keep active, tracked and shared files. Verify backups before rebuilding."],
  tools: ["Developer tools", "Logs and temporary files older than 30 days. Cache sizes include recent files. Use each tool’s cleanup command."],
  installers: ["Installers", "30 days or older. Only matching file contents get a duplicate label. Review each copy in Large files."],
  apps: ["App data", "Bundle IDs in standard app folders can miss other installations. Quit and back up apps before using their uninstallers. Keep shared data."],
  status: ["System", "Live diagnostics only. No system settings change."],
  history: ["History", "Last 20 manual cleanups in this session. Free space measures the Paseo volume and includes other disk activity."],
};
type Mode = keyof typeof modes;
const delta = (n: number) => (n < 0 ? "−" : "+") + formatBytes(Math.abs(n));

export function Advanced({ colors, history }: { colors: PluginScreenProps["theme"]["colors"]; history: Receipt[] }) {
  const inspect = useRpc(inspectRpc);
  const cancel = useRpc(cancelRpc);
  const pending = useRef("");
  const baseline = useRef(new Map<string, number>());
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>();
  const [report, setReport] = useState<Report>();
  const [trail, setTrail] = useState<string[]>([]);
  const [archives, setArchives] = useState(false);
  const [limit, setLimit] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stop = () => {
    const token = pending.current;
    pending.current = "";
    if (token) void cancel({ token }).catch(() => setError("Could not confirm cancellation. The scan has a time limit."));
  };
  useEffect(() => () => { stop(); }, []);
  async function load(next: Mode, folders: string[] = [], zip = archives) {
    stop();
    setMode(next);
    setTrail(folders);
    setLimit(8);
    setReport(undefined);
    setError("");
    setBusy(next !== "history");
    if (next === "history") return;
    const token = Date.now() + "-" + Math.random();
    pending.current = token;
    try {
      const request: Inspection = { token, mode: next, path: folders.at(-1), archives: zip };
      const result = await inspect(request);
      if (pending.current !== token) return;
      if (next === "disk" && !result.warnings.length) {
        for (const row of result.rows) {
          const key = JSON.stringify([folders, row.volume, row.path]);
          const previous = baseline.current.get(key);
          if (previous !== undefined) row.detail += " · " + delta(row.allocated - previous) + " since last scan";
          baseline.current.set(key, row.allocated);
        }
      }
      setReport(result);
    } catch (e) {
      if (pending.current === token) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (pending.current === token) { pending.current = ""; setBusy(false); }
    }
  }
  const muted = { color: colors.foregroundMuted, fontSize: 12, lineHeight: 18 };
  const title = { color: colors.foreground, fontSize: 13, lineHeight: 19 };
  const action = (label: string, press: () => void, active = false) =>
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={press}
      style={({ pressed }) => ({ paddingHorizontal: 10, minHeight: 34, justifyContent: "center", borderRadius: 8, backgroundColor: active || pressed ? colors.surface2 : colors.surface1 })}>
      <Text style={[title, active && { color: colors.accent }]}>{label}</Text>
    </Pressable>;
  const wrap = { flexDirection: "row", flexWrap: "wrap", gap: 5 } as const;
  return <View style={{ gap: 10 }}>
    <View style={wrap}>
      {action(open ? "Hide advanced review" : "Advanced review", () => { if (open && busy) { stop(); setBusy(false); } setOpen(!open); })}
      {history.length > 0 && action("Session history", () => { setOpen(true); void load("history"); })}
    </View>
    {open && <>
      <View style={wrap}>{(Object.keys(modes) as Mode[]).map(key => action(modes[key][0], () => load(key), mode === key))}</View>
      <Text style={muted}>{mode ? modes[mode][1] : "Read-only checks. Choose a section to begin."}</Text>
      {mode === "history" && (history.length ? history.map(({ at, items, delta: change }) =>
        <View key={at} style={{ gap: 4 }}>
          <Text style={title}>{new Date(at).toLocaleTimeString()} · {change === undefined ? "Free space change unavailable" : delta(change) + " free space"}</Text>
          {items.map(({ path, result }, i) => <Text selectable key={i} style={muted}>{path} · {!result ? "Pending" : !result.ok ? result.message : result.trashed ? "Restore from Trash" + (result.location ? " · " + result.location : "") : "Removed · no automatic undo"}</Text>)}
        </View>) : <Text style={muted}>No manual cleanups this session.</Text>)}
      {mode && mode !== "history" && <View style={wrap}>
        {busy ? action("Cancel scan", () => { stop(); setBusy(false); setError("Scan cancelled."); }) : <>
          {trail.length > 0 && action("Back", () => load(mode, trail.slice(0, -1)))}
          {action("Rescan", () => load(mode, trail))}
          {mode === "installers" && action(archives ? "Skip ZIP contents" : "Inspect ZIP names", () => { setArchives(!archives); void load(mode, [], !archives); }, archives)}
        </>}
      </View>}
      {error ? <Text accessibilityRole="alert" style={muted}>{error}</Text> : null}
      {report?.warnings.map(w => <Text key={w} style={muted}>{w}</Text>)}
      {report?.rows.length === 0 && !report.warnings.length && <Text style={muted}>No matching items in the folders checked.</Text>}
      {report?.rows.slice(0, limit).map(row => <View key={row.path} style={{ gap: 3, padding: 10, borderRadius: 10, backgroundColor: colors.surface1 }}>
        <Text selectable style={title}>{row.path}</Text>
        <Text style={muted}>{row.detail}</Text>
        {mode !== "status" && <Text style={muted}>{formatBytes(row.allocated)} on disk · {formatBytes(row.size)} logical</Text>}
        {row.free !== undefined && <Text style={muted}>{formatBytes(row.free)} free</Text>}
        {row.folder && <View style={wrap}>{action("Explore folder", () => load("disk", [...trail, row.path]), true)}</View>}
      </View>)}
      {report && report.rows.length > limit && action("Show more results", () => setLimit(limit + 20))}
    </>}
  </View>;
}
