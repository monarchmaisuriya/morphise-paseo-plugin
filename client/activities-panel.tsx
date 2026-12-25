// Activities: what a chat is for, what needs you, its steps, pull requests, failed commands, text to paste, where it
// started, its recent turns and its members, beside the chat. A swarm the chat proposed is reviewed and started here.
import { openExternalUrl, type PluginAgentPanelProps, type PluginClientContext, type PluginWorkspacePanelProps, useSubscription, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { briefChanges, briefDismiss, briefRead, briefRebuild, briefTrashFile, type Brief, type BriefState, type BriefView, type Member } from "../shared/chat-brief";
import { briefPills, type BriefPill } from "../shared/brief-pills";
import { PR_STATUS_AGE_MS, prStages, type PrStage, type PrStatus } from "../shared/pr-stages";
import { overlaps, swarmDiscard, swarmFinish, swarmRead, swarmStart, type Swarm } from "../shared/swarm";
import { formatElapsed } from "../shared/time-text";
import { stillOpen } from "../shared/workspace-pr";
import { Button, Icon, IconButton, Tag, useTokens, type Tokens } from "./ui/kit";
import { CleanUp } from "./activities-clean-up";
import { activitiesChat, activitiesCount, shownSteps, STEPS_SHOWN } from "./activities-target";

// A little longer than a status is good for, so each read finds it due.
const PR_REFRESH_MS = PR_STATUS_AGE_MS + 10_000;

export const STATE_LABEL: Record<BriefState, string> = { working: "Working", waiting: "Waiting on you", failed: "Failed", done: "Done", idle: "Not started" };

function stateColor(t: Tokens, state: BriefState) {
  return state === "waiting" ? t.c.statusWarning : state === "failed" ? t.c.statusDanger : state === "working" ? t.c.accent : state === "done" ? t.c.statusSuccess : t.c.foregroundMuted;
}

function Section({ t, title, count, children }: { t: Tokens; title: string; count?: number; children: React.ReactNode }) {
  return (
    <View style={{ gap: t.space.sm }} accessibilityRole="summary">
      <Text accessibilityRole="header" style={t.text.heading}>{title}{count ? ` · ${count}` : ""}</Text>
      {children}
    </View>
  );
}

function Row({ t, children, onPress, label }: { t: Tokens; children: React.ReactNode; onPress?: () => void; label?: string }) {
  const body = <View style={{ flexDirection: "row", alignItems: "flex-start", gap: t.space.sm, minHeight: t.compact ? 44 : 28, paddingVertical: 4 }}>{children}</View>;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, borderRadius: t.radius.control })}>{body}</Pressable> : body;
}

const ago = (at: string | null, now: Date) => { if (!at) return null; const elapsed = formatElapsed(at, now); return elapsed === "now" ? "just now" : `${elapsed} ago`; };

export function createActivitiesPanel(client: PluginClientContext) {
  function Body({ agentId, theme, layout, navigation, tab, workspaceId, host }: { agentId: string } & Pick<PluginAgentPanelProps, "theme" | "layout" | "navigation" | "tab" | "workspaceId" | "host">) {
    const t = useTokens(theme, layout.compact);
    const toast = useToast();
    const [view, setView] = useState<BriefView | null>(null);
    const [swarm, setSwarm] = useState<Swarm | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [ownWorktrees, setOwnWorktrees] = useState(true);
    const [now, setNow] = useState(() => new Date());
    const generation = useRef(0);
    const load = useCallback(async () => {
      const mine = ++generation.current;
      try {
        const [next, nextSwarm] = await Promise.all([client.rpc(briefRead, { agentId }), client.rpc(swarmRead, { leadId: agentId }).catch(() => null)]);
        if (mine !== generation.current) return;
        setView(next); setSwarm(nextSwarm); setError(null);
      } catch (cause) { if (mine === generation.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    }, [agentId]);
    useEffect(() => { void load(); }, [load]);
    const watch = useSubscription(briefChanges, { agentId }, () => void load());
    useEffect(() => { if (watch.status === "live") void load(); }, [watch.status, load]);
    // During a turn, a new plan or a failed command rebuilds the brief (at most every 3 seconds); the helper's fields wait for the turn's end.
    useEffect(() => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const handle = client.paseo.agents.ref(agentId) as unknown as { timeline?: { subscribe(handler: (update: unknown) => void): () => void } };
      if (!handle.timeline?.subscribe) return;
      const unsubscribe = handle.timeline.subscribe((update) => {
        const event = (update as { event?: { type?: string; item?: { type?: string; status?: string } } })?.event;
        if (event?.type !== "timeline" || !(event.item?.type === "todo" || (event.item?.type === "tool_call" && event.item.status === "failed"))) return;
        timer ??= setTimeout(() => { timer = null; const mine = ++generation.current; void client.rpc(briefRebuild, { agentId }).then((next) => { if (mine === generation.current) setView(next); }, () => undefined); }, 3000);
      });
      return () => { if (timer) clearTimeout(timer); unsubscribe(); };
    }, [agentId]);
    useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
    // Reading an open pull request also asks for its stage again, so an open panel follows it to its merge.
    const openPrs = !!view?.brief?.prs.some((pr) => !pr.status || stillOpen(pr.status));
    useEffect(() => { if (!openPrs) return; const timer = setInterval(() => void load(), PR_REFRESH_MS); return () => clearInterval(timer); }, [openPrs, load]);
    // The tab's count: things that need the person here (prompts, questions, members waiting on them).
    const asks = activitiesCount(view);
    const setTitle = tab?.setTitle;
    useEffect(() => { setTitle?.(asks ? `Activities · ${asks}` : null); }, [asks, setTitle]);

    const act = async (key: string, run: () => Promise<unknown>, done?: string) => {
      if (busy) return;
      setBusy(key);
      try { await run(); if (done) toast.show(done); await load(); }
      catch (cause) { toast.error(cause instanceof Error ? cause.message : String(cause)); }
      finally { setBusy(null); }
    };
    const send = (text: string) => act(`send:${text}`, () => client.paseo.agents.ref(agentId).send(text), "Sent to the chat");
    const dismiss = (itemId: string) => act(`dismiss:${itemId}`, () => client.rpc(briefDismiss, { agentId, itemId }));

    if (error && !view) return <View style={{ padding: t.inset, gap: t.space.sm }}><Text accessibilityRole="alert" style={t.text.danger}>Activities could not load: {error}</Text><Button t={t} label="Try again" onPress={() => void load()} /></View>;
    if (!view) return <View style={{ padding: t.inset }}><Text style={t.text.meta}>Loading…</Text></View>;
    const brief = view.brief;
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: t.inset, gap: t.space.lg }}>
        <Header t={t} brief={brief} now={now} onRebuild={() => act("rebuild", () => client.rpc(briefRebuild, { agentId, fresh: true }), "Rebuilt from the chat")} busy={busy === "rebuild"} />
        {swarm && swarm.status !== "discarded" ? <SwarmBlock t={t} swarm={swarm} ownWorktrees={ownWorktrees} setOwnWorktrees={setOwnWorktrees} busy={busy}
          onStart={() => act("swarm:start", () => client.rpc(swarmStart, { leadId: agentId, ownWorktrees }), "Swarm started")}
          onDiscard={() => act("swarm:discard", () => client.rpc(swarmDiscard, { leadId: agentId }), "Split discarded")}
          onFinish={() => act("swarm:finish", () => client.rpc(swarmFinish, { leadId: agentId }), "Sent what has come in")}
          openAgent={navigation ? (id) => navigation.openAgent({ agentId: id }) : undefined} /> : null}
        {brief ? <BriefBlocks t={t} brief={brief} helper={view.helper} busy={busy} send={send} dismiss={dismiss} now={now} copy={(text) => void copyText(text).then(() => toast.show("Copied"), (cause: unknown) => toast.error(String(cause)))} /> : null}
        {view.members.length ? <Members t={t} members={view.members} openAgent={navigation ? (id) => navigation.openAgent({ agentId: id }) : undefined} /> : null}
        <CleanUp t={t} client={client} view={view} hostId={host.id} workspaceId={workspaceId} busy={busy} act={act} keep={(file) => void dismiss(file.id)} trash={(file) => void act(`trash:${file.id}`, () => client.rpc(briefTrashFile, { agentId, itemId: file.id }), `Moved ${file.name} to the Trash`)} />
      </ScrollView>
    );
  }
  return function ActivitiesPanel(props: PluginAgentPanelProps) {
    return <Body key={props.params.agentId} agentId={props.params.agentId} theme={props.theme} layout={props.layout} navigation={props.navigation} tab={props.tab} workspaceId={props.workspaceId} host={props.host} />;
  };
}

// Activities in the right sidebar: one per workspace, showing the chat in focus (see activitiesChat).
export function createActivitiesSidebar(client: PluginClientContext) {
  const Panel = createActivitiesPanel(client);
  return function ActivitiesSidebar(props: PluginWorkspacePanelProps) {
    const last = useRef<string | null>(null);
    const agentId = useWorkspaceLayout(props.workspaceId, (state) => activitiesChat(state, last.current));
    last.current = agentId;
    const t = useTokens(props.theme, props.layout.compact);
    if (!agentId) return <View style={{ padding: t.inset }}><Text style={t.text.meta}>Open a chat in this workspace to see its Activities here.</Text></View>;
    return <Panel {...(props as unknown as PluginAgentPanelProps)} params={{ agentId }} agentId={agentId} context="agent" />;
  };
}

// The chat's state and since when, its name, and (from the helper) what it is for. The first message is not shown as
// the goal: it is often an answer ("1-a, 2-b"), and Started from below holds it.
function Header({ t, brief, now, onRebuild, busy }: { t: Tokens; brief: Brief | null; now: Date; onRebuild(): void; busy: boolean }) {
  const state = brief?.state ?? "idle";
  const since = brief?.stateSince ? ago(brief.stateSince, now) : null;
  const pills = brief ? briefPills(brief) : [];
  return (
    <View style={{ gap: t.space.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stateColor(t, state) }} />
        <Text style={[t.text.heading, { color: stateColor(t, state) }]}>{STATE_LABEL[state]}</Text>
        <View style={{ flex: 1 }} />
        <IconButton t={t} size="sm" icon="RefreshCw" label={busy ? "Rebuilding" : "Rebuild from the chat"} disabled={busy} onPress={onRebuild} />
      </View>
      {brief?.title ? <Text selectable numberOfLines={2} style={[t.text.heading, { fontWeight: "500" }]}>{brief.title}</Text> : null}
      {brief?.goal?.source === "model" ? <Text selectable style={t.text.meta}>{brief.goal.text}</Text> : null}
      {since ? <Text style={t.text.meta}>{since}</Text> : null}
      {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs, paddingTop: t.space.xs }}>{pills.map((pill) => <Tag key={pill.key} t={t} label={pill.text} color={pill.tone === "muted" ? undefined : toneColor(t, pill.tone)} />)}</View> : null}
      {!brief ? <Text style={t.text.meta}>No messages yet. This fills in after the first turn.</Text> : null}
    </View>
  );
}

// A one-line header that opens to show more, for blocks most people read rarely.
function Fold({ t, title, summary, children }: { t: Tokens; title: string; summary?: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: t.space.sm }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${open ? "Hide" : "Show"} ${title}`} onPress={() => setOpen(!open)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: t.space.sm, minHeight: t.compact ? 44 : 28, opacity: pressed ? 0.7 : 1 })}>
        <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={t.c.foregroundMuted} />
        <Text style={t.text.heading}>{title}</Text>
        {summary ? <Text numberOfLines={1} style={[t.text.meta, { flex: 1 }]}>{summary}</Text> : null}
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const toneColor = (t: Tokens, tone: BriefPill["tone"]) => tone === "success" ? t.c.statusSuccess : tone === "warning" ? t.c.statusWarning : tone === "danger" ? t.c.statusDanger : t.c.foregroundMuted;

const exitText = (exitCode: number | null) => (exitCode === null ? "failed" : `exit ${exitCode}`);

function FailedCommand({ t, failed, now, busy, send, dismiss, copy }: { t: Tokens; failed: Brief["failed"][number]; now: Date; busy: string | null; send(text: string): void; dismiss(id: string): void; copy(text: string): void }) {
  const when = ago(failed.at, now);
  return (
    <View style={{ gap: t.space.xs }}>
      <Row t={t}>
        <Icon name="CircleX" size={14} color={t.c.statusDanger} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text selectable numberOfLines={3} style={[t.text.body, { fontFamily: "monospace" }]}>{failed.command}</Text>
          {failed.note ? <Text selectable numberOfLines={2} style={t.text.meta}>{failed.note}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}><Text style={t.text.meta}>{exitText(failed.exitCode)}</Text>{when ? <Text style={t.text.meta}>{when}</Text> : null}</View>
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
        <Button t={t} size="sm" label="Ask the agent to fix" disabled={!!busy} onPress={() => send(`This command failed${failed.exitCode === null ? "" : ` with exit ${failed.exitCode}`}: \`${failed.command}\`. Find out why and fix it.`)} />
        <Button t={t} size="sm" variant="ghost" icon="Copy" label="Copy command" onPress={() => copy(failed.command)} />
        <Button t={t} size="sm" variant="ghost" label="Dismiss" disabled={!!busy} onPress={() => dismiss(failed.id)} />
      </View>
    </View>
  );
}

// How far a pull request is: one bar and its words per stage.
function PrStages({ t, stages }: { t: Tokens; stages: readonly PrStage[] }) {
  const color = (state: PrStage["state"]) => state === "done" ? t.c.statusSuccess : state === "current" ? t.c.statusWarning : state === "failed" ? t.c.statusDanger : t.c.surface2;
  return (
    <View style={{ flexDirection: "row", gap: t.space.xs, paddingBottom: 4 }}>
      {stages.map((stage) => (
        <View key={stage.key} style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: color(stage.state) }} />
          <Text style={[t.text.meta, stage.state !== "next" && { color: t.c.foreground }]}>{stage.label}</Text>
        </View>
      ))}
    </View>
  );
}

const stagesOf = (status: PrStatus | null) => (status ? prStages(status) : []);

const EVIDENCE: Record<Brief["evidence"][number]["kind"], { label: string; icon: string }> = {
  dashboard: { label: "Dashboard", icon: "ChartLine" }, logs: { label: "Logs", icon: "ScrollText" }, trace: { label: "Trace", icon: "Activity" },
  issue: { label: "Issue", icon: "CircleDot" }, run: { label: "Run", icon: "CirclePlay" }, other: { label: "Link", icon: "Link" },
};

function BriefBlocks({ t, brief, helper, busy, send, dismiss, copy, now }: { t: Tokens; brief: Brief; helper: boolean; busy: string | null; send(text: string): void; dismiss(id: string): void; copy(text: string): void; now: Date }) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const asks = brief.permissions.length + brief.questions.length;
  // A failure sits under the step it happened in; one whose step is not known, or gone, is listed on its own.
  const ofStep = brief.failed.flatMap((failed) => (failed.stepIndex !== null && failed.stepIndex < brief.steps.length ? [{ failed, index: failed.stepIndex }] : []));
  const loose = brief.failed.filter((failed) => !ofStep.some((entry) => entry.failed === failed));
  const failedCommand = (failed: Brief["failed"][number]) => <FailedCommand key={failed.id} t={t} failed={failed} now={now} busy={busy} send={send} dismiss={dismiss} copy={copy} />;
  return (
    <>
      {asks === 0 ? null : <Section t={t} title="Needs you" count={asks}>
        {brief.permissions.map((permission) => <Row key={permission.id} t={t}><Icon name="ShieldAlert" size={14} color={t.c.statusWarning} /><Text style={[t.text.body, { flex: 1 }]}>Permission: {permission.title}. Answer it in the chat.</Text></Row>)}
        {brief.questions.map((question) => (
          <View key={question.id} style={{ gap: t.space.xs, padding: t.space.sm, borderRadius: t.radius.row, borderWidth: 1, borderColor: t.c.border }}>
            <Text selectable style={t.text.body}>{question.text}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
              {question.answers.map((answer) => <Button key={answer} t={t} size="sm" label={answer} disabled={!!busy} accessibilityLabel={`Answer ${answer}`} onPress={() => send(answer)} />)}
              <Button t={t} size="sm" variant="ghost" label="Dismiss" disabled={!!busy} onPress={() => dismiss(question.id)} />
            </View>
          </View>
        ))}
      </Section>}
      {brief.steps.length ? (
        <Section t={t} title={`Steps · ${brief.steps.filter((step) => step.status === "completed").length} of ${brief.steps.length} done`}>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: brief.steps.length, now: brief.steps.filter((step) => step.status === "completed").length }} style={{ height: 4, borderRadius: 2, backgroundColor: t.c.surface2, overflow: "hidden" }}>
            <View style={{ height: 4, width: `${(100 * brief.steps.filter((step) => step.status === "completed").length) / brief.steps.length}%`, backgroundColor: t.c.statusSuccess }} />
          </View>
          {shownSteps(brief.steps, stepsOpen, ofStep.map((entry) => entry.index)).map(({ step, index }) => (
            <View key={`${index}:${step.text}`} style={{ gap: t.space.xs }}>
            <Row t={t}>
              <Icon name={step.status === "completed" ? "CircleCheck" : step.status === "in_progress" ? "CircleDot" : "Circle"} size={14} color={step.status === "completed" ? t.c.statusSuccess : step.status === "in_progress" ? t.c.accent : t.c.foregroundMuted} />
              <Text style={[t.text.body, { flex: 1 }, step.status === "completed" && { color: t.c.foregroundMuted }]}>{step.text}{step.status === "in_progress" ? " (running)" : ""}</Text>
            </Row>
            {ofStep.some((entry) => entry.index === index) ? <View style={{ gap: t.space.sm, paddingLeft: t.space.lg, paddingBottom: t.space.xs }}>{ofStep.filter((entry) => entry.index === index).map((entry) => failedCommand(entry.failed))}</View> : null}
            </View>
          ))}
          {brief.steps.length > STEPS_SHOWN ? <View style={{ flexDirection: "row" }}><Button t={t} size="sm" variant="ghost" icon={stepsOpen ? "ChevronUp" : "ChevronDown"} label={stepsOpen ? "Show fewer steps" : `Show all ${brief.steps.length} steps`} onPress={() => setStepsOpen(!stepsOpen)} /></View> : null}
        </Section>
      ) : null}
      {brief.prs.length ? (
        <Section t={t} title="Pull requests" count={brief.prs.length}>
          {brief.prs.map((pr) => {
            const stages = stagesOf(pr.status);
            return (
              <Pressable key={pr.url} accessibilityRole="button" accessibilityLabel={`Open ${pr.repo} pull request ${pr.number}${stages.length ? `: ${stages.map((stage) => stage.label).join(", ")}` : ""}`} onPress={() => void openExternalUrl(pr.url)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, borderRadius: t.radius.control })}>
                <Row t={t}><Icon name="GitPullRequest" size={14} color={t.c.accent} /><Text numberOfLines={1} style={[t.text.body, { flex: 1, color: t.c.accent }]}>{pr.repo.split("/")[1]} #{pr.number}</Text><Text style={t.text.meta}>{ago(pr.at, now) ?? ""}</Text></Row>
                {stages.length ? <PrStages t={t} stages={stages} /> : null}
              </Pressable>
            );
          })}
        </Section>
      ) : null}
      {loose.length ? <Section t={t} title="Failed commands" count={loose.length}>{loose.map(failedCommand)}</Section> : null}
      {brief.evidence.length ? (
        <Section t={t} title="Evidence" count={brief.evidence.length}>
          {brief.evidence.map((link) => (
            <Row key={link.id} t={t} onPress={() => void openExternalUrl(link.url)} label={`Open ${link.label}`}>
              <Icon name={EVIDENCE[link.kind].icon} size={14} color={t.c.accent} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={[t.text.body, { color: t.c.accent }]}>{link.label}</Text>
                <Text style={t.text.meta}>{[EVIDENCE[link.kind].label, ago(link.at, now)].filter(Boolean).join(" · ")}</Text>
              </View>
              <Icon name="ExternalLink" size={14} color={t.c.foregroundMuted} />
            </Row>
          ))}
        </Section>
      ) : null}
      {brief.paste.length ? (
        <Section t={t} title="Ready to paste" count={brief.paste.length}>
          {brief.paste.map((item) => (
            <View key={item.id} style={{ gap: t.space.xs, padding: t.space.sm, borderRadius: t.radius.row, backgroundColor: t.c.surface1 }}>
              <Text style={t.text.label}>{item.label}</Text>
              <Text selectable numberOfLines={6} style={t.text.body}>{item.text}</Text>
              <View style={{ flexDirection: "row", gap: t.space.xs }}><Button t={t} size="sm" icon="Copy" label="Copy" onPress={() => copy(item.text)} /><Button t={t} size="sm" variant="ghost" label="Dismiss" disabled={!!busy} onPress={() => dismiss(item.id)} /></View>
            </View>
          ))}
        </Section>
      ) : null}
      {brief.activity.length ? (
        <Fold t={t} title={`Recent turns · ${brief.activity.length}`} summary={ago(brief.activity[0]?.at ?? null, now)}>
          {brief.activity.map((turn, index) => (
            <Row key={`${turn.turnId ?? index}`} t={t}>
              <Text style={[t.text.meta, { width: 64 }]}>{ago(turn.at, now) ?? ""}</Text>
              <Text numberOfLines={2} style={[t.text.body, { flex: 1 }, turn.outcome !== "completed" && { color: t.c.statusDanger }]}>{turn.outcome === "completed" ? "" : `${turn.outcome === "failed" ? "Failed" : "Stopped"}: `}{turn.text || "(no reply)"}</Text>
            </Row>
          ))}
        </Fold>
      ) : null}
      {brief.source ? (
        <Fold t={t} title="Started from" summary={`${brief.source.link ? "a link" : "your prompt"}${brief.source.at ? ` · ${ago(brief.source.at, now)}` : ""}`}>
          <Text selectable numberOfLines={6} style={t.text.body}>{brief.source.text}</Text>
          {brief.source.link ? <Text selectable style={t.text.meta}>{brief.source.link}</Text> : null}
        </Fold>
      ) : null}
    </>
  );
}

function Members({ t, members, openAgent }: { t: Tokens; members: readonly Member[]; openAgent?: (id: string) => void }) {
  return (
    <Section t={t} title="Members" count={members.length}>
      {members.map((member) => (
        <Row key={member.agentId} t={t} onPress={openAgent ? () => openAgent(member.agentId) : undefined} label={`Open ${member.title ?? "member"}`}>
          <View style={{ width: 8, height: 8, marginTop: 6, borderRadius: 4, backgroundColor: stateColor(t, member.state) }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={t.text.body}>{member.title ?? "Untitled agent"}</Text>
            <Text numberOfLines={1} style={t.text.meta}>{STATE_LABEL[member.state]}{member.needsYou ? ` · ${member.needsYou} need${member.needsYou === 1 ? "s" : ""} you` : ""}{member.goal ? ` · ${member.goal}` : ""}</Text>
          </View>
        </Row>
      ))}
    </Section>
  );
}

function SwarmBlock({ t, swarm, ownWorktrees, setOwnWorktrees, busy, onStart, onDiscard, onFinish, openAgent }: { t: Tokens; swarm: Swarm; ownWorktrees: boolean; setOwnWorktrees(value: boolean): void; busy: string | null; onStart(): void; onDiscard(): void; onFinish(): void; openAgent?: (id: string) => void }) {
  const clash = overlaps(swarm.parts);
  if (swarm.status === "running" || swarm.status === "stopped") {
    const reported = swarm.members.filter((member) => member.result !== null).length;
    const state = (member: Swarm["members"][number]) => (member.result !== null ? "Reported" : member.gone ? "Archived" : member.latest ? "Needs a look" : "Working");
    return (
      <Section t={t} title="Swarm">
        <Text style={t.text.body}>{swarm.summary}</Text>
        <Text style={t.text.meta}>{swarm.resultsSentAt ? "Results were sent to this chat." : `${reported} of ${swarm.members.length} parts reported. Results go to this chat when all have.`}</Text>
        {swarm.error ? <Text accessibilityRole="alert" style={t.text.danger}>{swarm.error}</Text> : null}
        {swarm.members.map((member) => <Row key={member.agentId} t={t} onPress={openAgent ? () => openAgent(member.agentId) : undefined} label={`Open ${member.title}`}><Icon name={member.result !== null ? "CircleCheck" : member.latest || member.gone ? "CircleAlert" : "CircleDot"} size={14} color={member.result !== null ? t.c.statusSuccess : member.latest || member.gone ? t.c.statusWarning : t.c.accent} /><Text style={[t.text.body, { flex: 1 }]}>{member.title}</Text><Text style={t.text.meta}>{state(member)}</Text></Row>)}
        {!swarm.resultsSentAt ? <View style={{ flexDirection: "row" }}><Button t={t} size="sm" variant="secondary" label={busy === "swarm:finish" ? "Sending…" : "Finish now"} disabled={!!busy} accessibilityLabel="Finish now: send the parts that reported, and stop waiting for the rest" onPress={onFinish} /></View> : null}
      </Section>
    );
  }
  return (
    <View style={{ gap: t.space.md, padding: t.space.md, borderRadius: t.radius.card, borderWidth: 1, borderColor: t.c.accent }}>
      <Text accessibilityRole="header" style={t.text.heading}>Proposed swarm · {swarm.parts.length} agents</Text>
      <Text style={t.text.body}>{swarm.summary}</Text>
      <Text style={t.text.meta}>Nothing starts until you press Start. Each part runs as its own agent on {swarm.model ?? "this chat's model"}{swarm.mode ? ` in ${swarm.mode} mode` : ""}, all at once on your provider quota: {swarm.parts.length} full agent sessions, about {swarm.parts.length} times one chat's tokens, plus a turn here to combine them.</Text>
      {swarm.mode && /bypass|full|yolo|never/i.test(swarm.mode) ? <Text accessibilityRole="alert" style={{ color: t.c.statusWarning, fontSize: t.text.meta.fontSize }}>This chat's mode ({swarm.mode}) runs tools without asking, so every part will too.</Text> : null}
      {swarm.parts.map((part, index) => (
        <View key={`${index}:${part.title}`} style={{ gap: 2 }}>
          <Text style={t.text.body}>{index + 1}. {part.title}</Text>
          <Text style={t.text.meta}>{part.goal}</Text>
          <Text style={t.text.meta}>Files: {part.files.length ? part.files.join(", ") : "not named"} · Done when: {part.done}</Text>
        </View>
      ))}
      {clash.length ? <Text accessibilityRole="alert" style={{ color: t.c.statusWarning, fontSize: t.text.meta.fontSize }}>Overlap: {clash.map((entry) => `${entry.file} is in ${entry.parts.join(" and ")}`).join("; ")}. Two agents editing one file can undo each other's work.</Text> : null}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ownWorktrees }} onPress={() => setOwnWorktrees(!ownWorktrees)} style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm, minHeight: t.compact ? 44 : 28 }}>
        <Icon name={ownWorktrees ? "SquareCheck" : "Square"} size={16} color={ownWorktrees ? t.c.accent : t.c.foregroundMuted} />
        <Text style={[t.text.body, { flex: 1 }]}>Give each agent its own worktree (a separate copy of the code on its own branch)</Text>
      </Pressable>
      {ownWorktrees ? <Text style={t.text.meta}>Each worktree branches from the repository's default branch, so it does not have this chat's uncommitted changes. Commit or push them first if the parts need them.</Text> : null}
      <View style={{ flexDirection: "row", gap: t.space.sm, flexWrap: "wrap" }}>
        <Button t={t} variant="primary" label={busy === "swarm:start" ? "Starting…" : `Start ${swarm.parts.length} agents`} disabled={!!busy} onPress={onStart} />
        <Button t={t} variant="ghost" label="Discard" disabled={!!busy} onPress={onDiscard} />
      </View>
    </View>
  );
}
