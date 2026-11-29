import type { ProjectRef } from "@getpaseo/plugin/client";
import { useProject, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Image, View } from "react-native";
import { radius } from "../shared/design/tokens";
import { readProjectIcon } from "../shared/project-icons";

export function ProjectFolderIcon({ project, githubAvatar = false, fallback }: { project: ProjectRef; githubAvatar?: boolean; fallback: ReactNode }) {
  const rootPath = useProject(project, (item) => item.rootPath);
  const revision = useProject(project, (item) => item.iconRevision);
  return rootPath ? <LoadedFolderIcon key={`${project.key}:${rootPath}:${revision}:${githubAvatar}`} project={project} rootPath={rootPath} revision={revision} githubAvatar={githubAvatar} fallback={fallback} /> : fallback;
}

function LoadedFolderIcon({ project, rootPath, revision, githubAvatar, fallback }: { project: ProjectRef; rootPath: string; revision: string | null; githubAvatar: boolean; fallback: ReactNode }) {
  const read = useRpc(readProjectIcon);
  // The avatar setting is part of the key, so switching it fetches again instead of reusing the other answer.
  const icon = useQuery({
    queryKey: ["morphise-project-icon", project.hostId, project.id, rootPath, revision, githubAvatar],
    queryFn: () => read(githubAvatar ? { projectId: project.id, rootPath, githubAvatar } : { projectId: project.id, rootPath }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  useEffect(() => { if (icon.error) console.warn(`[morphise] project icon unavailable for ${project.id}`, icon.error); }, [icon.error, project.id]);
  const uri = icon.data?.dataUri;
  return uri ? <FolderImage key={uri} uri={uri} fallback={fallback} /> : fallback;
}

function FolderImage({ uri, fallback }: { uri: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  // Clipped to the same rounded corners as the letter tile, so square folder images and avatars match it.
  return failed ? fallback : (
    <View style={{ width: 16, height: 16, borderRadius: radius.base, overflow: "hidden" }}>
      <Image accessible={false} source={{ uri }} resizeMode="contain" onError={() => setFailed(true)} style={{ width: 16, height: 16 }} />
    </View>
  );
}
