import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const projectIconSource = ({ custom, folderIcons, sameHost }: { custom: boolean; folderIcons: boolean; sameHost: boolean }) => (!folderIcons ? "letter" : custom ? "custom" : sameHost ? "folder" : "letter");

export const readProjectIcon = defineRpc({
  name: "project.icon.read",
  input: z.object({ projectId: z.string().min(1).max(256), rootPath: z.string().min(1).max(4096) }),
  output: z.object({ dataUri: z.string().max(100000).nullable() }),
});
