import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { addIndependentMember, type IndependentProject, listIndependentProjects, removeIndependentMember } from "../shared/independent-projects";
import { fontSize } from "../shared/design/tokens";
import { Button, Field, Icon, IconButton, MenuItem, type Tokens } from "./ui/kit";
import { withAlpha } from "./ui/hues";
import { desktopApp } from "./web";

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The home folder the members' paths share, read off the paths themselves (the client can't ask the daemon's environment). */
function homeOf(sources: readonly string[]) {
  for (const source of sources) {
    const match = /^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)(?=[\\/])/.exec(source);
    if (match) return match[1]!;
  }
  return null;
}

/** A path with its home folder as "~", the way the Add project dialog shows paths; a Git URL as written. */
export const shortSource = (source: string, home: string | null) => (home && source.startsWith(home) ? `~${source.slice(home.length)}` : source);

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
 * (with Browse in the desktop app). Open workspaces get the change too (server/independent-projects.ts, addToTasks and removeFromTasks).
 */
export function IndependentMembersPage({ t, project, onChange, onBack }: { t: Tokens; project: IndependentProject; onChange(project: IndependentProject): void; onBack(): void }) {
  const add = useRpc(addIndependentMember), remove = useRpc(removeIndependentMember);
  const toast = useToast();
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const run = async (key: string, action: () => Promise<{ ok: true; project: IndependentProject; skipped?: string[]; kept?: string[] } | { ok: false; error: string }>, done: string) => {
    setBusy(key); setError(null);
    try {
      const result = await action();
      if (!result.ok) return setError(result.error);
      onChange(result.project);
      // Open workspaces the change didn't reach say so, by their folder name.
      const missed = result.skipped ?? result.kept ?? [];
      if (missed.length) toast.error(result.skipped ? `${done}, but not to ${missed.join(", ")}: a folder or branch of that name was already there` : `${done}, but ${missed.join(", ")} kept its folder: it has uncommitted changes`);
      else toast.show(done);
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
  const home = homeOf(project.members.map((member) => member.source));
  return (
    <View style={{ gap: 4 }}>
      <MenuItem t={t} icon="ChevronLeft" label="Back" hint={`Repositories in ${project.name}`} onPress={onBack} />
      {project.members.length === 0 ? <Text style={[t.text.small, { paddingHorizontal: 10, paddingVertical: 8 }]}>No repositories yet. Add one below.</Text> : null}
      <View>
        {project.members.map((member) =>
          confirm === member.name ? (
            <View key={member.name} testID={`independent-member-${member.name}`} style={{ marginHorizontal: 2, padding: 10, gap: 8, borderRadius: t.radius.control, backgroundColor: withAlpha(t.c.statusDanger, 0.1) ?? t.c.surface2 }}>
              <Text style={t.text.small}>Remove <Text style={{ color: t.c.foreground, fontWeight: "600" }}>{member.name}</Text>? Its folder leaves every workspace, after its branch is saved back to the repository. A workspace with uncommitted changes in it keeps the folder.</Text>
              <View style={{ flexDirection: "row", gap: 6, justifyContent: "flex-end" }}>
                <Button t={t} label="Cancel" disabled={busy !== null} onPress={() => setConfirm(null)} />
                <Button t={t} icon="Trash2" variant="danger" label={busy === member.name ? "Removing…" : "Remove"} disabled={busy !== null} onPress={() => void run(member.name, () => remove({ id: project.id, name: member.name }), `Removed ${member.name}`).then(() => setConfirm(null))} />
              </View>
            </View>
          ) : (
            <View key={member.name} testID={`independent-member-${member.name}`} style={{ minHeight: 44, paddingLeft: 10, paddingRight: 4, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name={member.kind === "url" ? "GitBranch" : "Folder"} size={15} color={t.c.foregroundMuted} />
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text numberOfLines={1} style={{ color: t.c.foreground, fontSize: fontSize.base }}>{member.name}</Text>
                <Text numberOfLines={1} ellipsizeMode="middle" style={t.text.meta}>{shortSource(member.source, home)}</Text>
              </View>
              <IconButton t={t} size="sm" icon="Trash2" label={`Remove ${member.name}`} disabled={busy !== null} onPress={() => setConfirm(member.name)} />
            </View>
          ),
        )}
      </View>
      <View style={{ marginTop: 4, paddingTop: 10, paddingHorizontal: 8, paddingBottom: 6, gap: 8, borderTopWidth: 1, borderTopColor: t.c.border }}>
        <Text style={t.text.label}>Add a repository</Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Field t={t} outlined value={source} onChangeText={setSource} placeholder="Git URL or folder path" accessibilityLabel={`Add a repository to ${project.name}`} onSubmit={() => submit()} disabled={busy !== null} />
          </View>
          {desktopApp() ? <IconButton t={t} outlined icon="FolderOpen" label="Browse for a folder" disabled={busy !== null} onPress={() => void pickFolder().then((path) => { if (path) submit(path); })} /> : null}
          <Button t={t} icon="Plus" label={busy === "add" ? "Adding…" : "Add"} disabled={busy !== null || !source.trim()} onPress={() => submit()} />
        </View>
        <Text style={t.text.small}>{busy === "add" ? "Cloning a large repository can take a minute." : "Every workspace in the project gets a folder for it, on the workspace's branch."}</Text>
        {error ? <Text accessibilityRole="alert" style={[t.text.small, { color: t.c.statusDanger }]}>{error}</Text> : null}
      </View>
    </View>
  );
}
