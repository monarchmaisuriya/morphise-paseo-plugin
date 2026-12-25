// Ported from Project artifacts (wlecki/paseo-project-artifacts 2e577be, MIT, see NOTICE.md): index.client.tsx; changed by import paths, the settings screen id, and Activities in place of its own panel
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ArtifactSettingsScreen } from "./settings-screen";
import { artifactAttachmentSource } from "../../shared/project-artifacts/attach";

export default function contribute(client: PluginClientContext) {
  client.addSettingsScreen({
    id: "project-artifacts",
    title: "Project artifacts",
    icon: "Package",
    Component: ArtifactSettingsScreen,
  });
  client.addAttachmentSource(artifactAttachmentSource);
  client.addCommandCenterItem({
    id: "open-artifacts",
    title: "Open project artifacts",
    icon: "Package",
    context: "workspace",
    onSelect({ workspaceLayout }) {
      workspaceLayout.open({ panelId: "activities-sidebar" }, { placement: { type: "explorer" } });
      workspaceLayout.explorer.show();
    },
  });
  return () => {};
}
