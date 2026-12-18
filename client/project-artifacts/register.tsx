// Ported from Project artifacts (wlecki/paseo-project-artifacts 2e577be, MIT, see NOTICE.md): index.client.tsx; changed by import paths and the settings screen id
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ArtifactsPanel } from "./artifacts-panel";
import { ArtifactSettingsScreen } from "./settings-screen";
import { artifactAttachmentSource } from "../../shared/project-artifacts/attach";

export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "artifacts",
    title: "Project artifacts",
    icon: "Package",
    locations: ["workspace", "explorer"],
    Component: ArtifactsPanel,
  });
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
    onSelect({ openPanel }) {
      openPanel("artifacts");
    },
  });
  return () => {};
}
