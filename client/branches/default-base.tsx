// Adapted from finly/paseo-branch-plus, MIT, commit 21e71efb6b138d0514bb9c11cd74f5acdc495b65. See NOTICE.md.
import { useEffect, useRef, useState } from "react";
import { useNewWorkspace, useRpc, useSettings, type PluginNewWorkspaceItemProps } from "@getpaseo/plugin/client";
import { Text } from "react-native";
import { branchBases, ORIGIN_MAIN, pickBase, remoteBranches, withBase } from "../../shared/branches";

export function DefaultBase({ theme }: PluginNewWorkspaceItemProps) {
  const workspace = useNewWorkspace();
  const settings = useSettings(branchBases);
  const list = useRpc(remoteBranches);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(workspace); latest.current = workspace;
  const state = useRef<{ key: string; initial: string | null; last: string | null; own: string | null; picked: boolean; started: boolean; serial: number }>({ key: "", initial: null, last: null, own: null, picked: false, started: false, serial: 0 });
  const key = `${workspace.host.id}\0${workspace.project?.id ?? ""}`;
  if (state.current.key !== key) state.current = { key, initial: null, last: null, own: null, picked: false, started: false, serial: state.current.serial + 1 };
    const slot = state.current;
  const name = workspace.baseRef?.type === "branch" ? workspace.baseRef.name : null;
  useEffect(() => {
    if (!workspace.baseRef) return;
    if (slot.initial === null && slot.last === null) { slot.initial = name; slot.last = name; return; }
    if (slot.last === name) return;
    slot.last = name;
    if (slot.own === name) { slot.own = null; return; }
    slot.picked = true; slot.serial++;
    if (!settings || settings.status !== "ready" || !settings.values.enabled || workspace.isolation !== "worktree" || !workspace.project || !name) return;
    if (!name.startsWith("refs/remotes/")) { setError("This local-only base is used now but is not remembered. Pick a remote branch to remember it."); return; }
    if (settings.saving) { setError("Base choice was not remembered while another save was running. Pick it again after saving finishes."); return; }
    const values = withBase(settings.values, workspace.project.id, name === ORIGIN_MAIN ? null : name);
    setError(null);
    void settings.save(values, settings.revision).then((ok) => { if (!ok) setError("Could not remember this base. Settings changed or saving failed; choose the base again."); }, (reason: unknown) => setError(String(reason)));
  }, [key, name, workspace.baseRef, workspace.isolation, settings]);
  useEffect(() => {
    if (slot.started || settings.status !== "ready" || !settings.values.enabled || !workspace.project || !workspace.baseRef || workspace.isolation !== "worktree") return;
    slot.started = true;
    if (workspace.baseRef.type !== "branch" || slot.picked) return;
    const projectId = workspace.project.id, initial = name, serial = slot.serial;
    let cancelled = false;
    void list({ projectId }).then(async ({ refs }) => {
      const current = latest.current;
      if (cancelled || state.current !== slot || slot.serial !== serial || slot.picked || current.host.id !== workspace.host.id || current.project?.id !== projectId || current.isolation !== "worktree" || current.baseRef?.type !== "branch" || current.baseRef.name !== initial) return;
      const chosen = pickBase(settings.values.projects[projectId]?.baseRef ?? null, refs);
      if (!chosen || chosen === initial) return;
      slot.own = chosen;
      await current.setBaseRef({ type: "branch", name: chosen });
    }).catch((reason: unknown) => { if (!cancelled && state.current === slot) setError(`Default base unavailable; your current base is unchanged: ${String(reason)}`); });
    return () => { cancelled = true; if (state.current === slot && !slot.picked) slot.started = false; };
  }, [key, workspace.isolation, settings.status, settings.status === "ready" ? settings.values.enabled : false, workspace.baseRef === null]);
  return error ? <Text accessibilityRole="alert" style={{ color: theme.colors.statusWarning, fontSize: 12 }}>{error}</Text> : null;
}
