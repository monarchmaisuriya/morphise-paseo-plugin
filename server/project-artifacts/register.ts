// Ported from Project artifacts (wlecki/paseo-project-artifacts 2e577be, MIT, see NOTICE.md): index.server.ts; changed only by import paths
import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  deleteArtifactRpc,
  listArtifactsRpc,
  openArtifactRpc,
  previewArtifactRpc,
  watchArtifactsSubscription,
} from "../../shared/project-artifacts/artifacts";
import { searchArtifactsRpc } from "../../shared/project-artifacts/attach";
import { chatTextRpc } from "../../shared/project-artifacts/chat";
import { handleSearch } from "./attach";
import {
  handleChatText,
  handleDelete,
  handleList,
  handleOpen,
  handlePreview,
  handleWatch,
} from "./handlers";
import { registerCaptureHook } from "./capture";
import { registerSessionHook } from "./hook";
import { registerPermissionHook } from "./permissions";
import { registerArtifactSettings } from "./settings";

export default function contribute(server: PluginServerContext) {
  server.handle(listArtifactsRpc, handleList);
  server.handle(previewArtifactRpc, handlePreview);
  server.handle(openArtifactRpc, handleOpen);
  server.handle(deleteArtifactRpc, handleDelete);
  server.handle(watchArtifactsSubscription, handleWatch);
  server.handle(chatTextRpc, handleChatText);
  server.handle(searchArtifactsRpc, handleSearch);
  const stopSettings = registerArtifactSettings(server);
  const removeSessionHook = registerSessionHook(server);
  const removePermissionHook = registerPermissionHook(server);
  const removeCaptureHook = registerCaptureHook(server);
  return () => {
    stopSettings();
    removeSessionHook();
    removePermissionHook();
    removeCaptureHook();
  };
}
