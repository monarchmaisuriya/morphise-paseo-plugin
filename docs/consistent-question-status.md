# Resolve question status consistently

Status: verified; shipping v0.226.10. Minimal/autonomous.

The workspace and grouping paths used unanswered-question state, but nested AgentRow and ChatRow only used provider status plus pending permissions. A completed unread turn with a question therefore displayed Waiting on you on its workspace and New on its child.

Use resolvedChatIndicator in client/attention.ts for nested rows, standalone chats, Quick Chats, visiting workspace summaries, status contributors and permissionSnapshot normalization. Pending permissions take precedence; unanswered questions replace only finished/unread states. Running work and failures remain authoritative. Clearing the question restores actual unread/done state. Host scoping stays with the existing attention and question stores.

No badge-only hiding or change to stored provider state. The same resolved status drives the icon, New badge, row label and focused-child suppression. Existing workspace marks and sorting policies remain intact.

Verification: client attention precedence tests, shared chat-status and row-meta tests, and real sidebar browser fixture for question arrival/clearing on an unread nested chat. Typecheck passed. No release or installation performed.

Final verification: 40 tests passed across 4 files, typecheck and git diff --check passed. Review identified missing parent-contributor coverage; added single-selected-question, deselection and second-question cases. Sidebar labels now say Waiting on you for this combined state rather than mislabel questions as permission requests. Provider-specific standalone labels are unchanged. Workspace browser confirmed the selected question chat shows a yellow waiting indicator and no New badge, with no duplicate parent indicator.

Rollback: source diff or previous plugin version after release; no data migration.

Approved shipping: commit/push consistent-question-status, merge its PR, publish v0.226.10 and update installed morphise through the supported updater. No daemon restart. Base matches origin/main; repository hooks and deployment records are empty.
