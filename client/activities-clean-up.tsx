// The end of a finished chat's Activities: the plan files it made, and the worktree it ran in.
import { type PluginClientContext, useAgents } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { offersCleanUp, type PlanFile, type BriefView } from "../shared/chat-brief";
import { archiveOutcome, blockedMessage } from "./archive-result";
import { removeWorktree } from "./clean-up";
import { useHostWorkspaces } from "./host-workspaces";
import { Button, Icon, type Tokens } from "./ui/kit";

// A second press sooner than this is a double click, not a decision.
const DOUBLE_CLICK_MS = 500;

/** Acts on the second press; the first one is forgotten after 4 seconds. */
function ConfirmButton({ t, icon, label, confirmLabel, disabled, onConfirm }: { t: Tokens; icon: string; label: string; confirmLabel: string; disabled: boolean; onConfirm(): void }) {
  const [armed, setArmed] = useState(false);
  const armedAt = useRef(0);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return <Button t={t} size="sm" icon={icon} variant={armed ? "danger" : "secondary"} label={armed ? confirmLabel : label} disabled={disabled} onPress={() => {
    if (!armed) { armedAt.current = Date.now(); return setArmed(true); }
    if (Date.now() - armedAt.current < DOUBLE_CLICK_MS) return;
    setArmed(false); onConfirm();
  }} />;
}

export function CleanUp({ t, client, view, hostId, workspaceId, busy, act, keep, trash }: {
  t: Tokens; client: PluginClientContext; view: BriefView; hostId: string; workspaceId: string; busy: string | null;
  act(key: string, run: () => Promise<unknown>, done?: string): Promise<void>; keep(file: PlanFile): void; trash(file: PlanFile): void;
}) {
  const hostIds = useMemo(() => [hostId], [hostId]);
  const info = useHostWorkspaces(hostIds).infoOf({ hostId, id: workspaceId });
  const chatId = view.brief?.agentId;
  // A sub-agent closes with the chat that started it, so it counts only when that chat is in another workspace.
  const here = new Set(useAgents({ hosts: hostIds, where: (agent) => agent.workspaceId === workspaceId }).map((agent) => agent.id));
  const others = useAgents({ hosts: hostIds, where: (agent) => agent.workspaceId === workspaceId && agent.id !== chatId && !(agent.parentAgentId && here.has(agent.parentAgentId)) }).length;
  if (!view.brief || !offersCleanUp(view)) return null;
  const { files } = view.brief;
  const worktree = removeWorktree(info, others);
  const name = info && info !== "loading" ? info.name : "this worktree";
  if (!files.length && !worktree) return null;
  const remove = () => act("worktree", async () => {
    const outcome = archiveOutcome(await client.paseo.workspaces.ref(workspaceId).archive());
    if (outcome.kind === "blocked") throw new Error(blockedMessage(name, outcome.reasons));
    if (outcome.kind === "failed") throw new Error(`Could not remove the worktree: ${outcome.error}`);
  }, `Archived ${name}`);
  return (
    <View style={{ gap: t.space.sm }}>
      <Text accessibilityRole="header" style={t.text.heading}>Clean up</Text>
      {files.map((file) => (
        <View key={file.id} style={{ gap: t.space.xs }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: t.space.sm }}>
            <Icon name="FileText" size={14} color={t.c.foregroundMuted} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text selectable style={t.text.body}>{file.name}</Text>
              <Text style={t.text.meta}>Keep this file?</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
            <Button t={t} size="sm" label="Keep" accessibilityLabel={`Keep ${file.name}`} disabled={!!busy} onPress={() => keep(file)} />
            <ConfirmButton t={t} icon="Trash2" label="Move to Trash" confirmLabel="Press again to move it" disabled={!!busy} onConfirm={() => trash(file)} />
          </View>
        </View>
      ))}
      {worktree ? (
        <View style={{ gap: t.space.xs }}>
          <View style={{ flexDirection: "row" }}><ConfirmButton t={t} icon="FolderX" label="Remove worktree" confirmLabel="Press again to remove" disabled={!!busy || worktree.blocked !== null} onConfirm={() => void remove()} /></View>
          {(worktree.blocked ? [worktree.blocked] : worktree.notes).map((note) => <Text key={note} style={t.text.meta}>{note}</Text>)}
        </View>
      ) : null}
    </View>
  );
}
