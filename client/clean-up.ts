import type { BriefView } from "../shared/chat-brief";
import type { HostWorkspace } from "./host-workspaces";

// When a finished chat is offered its clean-up, and what removing its worktree would take with it.

/** Only a top-level chat with nothing left to do: its steps are done, and neither it nor a member is working or asking. */
export function offersCleanUp({ brief, members }: BriefView): boolean {
  return !!brief && brief.state === "done" && brief.parentAgentId === null
    && brief.steps.every((step) => step.status === "completed")
    && brief.questions.length === 0 && brief.permissions.length === 0
    && members.every((member) => member.state !== "working" && member.state !== "waiting" && member.needsYou === 0);
}

/** Null when this is not known to be a worktree Paseo created: archiving anything else leaves its folder in place. */
export function removeWorktree(info: HostWorkspace, otherChats: number): { blocked: string | null; notes: string[] } | null {
  if (!info || info === "loading" || info.paseoWorktree !== true) return null;
  const blocked = info.dirty === null ? "Its git state is not read yet, so uncommitted files could be lost."
    : info.dirty ? "It has uncommitted files, and removing the folder deletes them. Commit or move them first."
    : info.branch === null ? "No branch is checked out, so its commits could be lost. Create a branch first."
    : null;
  if (blocked) return { blocked, notes: [] };
  const unpushed = info.ahead === null ? ", but it may hold commits that are not pushed" : info.ahead ? `, but ${info.ahead} commit${info.ahead === 1 ? " is" : "s are"} not pushed` : "";
  return {
    blocked: null,
    notes: [
      `Branch ${info.branch} stays${unpushed}.`,
      "Files git ignores, such as .env, go with the folder.",
      ...(otherChats ? [`${otherChats} other chat${otherChats === 1 ? "" : "s"} in it close${otherChats === 1 ? "s" : ""} too.`] : []),
    ],
  };
}
