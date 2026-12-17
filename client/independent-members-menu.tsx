import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { addIndependentMember, type IndependentProject, listIndependentProjects, removeIndependentMember } from "../shared/independent-projects";
import { Button, Field, MenuItem, type Tokens } from "./ui/kit";
import { desktopApp } from "./web";

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The desktop app's folder picker; null where this client has none. */
async function pickFolder(): Promise<string | null> {
  const dialog = (globalThis as { paseoDesktop?: { dialog?: { open?(options: object): Promise<unknown> } } }).paseoDesktop?.dialog;
  if (typeof dialog?.open !== "function") return null;
  const picked = await dialog.open({ directory: true, multiple: false, createDirectory: true });
  return typeof picked === "string" ? picked : null;
}

/**
 * The independent project behind a Paseo project, or null for any other project. Read once per menu open: the list is small, and a
 * project made or removed while the menu is closed shows the next time it opens.
 */
export function useIndependentProject(projectId: string | null, enabled: boolean) {
  const list = useRpc(listIndependentProjects);
  const [found, setFound] = useState<IndependentProject | null>(null);
  useEffect(() => {
    if (!enabled || !projectId) return void setFound(null);
    let live = true;
    list({}).then((result) => { if (live) setFound(result.projects.find((item) => item.projectId === projectId) ?? null); }, () => { if (live) setFound(null); });
    return () => { live = false; };
  }, [projectId, enabled, list]);
  return [found, setFound] as const;
}

/**
 * A project menu page for an independent project's repositories: each one with Remove, and a field to add one by Git URL or path
 * (with Browse in the desktop app). Workspaces made after a change get it; existing ones keep the repositories they were made with.
 */
export function IndependentMembersPage({ t, project, onChange, onBack }: { t: Tokens; project: IndependentProject; onChange(project: IndependentProject): void; onBack(): void }) {
  const add = useRpc(addIndependentMember), remove = useRpc(removeIndependentMember);
  const toast = useToast();
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const run = async (key: string, action: () => Promise<{ ok: true; project: IndependentProject } | { ok: false; error: string }>, done: string) => {
    setBusy(key); setError(null);
    try {
      const result = await action();
      if (!result.ok) return setError(result.error);
      onChange(result.project);
      toast.show(done);
      return true;
    } catch (reason) {
      setError(describe(reason));
    } finally {
      setBusy(null);
    }
  };
  const submit = (value = source) => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    void run("add", () => add({ id: project.id, source: trimmed }), `Added to ${project.name}`).then((ok) => { if (ok) setSource(""); });
  };
  return (
    <View style={{ gap: 2 }}>
      <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Repositories" onPress={onBack} />
      <Text style={[t.text.small, { paddingHorizontal: 8, paddingVertical: 4 }]}>New workspaces in {project.name} get a folder for each one. Existing workspaces keep theirs.</Text>
      {project.members.length === 0 ? <Text style={[t.text.small, { paddingHorizontal: 8, paddingVertical: 4 }]}>No repositories yet.</Text> : null}
      {project.members.map((member) =>
        confirm === member.name ? (
          <View key={member.name} style={{ padding: 8, gap: 6 }}>
            <Text style={t.text.small}>Remove {member.name}? New workspaces won't get it. Open workspaces keep their folder until they're archived.</Text>
            <MenuItem t={t} icon="Trash2" tone={t.c.statusDanger} label={busy === member.name ? "Removing…" : `Remove ${member.name}`} disabled={busy !== null} onPress={() => void run(member.name, () => remove({ id: project.id, name: member.name }), `Removed ${member.name}`).then(() => setConfirm(null))} />
            <MenuItem t={t} icon="X" label="Cancel" onPress={() => setConfirm(null)} />
          </View>
        ) : (
          <MenuItem key={member.name} t={t} icon={member.kind === "url" ? "Github" : "Folder"} label={member.name} hint={member.source} spokenLabel={`Remove ${member.name}`} disabled={busy !== null} onPress={() => setConfirm(member.name)} />
        ),
      )}
      <View style={{ padding: 8, gap: 6 }}>
        <Field t={t} value={source} onChangeText={setSource} placeholder="Git URL or folder path" accessibilityLabel={`Add a repository to ${project.name}`} onSubmit={() => submit()} disabled={busy !== null} />
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Button t={t} icon="Plus" label={busy === "add" ? "Adding…" : "Add"} disabled={busy !== null || !source.trim()} onPress={() => submit()} />
          {desktopApp() ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy !== null} onPress={() => void pickFolder().then((path) => { if (path) submit(path); })} /> : null}
        </View>
        {busy === "add" ? <Text style={t.text.small}>Cloning a large repository can take a minute.</Text> : null}
        {error ? <Text accessibilityRole="alert" style={[t.text.small, { color: t.c.statusDanger }]}>{error}</Text> : null}
      </View>
    </View>
  );
}
