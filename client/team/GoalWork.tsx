import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { GOAL_KEY, GOAL_MEMBER_KEY, type GoalSnapshot, type GoalTask, goalSummary, stopGoal, resumeGoal } from "../../shared/team/goal";
import { Button, Icon, type Tokens, useTokens } from "../ui/kit";

function Disclosure({ t, label, children }: { t: Tokens; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: t.space.sm, minWidth: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(value => !value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => ({ minHeight: t.row, flexDirection: "row", alignItems: "center", gap: t.space.sm, padding: t.space.sm, borderRadius: t.radius.control, borderWidth: 1, borderColor: focused ? t.c.accent : t.c.border, backgroundColor: pressed ? t.c.surface2 : t.c.surface1 })}>
      <Icon name={open ? "ChevronUp" : "ChevronDown"} size={16} color={t.c.foreground} />
      <Text style={[t.text.body, { flex: 1, minWidth: 0 }]}>{label}</Text>
    </Pressable>
    {open ? children : null}
  </View>;
}

function Attempt({ t, attempt }: { t: Tokens; attempt: GoalTask["attempt"] }) {
  return <View style={{ gap: t.space.xs }}>
    <Text selectable style={t.text.meta}>Attempt {attempt.number} of 3 · {attempt.actor} · delivery {attempt.delivery}</Text>
    <Text selectable style={t.text.body}>Result: {attempt.result || "No result recorded."}</Text>
    <Text selectable style={t.text.body}>Evidence: {attempt.evidence || "No evidence recorded."}</Text>
    <Text selectable style={t.text.meta}>Claimed: {attempt.claimed ? "yes" : "no"} · turn {attempt.turnEnded ? "ended" : "not ended"}</Text>
    <Text selectable style={t.text.meta}>Attempt ID: {attempt.id} · message: {attempt.messageId} · turn: {attempt.turnId ?? "not recorded"}</Text>
  </View>;
}

function TaskRow({ t, task }: { t: Tokens; task: GoalTask }) {
  const needsAttention = ["blocked", "unknown", "paused"].includes(task.state);
  return <View testID={`goal-task-${task.id}`} style={{ gap: t.space.sm, minWidth: 0, borderTopWidth: 1, borderColor: t.c.border, paddingTop: t.space.md }}>
    <Text style={t.text.heading}>{task.title}</Text>
    <Text style={[t.text.body, { color: needsAttention ? t.c.statusWarning : t.c.foreground }]}>{task.state} · {task.actor}</Text>
    {task.state !== "accepted" && task.reason ? <Text selectable style={t.text.body}>{needsAttention ? "Blocker" : "Update"}: {task.reason}</Text> : null}
    <Disclosure t={t} label={`Task details: ${task.title}`}>
      <Text selectable style={t.text.body}>Criteria: {task.criteria}</Text>
      <Attempt t={t} attempt={task.attempt} />
      <Text selectable style={t.text.body}>Check: {task.acceptance || "Not yet accepted."}</Text>
      {task.dependencies.length ? <Text selectable style={t.text.meta}>Depends on: {task.dependencies.join(", ")}</Text> : null}
      {task.resources.length ? <Text selectable style={t.text.meta}>Resources: {task.resources.join(", ")}</Text> : null}
      {task.history.length ? <Disclosure t={t} label={`Previous attempts (${task.history.length})`}>
        {task.history.map(attempt => <Attempt key={attempt.id} t={t} attempt={attempt} />)}
      </Disclosure> : null}
    </Disclosure>
  </View>;
}

const priority: Record<GoalTask["state"], number> = { blocked: 0, unknown: 1, paused: 2, submitted: 3, running: 4, queued: 5, accepted: 6 };

export function GoalWorkView({ goal, error, loading = false, theme, compact = false }: { goal: GoalSnapshot | null; error?: string; loading?: boolean; theme: PluginTheme; compact?: boolean }) {
  const t = useTokens(theme, compact);
  if (error) return <View style={{ padding: t.inset }}><Text accessibilityRole="alert" style={t.text.danger}>Goal status unknown: {error}. Refresh to check the current state.</Text></View>;
  if (loading) return <View style={{ padding: t.inset }}><Text accessibilityLiveRegion="polite" style={t.text.body}>Loading goal work…</Text></View>;
  if (!goal) return <View style={{ padding: t.inset }}><Text style={t.text.body}>No swarm work yet. Start with /morphise-swarm and the outcome you want. New swarms track verified outcomes automatically.</Text></View>;
  const accepted = goal.tasks.filter(task => task.state === "accepted");
  const unresolved = goal.tasks.filter(task => task.state !== "accepted").sort((a, b) => priority[a.state] - priority[b.state]);
  const first = unresolved[0];
  let status = "In progress";
  let nextAction = first ? `${first.actor} is responsible for reporting on ${first.title}.` : "Coordinator: check the goal criteria and record completion evidence.";
  if (first?.state === "submitted") nextAction = `Coordinator: check ${first.title} against its criteria and accept or return it for correction.`;
  if (first && priority[first.state] <= priority.paused) {
    status = "Needs attention";
    nextAction = first.reason || `Coordinator: investigate and resolve the ${first.state} task: ${first.title}.`;
  }
  if (goal.notice?.state === "unknown") {
    status = "Needs attention";
    nextAction = "Coordinator: confirm notification delivery before starting duplicate work.";
  }
  if (goal.nudges >= 3) {
    status = "Needs attention";
    nextAction = "Inspect the unresolved outcome before resuming: automatic continuation reached its limit.";
  }
  if (goal.paused.length) {
    status = "Paused";
    nextAction = "Resume the goal when authorized to reconcile interrupted work without replaying it.";
  }
  if (goal.accepted) {
    status = "Goal accepted";
    nextAction = "Review the goal evidence. Verify release or installation separately if required.";
  }
  if (goal.stopped) {
    status = "Stopped";
    nextAction = "Resume the goal when authorized to restore tools and reconcile existing work.";
  }
  return <View testID="morphise-goal-work" style={{ padding: t.inset, gap: t.space.xl, minWidth: 0 }}>
    <View style={{ gap: t.space.sm }}>
      <Text accessibilityRole="header" style={t.text.title}>{goal.goal}</Text>
      <Text testID="goal-work-status" accessibilityLiveRegion="polite" style={t.text.heading}>{status}</Text>
      <Text style={t.text.body}>{accepted.length} of {goal.tasks.length} tasks accepted</Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Accepted tasks" accessibilityValue={{ min: 0, max: goal.tasks.length || 1, now: accepted.length, text: `${accepted.length} of ${goal.tasks.length} tasks accepted` }} style={{ height: t.space.xs, borderRadius: t.radius.control, backgroundColor: t.c.surface2, overflow: "hidden" }}>
        <View style={{ height: "100%", width: `${goal.tasks.length ? accepted.length / goal.tasks.length * 100 : 0}%`, backgroundColor: t.c.accent }} />
      </View>
      <Text selectable style={t.text.body}>Acceptance: {goal.criteria}</Text>
    </View>
    <View testID="goal-next-action" style={{ gap: t.space.xs }}><Text style={t.text.heading}>Next action</Text><Text selectable style={t.text.body}>{nextAction}</Text></View>
    <View style={{ gap: t.space.lg }}>
      {unresolved.length ? <Text accessibilityRole="header" style={t.text.heading}>Open tasks ({unresolved.length})</Text> : null}
      {unresolved.map(task => <TaskRow key={task.id} t={t} task={task} />)}
      {!goal.tasks.length ? <Text style={t.text.body}>The coordinator is planning or checking the goal inline. Delegated tasks appear here when useful.</Text> : null}
      {accepted.length ? <Disclosure key="accepted" t={t} label={`Accepted tasks (${accepted.length})`}>
        {accepted.map(task => <TaskRow key={task.id} t={t} task={task} />)}
      </Disclosure> : null}
    </View>
    {goal.evidence ? <Text selectable style={t.text.body}>Goal evidence: {goal.evidence}</Text> : null}
    <Text style={t.text.meta}>Accepted work covers its task criteria only. Release and installation need their own evidence.</Text>
  </View>;
}

export function GoalWorkPanel(props: PluginAgentPanelProps & { coordinator?: boolean }) {
  const agentId = props.params?.agentId ?? props.agentId;
  return <GoalWorkPanelBody key={agentId} {...props} agentId={agentId} />;
}

function GoalWorkPanelBody(props: PluginAgentPanelProps & { coordinator?: boolean }) {
  const agentId = props.agentId;
  const metadata = useAgent(agentId, agent => ({ member: agent.metadata?.[GOAL_MEMBER_KEY], goal: agent.metadata?.[GOAL_KEY] }));
  const read = useRpc(goalSummary), stop = useRpc(stopGoal), resume = useRpc(resumeGoal);
  const [state, setState] = useState<Awaited<ReturnType<typeof read>> | null>(null), [error, setError] = useState("");
  const [busy, setBusy] = useState<"stop" | "resume" | null>(null);
  const action = useRef<"stop" | "resume" | null>(null);
  const sequence = useRef(0);
  const mounted = useRef(true);
  const reading = useRef(false);
  const load = useCallback(async () => {
    const request = ++sequence.current;
    reading.current = true;
    try {
      const next = await read({ agentId });
      if (mounted.current && request === sequence.current) { setState(next); setError(next.error || (next.status === "error" ? "The coordinator could not confirm goal status" : "")); }
    } catch (cause) {
      if (mounted.current && request === sequence.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally { if (request === sequence.current) reading.current = false; }
  }, [agentId, read]);
  useEffect(() => {
    mounted.current = true;
    void load();
    const timer = setInterval(() => { if (!action.current && !reading.current) void load(); }, 3000);
    return () => { mounted.current = false; sequence.current++; clearInterval(timer); };
  }, [load]);
  const t = useTokens(props.theme, props.layout.compact);
  // An incomplete enrollment has a recoverable snapshot before membership metadata is written.
  const incomplete = metadata !== null && metadata.member === undefined && metadata.goal === undefined && state?.status === "error" && state.goal !== null;
  const coordinator = props.coordinator ?? (metadata?.member === "coordinator" || incomplete);
  const act = async (next: "stop" | "resume") => {
    if (!coordinator || action.current) return;
    action.current = next;
    sequence.current++;
    reading.current = false;
    setBusy(next);
    try { await (next === "stop" ? stop : resume)({ agentId }); if (mounted.current) await load(); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { action.current = null; if (mounted.current) setBusy(null); }
  };
  const hasGoal = state?.goal !== null && state?.goal !== undefined;
  const canResume = coordinator && (Boolean(error) || Boolean(state?.goal?.stopped) || Boolean(state?.goal?.paused.length) || state?.goal?.nudges === 3);
  const canStop = coordinator && !error && hasGoal && !state?.goal?.accepted && !state?.goal?.stopped;
  return <ScrollView style={{ backgroundColor: t.c.surface0 }}>
    <GoalWorkView goal={state?.goal ?? null} loading={state === null && !error} error={error} theme={props.theme} compact={props.layout.compact} />
    <View style={{ padding: t.inset, gap: t.space.sm }}>
      {canResume ? <><Button t={t} label={busy === "resume" ? "Resuming…" : "Resume goal"} disabled={busy !== null} onPress={() => void act("resume")} style={{ minHeight: t.row }} /><Text style={t.text.meta}>Restore tools and reconcile existing work. Resume does not replay tasks.</Text></> : null}
      {canStop ? <><Button t={t} label={busy === "stop" ? "Stopping…" : "Stop goal"} disabled={busy !== null} onPress={() => void act("stop")} style={{ minHeight: t.row }} /><Text style={t.text.meta}>Stops the goal and archives its workers.</Text></> : null}
      {!coordinator && hasGoal ? <Text style={t.text.meta}>Goal controls are available in the coordinator chat.</Text> : null}
      <Button t={t} label="Refresh goal" disabled={busy !== null} onPress={() => void load()} style={{ minHeight: t.row }} />
    </View>
  </ScrollView>;
}
