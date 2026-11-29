import type { ProjectRef } from "@getpaseo/plugin/client";
import { useProject, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Image } from "react-native";
import { readProjectIcon } from "../shared/project-icons";

export function ProjectFolderIcon({ project, fallback }: { project: ProjectRef; fallback: ReactNode }) {
  const rootPath = useProject(project, (item) => item.rootPath);
  const revision = useProject(project, (item) => item.iconRevision);
  return rootPath ? <LoadedFolderIcon key={`${project.key}:${rootPath}:${revision}`} project={project} rootPath={rootPath} revision={revision} fallback={fallback} /> : fallback;
}

function LoadedFolderIcon({ project, rootPath, revision, fallback }: { project: ProjectRef; rootPath: string; revision: string | null; fallback: ReactNode }) {
  const read = useRpc(readProjectIcon);
  const icon = useQuery({
    queryKey: ["morphise-project-icon", project.hostId, project.id, rootPath, revision],
    queryFn: () => read({ projectId: project.id, rootPath }),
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
  return failed ? fallback : <Image accessible={false} source={{ uri }} resizeMode="contain" onError={() => setFailed(true)} style={{ width: 16, height: 16 }} />;
}
