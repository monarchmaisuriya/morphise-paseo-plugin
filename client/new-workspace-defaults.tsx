// Ported from Workspace defaults (seeARMS/paseo-workspace-defaults, MIT, see NOTICE.md): index.client.tsx
import { type PluginNewWorkspace, useNewWorkspace, useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { getNewWorkspaceDefaults, saveNewWorkspaceDefaults } from "../shared/new-workspace-defaults";

type Choice = { isolation: PluginNewWorkspace["isolation"]; baseRef: string | null };

const choiceOf = (setup: PluginNewWorkspace): Choice => ({ isolation: setup.isolation, baseRef: setup.isolation === "worktree" && setup.baseRef?.type === "branch" ? setup.baseRef.name : null });
const same = (left: Choice, right: Choice) => left.isolation === right.isolation && left.baseRef === right.baseRef;

// A quick switch away and back must not read ahead of a save still on its way.
const writes = new Map<string, Promise<void>>();
function enqueue(key: string, action: () => Promise<void>) {
  const next = (writes.get(key) ?? Promise.resolve()).catch(() => {}).then(action);
  writes.set(key, next);
  const clear = () => { if (writes.get(key) === next) writes.delete(key); };
  next.then(clear, clear);
  return next;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * New workspace: a Git project starts in New worktree off its primary branch, or the checkout mode and base last chosen for it;
 * a plain folder in Project directory. A pull request, a named new branch or a branch picked while it loads wins and is not saved.
 */
export function NewWorkspaceDefaults() {
  const setup = useNewWorkspace();
  const load = useRpc(getNewWorkspaceDefaults);
  const save = useRpc(saveNewWorkspaceDefaults);
  const toast = useToast();
  const projectId = setup.project?.id;
  const key = JSON.stringify([setup.host.id, projectId]);
  const latest = useRef({ setup, load, save, toast });
  latest.current = { setup, load, save, toast };
  const previous = useRef<Choice | null>(null);
  const [loaded, setLoaded] = useState<{ primaryRef: string | null } | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    const initial = latest.current.setup;
    async function initialize(id: string) {
      // Pin the picker while the daemon looks the project up, so a later mode change comes from the form, not from Paseo
      // restoring its global last-used mode.
      await initial.setIsolation(initial.isolation);
      await writes.get(key)?.catch(() => {});
      if (!active) return;
      const defaults = await latest.current.load({ projectId: id });
      if (!active) return;
      const form = latest.current.setup;
      const pickedBranch = initial.baseRef?.type === "branch" && form.baseRef?.type === "branch" && initial.baseRef.name !== form.baseRef.name;
      if (form.baseRef?.type === "change-request" || form.branch || pickedBranch) {
        previous.current = choiceOf(initial);
      } else {
        // The base is set in directory mode too, so switching to a worktree offers the primary branch at once.
        const base = defaults.baseRef ?? defaults.primaryRef;
        if (base) await form.setBaseRef({ type: "branch", name: base });
        if (!active) return;
        if (form.isolation === initial.isolation) await form.setIsolation(defaults.isolation);
        previous.current = { isolation: defaults.isolation, baseRef: defaults.isolation === "worktree" ? base ?? choiceOf(form).baseRef : null };
      }
      if (active) setLoaded({ primaryRef: defaults.primaryRef });
    }
    void initialize(projectId).catch((error: unknown) => { if (active) latest.current.toast.error(`New workspace defaults: ${message(error)}`); });
    return () => { active = false; };
  }, [key, projectId]);

  const choice = choiceOf(setup);
  const isPullRequest = setup.baseRef?.type === "change-request";
  useEffect(() => {
    if (!loaded || !projectId || !previous.current || isPullRequest) return;
    const next = { isolation: choice.isolation, baseRef: choice.baseRef };
    if (same(previous.current, next)) return;
    previous.current = next;
    const persist = latest.current.save;
    // The primary branch is not saved: a project left on it follows the primary branch if that changes.
    void enqueue(key, async () => { await persist({ projectId, isolation: next.isolation, baseRef: next.baseRef === loaded.primaryRef ? null : next.baseRef }); })
      .catch((error: unknown) => latest.current.toast.error(`Couldn't save new workspace default: ${message(error)}`));
  }, [loaded, key, projectId, choice.isolation, choice.baseRef, isPullRequest]);

  return null;
}
