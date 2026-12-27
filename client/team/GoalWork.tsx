import { useCallback, useEffect, useState } from "react";
import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { GoalSnapshot, goalSummary, stopGoal, resumeGoal } from "../../shared/team/goal";
import { Button, useTokens } from "../ui/kit";

export function GoalWorkView({ goal, error, theme, compact = false }: { goal: GoalSnapshot | null; error?: string; theme: PluginTheme; compact?: boolean }) {
  const t = useTokens(theme, compact);
  if (error) return <View style={{ padding: 16 }}><Text accessibilityRole="alert" style={t.text.danger}>Goal status unknown: {error}. No success or absence is inferred.</Text></View>;
  if (!goal) return <View style={{ padding: 16 }}><Text style={t.text.meta}>No goal-driven run. Start one with /morphise-goal in an existing idle chat.</Text></View>;
  const accepted = goal.tasks.filter(task => task.state === "accepted").length;
  const status = goal.stopped ? "Stopped" : goal.accepted ? "Goal accepted" : goal.tasks.some(task => ["blocked", "unknown", "paused"].includes(task.state)) ? "Blocked outcomes; independent work can continue" : "Working toward goal";
  return <View testID="morphise-goal-work" style={{ padding: 16, gap: 16 }}>
    <View style={{ gap: 6 }}><Text style={t.text.heading}>{goal.goal}</Text><Text testID="goal-work-status" style={t.text.body}>{status}</Text><Text style={t.text.meta}>{accepted} of {goal.tasks.length} tasks accepted. Turn completion is not goal completion.</Text><Text style={t.text.body}>Acceptance: {goal.criteria}</Text></View>
    {goal.paused.length ? <Text style={t.text.body}>Paused by interruption: {goal.paused.join(", ")}. Use Resume only when authorized to continue.</Text> : null}
    {goal.nudges >= 3 && !goal.accepted ? <Text style={t.text.body}>Automatic continuation limit reached without a recorded transition. Inspect the unresolved outcome before resuming.</Text> : null}
    {goal.notice?.state === "unknown" ? <Text style={t.text.body}>Coordinator notification delivery is unconfirmed. Existing work is preserved; do not start duplicate work.</Text> : null}
    {[...goal.tasks.filter(task => task.state !== "accepted"), ...goal.tasks.filter(task => task.state === "accepted")].map(task => <View key={task.id} testID={`goal-task-${task.id}`} style={{ gap: 6, borderTopWidth: 1, borderColor: t.c.border, paddingTop: 12 }}>
      <Text style={t.text.body}>{task.title} · {task.state}</Text>
      <Text style={t.text.meta}>Owner: {task.actor} · attempt {task.attempt.number} of 3</Text>
      <Text style={t.text.body}>{task.criteria}</Text>
      {task.reason ? <Text style={t.text.body}>Next action / blocker: {task.reason}</Text> : null}
      {task.attempt.result ? <Text selectable style={t.text.body}>Result: {task.attempt.result}</Text> : null}
      {task.attempt.evidence ? <Text selectable style={t.text.meta}>Evidence: {task.attempt.evidence}</Text> : null}
      {task.acceptance ? <Text selectable style={t.text.meta}>Checked: {task.acceptance}</Text> : null}
    </View>)}
    {goal.evidence ? <Text selectable style={t.text.body}>Goal evidence: {goal.evidence}</Text> : null}
    <Text style={t.text.meta}>Source acceptance does not imply release or installation. Verify those outcomes only when this goal requires them. History and worker transcripts remain in their chats.</Text>
  </View>;
}

export function GoalWorkPanel(props: PluginAgentPanelProps) {
  const agentId = props.params?.agentId ?? props.agentId;
  const read = useRpc(goalSummary), stop = useRpc(stopGoal), resume = useRpc(resumeGoal);
  const [state, setState] = useState<Awaited<ReturnType<typeof read>> | null>(null), [error, setError] = useState("");
  const load = useCallback(async () => {
    try { const next = await read({ agentId }); setState(next); setError(next.error); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }, [agentId, read]);
  useEffect(() => {
    let current = true;
    setState(null); setError("");
    const refresh = async () => {
      try { const next = await read({ agentId }); if (current) { setState(next); setError(next.error); } }
      catch (cause) { if (current) setError(cause instanceof Error ? cause.message : String(cause)); }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 3000);
    return () => { current = false; clearInterval(timer); };
  }, [agentId, read]);
  const t = useTokens(props.theme, props.layout.compact);
  const act = async (action: "stop" | "resume") => { try { await (action === "stop" ? stop : resume)({ agentId }); await load(); } catch (cause) { setError(String(cause)); } };
  return <ScrollView style={{ backgroundColor: t.c.surface0 }}>
    <GoalWorkView goal={state?.goal ?? null} error={error} theme={props.theme} compact={props.layout.compact} />
    <View style={{ padding: 16, gap: 8 }}><Button t={t} label="Refresh goal" onPress={() => void load()} />{state?.goal && !state.goal.accepted ? <><Button t={t} label="Stop goal and archive its workers" onPress={() => void act("stop")} />{error || state.goal.stopped || state.goal.paused.length ? <Button t={t} label="Resume goal (restore tools and reconcile, not replay)" onPress={() => void act("resume")} /> : null}</> : null}</View>
  </ScrollView>;
}

