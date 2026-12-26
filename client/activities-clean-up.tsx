// The end of a finished chat's Activities, its close-out list: the plan files it made, the worktree it ran in, and what it
// left in git (worktrees and merged branches it made, a main checkout that is behind). Each is done on a second press.
import { type PluginClientContext, useAgents } from "@getpaseo/plugin/client";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { briefCloseOut, briefCloseOutRun, offersCleanUp, type CloseOutItem, type PlanFile, type BriefView } from "../shared/chat-brief";
import { CardButton, Section } from "./activities-parts";
import { archiveOutcome, blockedMessage } from "./archive-result";
import { removeWorktree } from "./clean-up";
import { useHostWorkspaces } from "./host-workspaces";
import { Icon, type Tokens } from "./ui/kit";

// A second press sooner than this is a double click, not a decision.
const DOUBLE_CLICK_MS = 500;

/** Acts on the second press; the first one is forgotten after 4 seconds. */
function ConfirmButton({ t, icon, label, confirmLabel, name, disabled, onConfirm }: { t: Tokens; icon: string; label: string; confirmLabel: string; /** What it acts on, for screen readers. */ name?: string; disabled: boolean; onConfirm(): void }) {
  const [armed, setArmed] = useState(false);
  const armedAt = useRef(0);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return <CardButton t={t} icon={icon} variant={armed ? "danger" : "secondary"} label={armed ? confirmLabel : label} accessibilityLabel={name && `${armed ? confirmLabel : label}: ${name}`} disabled={disabled} onPress={() => {
    if (!armed) { armedAt.current = Date.now(); return setArmed(true); }
    if (Date.now() - armedAt.current < DOUBLE_CLICK_MS) return;
    setArmed(false); onConfirm();
  }} />;
}

/** What one row is, what is said about it, and what it offers. */
function CloseOutRow({ t, icon, name, notes, onKeep, disabled, children }: { t: Tokens; icon: string; name: string; notes?: string; onKeep(): void; disabled: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: t.space.xs }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
          <Icon name={icon} size={14} color={t.c.foregroundMuted} />
          <Text selectable style={[t.text.body, { flex: 1, minWidth: 0 }]}>{name}</Text>
        </View>
        <CardButton t={t} variant="ghost" icon="Check" label="Keep" accessibilityLabel={`Keep ${name}`} disabled={disabled} onPress={onKeep} />
        {children}
      </View>
      {notes ? <Text style={t.text.meta}>{notes}</Text> : null}
    </View>
  );
}

const ACTIONS: Record<CloseOutItem["kind"], { icon: string; press: string; label: string; confirm: string; doing: string; done(name: string): string }> = {
  worktree: { icon: "FolderGit2", press: "FolderX", label: "Remove worktree", confirm: "Press again to remove", doing: "Removing it. A large folder takes a while.", done: (name) => `Removed worktree ${name}` },
  branch: { icon: "GitBranch", press: "Trash2", label: "Delete branch", confirm: "Press again to delete", doing: "Deleting it.", done: (name) => `Deleted branch ${name}` },
  forward: { icon: "FolderGit2", press: "FastForward", label: "Fast-forward", confirm: "Press again to fast-forward", doing: "Fast-forwarding it.", done: (name) => `Fast-forwarded ${name}` },
};

export function CleanUp({ t, client, view, hostId, workspaceId, busy, act, keep, trash }: {
  t: Tokens; client: PluginClientContext; view: BriefView; hostId: string; workspaceId: string; busy: string | null;
  act(key: string, run: () => Promise<unknown>, done?: string): Promise<void>; keep(itemId: string): void; trash(file: PlanFile): void;
}) {
  const hostIds = useMemo(() => [hostId], [hostId]);
  const info = useHostWorkspaces(hostIds).infoOf({ hostId, id: workspaceId });
  const chatId = view.brief?.agentId;
  // A sub-agent closes with the chat that started it, so it counts only when that chat is in another workspace.
  const here = new Set(useAgents({ hosts: hostIds, where: (agent) => agent.workspaceId === workspaceId }).map((agent) => agent.id));
  const others = useAgents({ hosts: hostIds, where: (agent) => agent.workspaceId === workspaceId && agent.id !== chatId && !(agent.parentAgentId && here.has(agent.parentAgentId)) }).length;
  // What git answers takes longer than the brief, so it follows; each new reading of the brief asks again.
  const offered = offersCleanUp(view);
  const [choice, choose] = useState<{ plan: string; review: boolean } | null>(null);
  const [git, setGit] = useState<{ items: CloseOutItem[]; error: string | null }>({ items: [], error: null });
  useEffect(() => {
    if (!offered || !chatId) return;
    let current = true;
    client.rpc(briefCloseOut, { agentId: chatId }).then(({ items }) => { if (current) setGit({ items, error: null }); },
      (cause: unknown) => { if (current) setGit({ items: [], error: cause instanceof Error ? cause.message : String(cause) }); });
    return () => { current = false; };
  }, [client, chatId, offered, view]);
  if (!view.brief || !offered) return null;
  const { files } = view.brief;
  const worktree = removeWorktree(info, others);
  const name = info && info !== "loading" ? info.name : "this worktree";
  if (!files.length && !worktree && !git.items.length && !git.error) return null;
  const plan = JSON.stringify(view.brief.steps.map(step => step.text));
  const actionable = git.items.filter(item => !item.running && !item.blocked && item.kind !== "forward");
  const count = files.length + actionable.length + (worktree && !worktree.blocked ? 1 : 0);
  if (view.brief.steps.length && count && choice?.plan !== plan) {
    return (
      <Section t={t} icon="Eraser" title="Review cleanup?" gap={t.space.sm}>
        <Text style={t.text.meta}>{count === 1 ? files[0]?.name ?? actionable[0]?.name ?? name : `${count} items from this plan`}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
          <CardButton t={t} label="Review" onPress={() => choose({ plan, review: true })} />
          <CardButton t={t} variant="ghost" label="Not now" onPress={() => choose({ plan, review: false })} />
        </View>
      </Section>
    );
  }
  if (choice?.plan === plan && !choice.review) return <CardButton t={t} variant="ghost" icon="Eraser" label="Review cleanup" onPress={() => choose({ plan, review: true })} />;
  const remove = () => act("worktree", async () => {
    const outcome = archiveOutcome(await client.paseo.workspaces.ref(workspaceId).archive());
    if (outcome.kind === "blocked") throw new Error(blockedMessage(name, outcome.reasons));
    if (outcome.kind === "failed") throw new Error(`Could not remove the worktree: ${outcome.error}`);
  }, `Archived ${name}`);
  const run = (item: CloseOutItem) => act(`close-out:${item.id}`, async () => {
    const { done } = await client.rpc(briefCloseOutRun, { agentId: view.brief!.agentId, itemId: item.id });
    return done ? ACTIONS[item.kind].done(item.name) : `Still working on ${item.name}. It goes from the list when it is done.`;
  });
  return (
    <Section t={t} icon="Sparkles" title="Close out" gap={t.space.sm}>
      {files.map((file) => (
        <CloseOutRow key={file.id + file.identity} t={t} icon="FileText" name={file.name} notes={file.path} onKeep={() => keep(file.id)} disabled={!!busy}>
          <ConfirmButton t={t} icon="Trash2" label="Move to Trash" confirmLabel="Press again to move it" disabled={!!busy} onConfirm={() => trash(file)} />
        </CloseOutRow>
      ))}
      {git.items.map((item) => {
        const action = ACTIONS[item.kind];
        return (
          <CloseOutRow key={item.id} t={t} icon={action.icon} name={item.name} notes={item.running ? action.doing : item.blocked ?? item.notes.join(" ")} onKeep={() => keep(item.id)} disabled={!!busy || item.running}>
            <ConfirmButton t={t} icon={action.press} label={action.label} confirmLabel={action.confirm} name={item.name} disabled={!!busy || item.running || item.blocked !== null} onConfirm={() => void run(item)} />
          </CloseOutRow>
        );
      })}
      {git.error ? <Text accessibilityRole="alert" style={t.text.danger}>What is left in git could not be read: {git.error}</Text> : null}
      {worktree ? (
        <View style={{ gap: t.space.xs }}>
          <View style={{ flexDirection: "row" }}><ConfirmButton t={t} icon="FolderX" label="Remove worktree" confirmLabel="Press again to remove" disabled={!!busy || worktree.blocked !== null} onConfirm={() => void remove()} /></View>
          {worktree.blocked || worktree.notes.length ? <Text style={t.text.meta}>{worktree.blocked ?? worktree.notes.join(" ")}</Text> : null}
        </View>
      ) : null}
    </Section>
  );
}
