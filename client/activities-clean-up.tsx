// The end of a finished chat's Activities: the plan files it made, and the worktree it ran in.
import { type PluginClientContext, useAgents } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { PlanFile, BriefView } from "../shared/chat-brief";
import { archiveOutcome, blockedMessage } from "./archive-result";
import { offersCleanUp, removeWorktree } from "./clean-up";
import { useHostWorkspaces } from "./host-workspaces";
import { Button, Icon, type Tokens } from "./ui/kit";

const FILES_OFFERED = 5;

/** Acts on the second press; the first one is forgotten after 4 seconds. */
function ConfirmButton({ t, icon, label, confirmLabel, disabled, onConfirm }: { t: Tokens; icon: string; label: string; confirmLabel: string; disabled: boolean; onConfirm(): void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return <Button t={t} size="sm" icon={icon} variant={armed ? "danger" : "secondary"} label={armed ? confirmLabel : label} disabled={disabled} onPress={() => { if (!armed) return setArmed(true); setArmed(false); onConfirm(); }} />;
}

export function CleanUp({ t, client, view, hostId, workspaceId, busy, act, keep, trash }: {
  t: Tokens; client: PluginClientContext; view: BriefView; hostId: string; workspaceId: string; busy: string | null;
  act(key: string, run: () => Promise<unknown>, done?: string): Promise<void>; keep(file: PlanFile): void; trash(file: PlanFile): void;
}) {
  const hostIds = useMemo(() => [hostId], [hostId]);
  const info = useHostWorkspaces(hostIds).infoOf({ hostId, id: workspaceId });
  const chatId = view.brief?.agentId;
  // Sub-agents close with the chat that started them, so only other top-level chats are counted.
  const others = useAgents({ hosts: hostIds, where: (agent) => agent.workspaceId === workspaceId && agent.id !== chatId && !agent.parentAgentId }).length;
  if (!view.brief || !offersCleanUp(view)) return null;
  const files = view.brief.files.slice(0, FILES_OFFERED);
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
