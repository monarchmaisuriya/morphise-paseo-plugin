import { useEffect, useState } from "react";
import { usePaseo, useRpc, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { listNewWorkspaceDefaults, resetNewWorkspaceDefaults, type WorkspacePreference } from "../shared/new-workspace-defaults";
import { SettingsSection } from "./settings-section";
import { tokens } from "./ui/kit";

type Row = { id: string; name: string; git: boolean; saved: WorkspacePreference | null };

/** "origin/release" for "refs/remotes/origin/release", "main" for "refs/heads/main". */
export const branchLabel = (ref: string) => ref.replace(/^refs\/remotes\//, "").replace(/^refs\/heads\//, "");

/** What a project's next New workspace starts with, in the words of Paseo's form. */
export function describeDefault(row: Pick<Row, "git" | "saved">) {
  if (!row.git) return "Project directory";
  if (!row.saved) return "New worktree off the primary branch";
  if (row.saved.isolation === "local") return "Project directory (saved)";
  return row.saved.baseRef ? `New worktree off ${branchLabel(row.saved.baseRef)} (saved)` : "New worktree off the primary branch (saved)";
}

/** Each project's New workspace starting point, and Reset for a saved one. Choices save from the New workspace form itself. */
export function NewWorkspaceDefaultsSettings({ theme, layout }: PluginSurfaceProps) {
  const paseo = usePaseo(), list = useRpc(listNewWorkspaceDefaults), reset = useRpc(resetNewWorkspaceDefaults), t = tokens(theme, layout.compact);
  const [rows, setRows] = useState<Row[] | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null);
  const load = async () => {
    setError(null);
    try {
      const { projects } = await paseo.projects.list();
      const { saved } = await list({ projectIds: projects.map((project) => project.projectId) });
      const byId = new Map(saved.map(({ projectId, ...choice }) => [projectId, choice]));
      setRows(projects.map((project) => ({ id: project.projectId, name: project.projectCustomName || project.projectDisplayName, git: project.projectKind === "git", saved: byId.get(project.projectId) ?? null })));
    } catch (reason) {
      setError(`Could not read projects: ${String(reason)}`);
    }
  };
  useEffect(() => { void load(); }, []);
  const forget = async (row: Row) => {
    setBusy(row.id); setError(null);
    try { await reset({ projectId: row.id }); await load(); }
    catch (reason) { setError(`Could not reset ${row.name}: ${String(reason)}`); }
    finally { setBusy(null); }
  };
  return (
    <SettingsSection title="New workspace defaults" info="A Git project opens New workspace in New worktree off its primary branch; a plain folder opens in Project directory. Changing the mode or base on the form saves it for that project. A pull request or a named new branch is never saved. Reset goes back to the defaults.">
      {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
      {rows === null && !error ? <Text style={t.text.meta}>Loading...</Text> : null}
      {rows?.length === 0 ? <Text style={t.text.meta}>No projects on this host yet</Text> : null}
      {rows?.length ? (
        <SettingsCard>
          {rows.map((row) => row.saved
            ? <SettingsAction key={row.id} label={row.name} hint={describeDefault(row)} actionLabel={busy === row.id ? "Resetting..." : "Reset"} disabled={busy !== null} onPress={() => void forget(row)} />
            : <SettingsRow key={row.id} label={row.name} hint={describeDefault(row)} />)}
        </SettingsCard>
      ) : null}
    </SettingsSection>
  );
}
