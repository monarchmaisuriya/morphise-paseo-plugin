// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { type PluginAgentPanelProps, type PluginButtonIconProps, useRpc } from "@getpaseo/plugin/client";
import { ExternalLink, useToast } from "@getpaseo/plugin/client/ui";
import { Icon } from "../ui/kit";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { checkNowRpc, disableRpc, enableRpc, findPrRpc } from "../../shared/auto-fix/rpc";
import type { AutoFixState } from "./state";
import { checkSummary, errorMessage, statusHint, timeAgo } from "./format";

export function createAutoFixSurfaces(store: AutoFixState) {
  function PillIcon(props: PluginButtonIconProps) {
    const state = store.use(props.context === "agent" ? props.agentId : "");
    const icons = { idle: "Eye", watching: "Eye", queued: "Clock", fixing: "Wrench", paused: "CirclePause", done: "CircleCheck", error: "CircleAlert" };
    const tint = state?.status === "error" ? props.theme.colors.statusDanger : state?.status === "paused" ? props.theme.colors.statusWarning : props.color;
    return <Icon name={state?.enabled ? icons[state.status] : "Wrench"} size={props.size} color={tint} />;
  }
  function Panel({ theme, layout, params: { agentId } }: PluginAgentPanelProps) {
    const state = store.use(agentId);
    const toast = useToast();
    const enable = useRpc(enableRpc), disable = useRpc(disableRpc), checkNow = useRpc(checkNowRpc), findPr = useRpc(findPrRpc);
    const found = useQuery({ queryKey: ["autofix", "find-pr", agentId], queryFn: () => findPr({ agentId }), enabled: !state?.pr, refetchInterval: (query) => query.state.data ? false : 30000, retry: false });
    const pr = state?.pr ?? found.data ?? null;
    const toggle = useMutation({ mutationFn: (on: boolean) => on ? enable({ agentId }) : disable({ agentId }), onSuccess: (next) => store.put(next), onError: (error) => toast.error(errorMessage(error)) });
    const check = useMutation({ mutationFn: () => checkNow({ agentId }), onSuccess: (next) => { store.put(next); toast.show("Checked the pull request", { variant: next.lastError ? "error" : "success" }); }, onError: (error) => toast.error(errorMessage(error)) });
    const busy = toggle.isPending || check.isPending;
    const text = { color: theme.colors.foreground, fontSize: 13 };
    const muted = { color: theme.colors.foregroundMuted, fontSize: 12 };
    return (
      <ScrollView style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <View style={{ padding: layout.compact ? 16 : 24, gap: 12, maxWidth: 640 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <View style={{ flexShrink: 1 }}><Text style={{ ...text, fontSize: 16, fontWeight: "600" }}>Auto-fix</Text><Text style={muted}>Status: {statusHint(state)}</Text></View>
            {busy || found.isFetching ? <ActivityIndicator color={theme.colors.foregroundMuted} /> : null}
            {pr ? <Switch accessibilityLabel={state?.enabled ? "Turn Auto-fix off" : "Turn Auto-fix on"} accessibilityState={{ disabled: busy, busy }} value={state?.enabled ?? false} disabled={busy} onValueChange={(on) => toggle.mutate(on)} trackColor={{ false: theme.colors.surface2, true: theme.colors.accent }} thumbColor={theme.colors.surface0} /> : null}
          </View>
          <Text style={muted}>Opt in for this agent only. PR text and failed logs are sent to this agent's provider. Existing permissions and approvals still apply.</Text>
          {state?.statusDetail ? <Text style={state.status === "error" ? { ...text, color: theme.colors.statusDanger } : muted}>{state.statusDetail}</Text> : null}
          {state?.lastError ? <Text accessibilityRole="alert" style={{ ...text, color: theme.colors.statusDanger }}>Last error: {state.lastError}</Text> : null}
          {state?.status === "error" && !state.enabled ? <Pressable accessibilityRole="button" accessibilityLabel="Turn off Auto-fix and clear invalid saved state" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => toggle.mutate(false)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={text}>Turn off and clear saved state</Text></Pressable> : null}
          {pr ? (
            <View style={{ gap: 6 }}>
              <ExternalLink href={pr.url} accessibilityLabel={`Open pull request ${pr.number} on GitHub`}>{`${pr.owner}/${pr.repo} #${pr.number}`}</ExternalLink>
              <Text style={text}>Checks: {checkSummary(state?.lastSnapshot ?? null)}</Text>
              <Text style={text}>Review: {state?.lastSnapshot?.reviewDecision?.toLowerCase().replaceAll("_", " ") ?? "No review decision"}</Text>
              <Text style={text}>Merge: {state?.lastSnapshot?.mergeable.toLowerCase() ?? "Not checked yet"}</Text>
              <Text style={muted}>Last checked {timeAgo(state?.lastPolledAt ?? null)}</Text>
            </View>
          ) : found.error ? <Text accessibilityRole="alert" style={{ ...text, color: theme.colors.statusDanger }}>{errorMessage(found.error)}</Text> : <Text style={muted}>{found.isPending ? "Looking for this branch's pull request..." : "No pull request for this branch. Open one, or use /autofix with a GitHub PR URL."}</Text>}
          {state?.history.length ? <View style={{ gap: 6 }}><Text style={muted}>Recent activity</Text>{state.history.slice(-5).reverse().map((entry) => <Text key={`${entry.event.key}:${entry.action}:${entry.at}`} style={text}>{entry.action}: {entry.event.kind.replaceAll("_", " ")} ({timeAgo(entry.at)})</Text>)}</View> : null}
          {state?.enabled ? <Pressable accessibilityRole="button" accessibilityLabel="Check pull request now" accessibilityState={{ disabled: busy, busy: check.isPending }} disabled={busy} onPress={() => check.mutate()} style={{ minHeight: 44, justifyContent: "center", alignItems: "center", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface2 }}><Text style={text}>{check.isPending ? "Checking..." : "Check now"}</Text></Pressable> : null}
          {found.error && !state?.pr ? <Pressable accessibilityRole="button" accessibilityLabel="Retry finding pull request" onPress={() => void found.refetch()} style={{ minHeight: 44, justifyContent: "center" }}><Text style={text}>Try again</Text></Pressable> : null}
        </View>
      </ScrollView>
    );
  }
  return { PillIcon, Panel };
}
