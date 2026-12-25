// The Activities pill above each chat's message box: Paseo's "+" tab menu lists only workspace panels, so this is how a
// chat's Activities tab opens. Its label counts what needs you there.
import { type PluginClientContext, type PluginComposerPillItemProps, useSubscription } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useState } from "react";
import { ACTIVITIES_PANEL_ID, briefChanges, briefRead, type BriefView } from "../shared/chat-brief";

export function activitiesCount(view: BriefView | null): number {
  if (!view) return 0;
  return (view.brief ? view.brief.permissions.length + view.brief.questions.length : 0) + view.members.reduce((sum, member) => sum + member.needsYou, 0);
}

export function createActivitiesPill(client: PluginClientContext) {
  return function ActivitiesPill({ workspaceId, agentId }: PluginComposerPillItemProps) {
    const [view, setView] = useState<BriefView | null>(null);
    const load = useCallback(() => { void client.rpc(briefRead, { agentId }).then(setView, () => undefined); }, [agentId]);
    useEffect(load, [load]);
    useSubscription(briefChanges, { agentId }, load);
    const count = activitiesCount(view);
    const label = count ? `Activities · ${count}` : "Activities";
    return <ComposerPill icon="Activity" label={label} title={count ? `${count} thing${count === 1 ? "" : "s"} in this chat need you; open Activities` : "Open this chat's Activities"} onPress={() => client.openPanel(ACTIVITIES_PANEL_ID, { workspaceId, agentId })} />;
  };
}
