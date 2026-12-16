import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const projectIconSource = ({ custom, folderIcons, sameHost }: { custom: boolean; folderIcons: boolean; sameHost: boolean }) => (!folderIcons ? "letter" : custom ? "custom" : sameHost ? "folder" : "letter");

// What stands in when there is no folder image: Paseo's own project icon (its icon, or its coloured initial) for a project
// Paseo knows, and Morphise's letter tile for a heading with no project, or one whose colour the user picked.
export const projectFallback = ({ hasProject, customColor }: { hasProject: boolean; customColor: boolean }) => (hasProject && !customColor ? "paseo" : "letter");

export const readProjectIcon = defineRpc({
  name: "project.icon.read",
  // `githubAvatar`: fall back to the public avatar of the `origin` remote's GitHub owner (device setting, off by default).
  input: z.object({ projectId: z.string().min(1).max(256), rootPath: z.string().min(1).max(4096), githubAvatar: z.boolean().optional() }),
  output: z.object({ dataUri: z.string().max(100000).nullable() }),
});

// The GitHub owners behind a project (its folder's `origin`, and each repository directly inside it, as an independent project has), with
// their public avatars, for the colour and icon picker. A chosen one is stored as the icon `github:<owner>`.
export const GITHUB_OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
export const projectGitHubOwners = defineRpc({
  name: "project.github.owners",
  input: z.object({ projectId: z.string().min(1).max(256), rootPath: z.string().min(1).max(4096) }),
  output: z.object({ owners: z.array(z.object({ owner: z.string(), dataUri: z.string().max(100000).nullable() })).max(12) }),
});
export const githubAvatar = defineRpc({
  name: "project.github.avatar",
  input: z.object({ owner: z.string().regex(GITHUB_OWNER) }),
  output: z.object({ dataUri: z.string().max(100000).nullable() }),
});
