# Deduplicate the parent New badge

Status: verified; shipping v0.226.9.

Reuse the existing hideStatusMark decision for both one-line and two-line workspace New badges. The selected visible nested chat keeps its New badge; the parent hides its duplicate only when no other chat contributes unread status. Unselected/hidden unread chats and explicit workspace marks keep the parent badge. Real unread state, sorting and child styling remain unchanged.

The browser regression reproduced the original bug: selected unread child expected parent badge count 0, observed 1. Verify the same test becomes green, plus selection-away and another-unread-contributor cases. Run typecheck and inspect the actual sidebar fixture.

Approved: commit/push focused-child-new-badge, merge PR, publish next patch and update installed morphise. No daemon restart. Rollback: previous plugin tag.

Verification: regression failed before the change (parent New count 1, expected 0), then 24 targeted tests passed. Typecheck and git diff --check passed. Actual sidebar fixture in the workspace browser showed parent New/dot counts 0 and selected child New/dot counts 1. The shared rule preserves other unread contributors and manual workspace marks.
