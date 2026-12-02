// Adapted from finly/paseo-branch-plus, MIT, commit 21e71efb6b138d0514bb9c11cd74f5acdc495b65. See NOTICE.md.
import { useEffect, useState } from "react";
import { usePaseo, useRpc, useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { branchBases, cleanupBranches, deleteBranches, deletable, withBase, type LocalBranch } from "../../shared/branches";
import { SettingsSection, SettingsExample } from "../settings-section";
import { Button, Icon, tokens } from "../ui/kit";

function Check({ label, checked, disabled, onPress, theme }: { label: string; checked: boolean; disabled?: boolean; onPress(): void; theme: PluginSurfaceProps["theme"] }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress} style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8, opacity: disabled ? 0.5 : 1, flexShrink: 1 }}><Icon name={checked ? "SquareCheck" : "Square"} size={18} color={theme.colors.foregroundMuted} /><Text style={{ color: theme.colors.foreground, flexShrink: 1 }}>{label}</Text></Pressable>;
}
export function BasesSettings({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(branchBases), paseo = usePaseo(), t = tokens(theme, layout.compact);
  const [names, setNames] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]), [confirm, setConfirm] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => { let active = true; void paseo.projects.list().then(({ projects }) => { if (active) setNames(Object.fromEntries(projects.map((p) => [p.projectId, p.projectCustomName || p.projectDisplayName]))); }, (reason: unknown) => { if (active) setError(String(reason)); }); return () => { active = false; }; }, [paseo]);
  if (settings.status !== "ready") return <SettingsSection title="Remembered bases"><SettingsCard><SettingsRow label={settings.status === "loading" ? "Loading remembered bases…" : "Could not read remembered bases"} error={settings.status === "error" || settings.status === "invalid" ? settings.error : null} /><SettingsAction label="Reload saved bases" actionLabel="Retry" onPress={() => void settings.reload()} /></SettingsCard></SettingsSection>;
  const entries = Object.entries(settings.values.projects);
  const save = async (ids: string[]) => { setConfirm(false); setError(null); const values = ids.reduce((next, id) => withBase(next, id, null), settings.values); if (await settings.save(values, settings.revision)) setSelected([]); else setError("Bases were not reset. Reload the latest settings and try again."); };
  return <View style={{ gap: 12 }}>
    <SettingsExample theme={theme} title="Remembered base preview">A Git worktree starts from the remote branch last picked for this project, or origin/main if available. Manual choices win. Local workspaces, change-request bases and non-Git projects are untouched. Existing workspaces never change. Remote refs are only as fresh as the last fetch; Morphise does not fetch.</SettingsExample>
    <SettingsSection title="Remembered bases"><SettingsCard><SettingsSwitch label="Remember remote workspace bases" value={settings.values.enabled} disabled={settings.saving} onValueChange={(enabled) => { void settings.save({ ...settings.values, enabled }, settings.revision).then((ok) => { if (!ok) setError("Could not save branch-base setting"); }); }} />
      {!entries.length ? <SettingsRow label="No custom remote bases" hint="Pick a remote branch in New workspace to remember it. origin/main does not need a saved entry." /> : entries.map(([id, base]) => <View key={id} style={{ padding: 12, gap: 6 }}><Check theme={theme} label={`Select ${names[id] || id}`} checked={selected.includes(id)} disabled={settings.saving} onPress={() => setSelected(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id])} /><Text selectable style={t.text.meta}>{base.baseRef.replace(/^refs\/remotes\//, "")}</Text><Button t={t} label={`Reset ${names[id] || id}`} disabled={settings.saving} onPress={() => void save([id]).catch((reason) => setError(String(reason)))} /></View>)}
      <SettingsAction label="Reset chosen projects to origin/main" actionLabel="Reset selected bases" disabled={!selected.length || settings.saving} onPress={() => void save(selected).catch((reason) => setError(String(reason)))} />
      <SettingsAction label="Reset every remembered base" actionLabel="Reset all bases" disabled={!entries.length || settings.saving} onPress={() => setConfirm(true)} />
    </SettingsCard></SettingsSection>
    {confirm ? <View style={{ gap: 8 }}><SettingsExample theme={theme} title="Confirm reset all bases">Every remembered remote base will be removed. Existing workspaces are unchanged.</SettingsExample><Button t={t} label="Cancel base reset" onPress={() => setConfirm(false)} /><Button t={t} label="Confirm reset all bases" disabled={settings.saving} onPress={() => void save(entries.map(([id]) => id)).catch((reason) => setError(String(reason)))} /></View> : null}
    {error || settings.saveError ? <Text accessibilityRole="alert" style={t.text.danger}>{error || settings.saveError}</Text> : null}
  </View>;
}

type Project = { id: string; name: string };
type ProjectRows = { project: Project; branches: LocalBranch[]; error: string | null };
export function CleanupSettings({ theme, layout }: PluginSurfaceProps) {
  const paseo = usePaseo(), list = useRpc(cleanupBranches), remove = useRpc(deleteBranches), t = tokens(theme, layout.compact);
  const [rows, setRows] = useState<ProjectRows[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]), [expanded, setExpanded] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ project: Project; branch: LocalBranch }[] | null>(null), [results, setResults] = useState<string[]>([]);
  const key = (id: string, name: string) => `${id}\0${name}`;
  const load = async () => {
    setLoading(true); setError(null); setSelected([]); setConfirmation(null);
    try {
      const { projects } = await paseo.projects.list();
      const next: ProjectRows[] = [];
      for (const project of projects.filter((p) => p.projectKind === "git")) {
        const value = { id: project.projectId, name: project.projectCustomName || project.projectDisplayName };
        try { const found = await list({ projectId: value.id }); next.push({ project: value, branches: found.branches, error: null }); }
        catch (reason) { next.push({ project: value, branches: [], error: String(reason) }); }
      }
      setRows(next);
      if (next.length === 1) setExpanded([next[0]!.project.id]);
    } catch (reason) { setError(String(reason)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const candidates = rows.flatMap((row) => row.branches.filter(deletable).map((branch) => ({ project: row.project, branch })));
  const chosen = candidates.filter(({ project, branch }) => selected.includes(key(project.id, branch.name)));
  const toggle = (keys: string[], on: boolean) => setSelected(on ? [...new Set([...selected, ...keys])] : selected.filter((value) => !keys.includes(value)));
  const submit = async () => {
    if (!confirmation || busy) return;
    const reviewed = confirmation; setConfirmation(null); setBusy(true); const messages: string[] = [];
    for (const { project, branch } of reviewed) {
      try { const { results } = await remove({ projectId: project.id, confirmed: true, branches: [{ name: branch.name, oid: branch.oid }] }); for (const result of results) messages.push(`${project.name} / ${result.name}: ${result.status}${result.error ? `: ${result.error}` : ""}`); }
      catch (reason) { messages.push(`${project.name} / ${branch.name}: outcome unconfirmed: ${String(reason)}. Refresh before any further attempt.`); }
    }
    setResults(messages); await load(); setBusy(false);
  };
  const note = (b: LocalBranch) => b.symbolic ? "Protected symbolic reference" : b.protected ? "Protected main/development branch" : b.worktree ? `In use by worktree: ${b.worktree}` : b.kind === "tracked" ? `Remote upstream still exists: ${b.upstream}` : b.merged === null ? "origin/main unavailable; merge status unknown" : b.merged ? "Merged into origin/main" : b.kind === "local" ? `${b.ahead ?? "Unknown"} commits not in origin/main (local only)` : "Remote upstream gone; not in origin/main (possibly squash-merged)";
  return <View style={{ gap: 12 }}>
    <SettingsExample theme={theme} title="Branch cleanup preview">Only selected local branches can be deleted, after confirmation. Remote branches are never deleted. Unpushed commits may be lost and archived workspaces may become unrestorable. Do not change branches, refs or worktrees concurrently. Git refs reflect the last fetch; this screen never fetches.</SettingsExample>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button t={t} label={loading ? "Reading branches…" : "Refresh branches"} disabled={loading || busy} onPress={() => void load()} /><Button t={t} label="Expand all projects" onPress={() => setExpanded(rows.map((r) => r.project.id))} /><Button t={t} label="Collapse all projects" onPress={() => setExpanded([])} /><Button t={t} label="Select all eligible branches" disabled={loading || busy || !candidates.length} onPress={() => setSelected(candidates.map(({ project, branch }) => key(project.id, branch.name)))} /><Button t={t} label="Clear branch selection" disabled={busy} onPress={() => setSelected([])} /></View>
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
    {!loading && !rows.length && !error ? <Text style={t.text.meta}>No Git projects on this host.</Text> : null}
    {rows.map((row) => { const open = expanded.includes(row.project.id), eligible = row.branches.filter(deletable), keys = eligible.map((b) => key(row.project.id, b.name)); return <SettingsSection key={row.project.id} title={row.project.name}><SettingsCard><SettingsAction label={`${row.branches.length} local branches · ${eligible.length} eligible`} actionLabel={`${open ? "Collapse" : "Expand"} ${row.project.name}`} onPress={() => setExpanded(open ? expanded.filter((id) => id !== row.project.id) : [...expanded, row.project.id])} />{row.error ? <SettingsRow label="Could not read project branches" error={row.error} /> : null}{open ? <View style={{ padding: 12, gap: 10 }}><Check theme={theme} label={`Select eligible branches in ${row.project.name}`} checked={keys.length > 0 && keys.every((k) => selected.includes(k))} disabled={busy || loading || !keys.length} onPress={() => toggle(keys, !keys.every((k) => selected.includes(k)))} />{row.branches.map((b) => <View key={b.name} style={{ gap: 4, opacity: deletable(b) ? 1 : 0.6 }}><Check theme={theme} label={b.name} checked={selected.includes(key(row.project.id, b.name))} disabled={busy || loading || !deletable(b)} onPress={() => toggle([key(row.project.id, b.name)], !selected.includes(key(row.project.id, b.name)))} /><Text style={t.text.meta}>{note(b)}</Text><Text style={t.text.meta}>{b.subject} · {b.date ? new Date(b.date * 1000).toLocaleString() : "Date unavailable"}</Text></View>)}</View> : null}</SettingsCard></SettingsSection>; })}
    <Button t={t} label={`Review deletion of ${chosen.length} branches`} disabled={!chosen.length || busy || loading} onPress={() => setConfirmation(chosen.map((entry) => ({ project: { ...entry.project }, branch: { ...entry.branch } })))} />
    {confirmation ? <View accessibilityLabel="Branch deletion confirmation" style={{ gap: 12, padding: 16, borderWidth: 1, borderColor: theme.colors.statusDanger }}><Text style={t.text.danger}>Permanently delete these local branches? Unpushed commits may be lost. Archived workspaces using them cannot be restored. No remote branches will be deleted.</Text>{confirmation.map(({ project, branch }) => <Text key={key(project.id, branch.name)} selectable style={t.text.body}>{project.name} / {branch.name} · {branch.oid.slice(0, 12)}</Text>)}<Button t={t} label="Cancel branch deletion" onPress={() => setConfirmation(null)} /><Button t={t} label="Confirm delete local branches" disabled={busy} onPress={() => void submit().catch((reason) => { setError(String(reason)); setBusy(false); })} /></View> : null}
    {results.length ? <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>{results.map((result, index) => <Text key={index} style={t.text.body}>{result}</Text>)}</View> : null}
  </View>;
}
