import type { PluginServerContext } from "@getpaseo/plugin/server";
import { saveAttachmentRpc } from "../../shared/islands/attachments";
import { branchesRpc } from "../../shared/islands/git";
import { saveAttachment } from "./attachments";
import { listBranches } from "./git";

/** What the New workspace dialog (client/islands) asks of the host: a project's branches, and a place for attached files. */
export function registerIslands(server: PluginServerContext) {
  server.handle(branchesRpc, listBranches);
  server.handle(saveAttachmentRpc, saveAttachment);
}
