# Focused nested status across all states

Status: verified; shipping v0.226.8; minimal/autonomous. Extends the approved parent-indicator behavior to all statuses.

Hide the parent source-tile indicator when the selected visible nested chat is its sole contributor for that displayed status. Working, waiting on permission, failed and done-unread use one rule based on their existing status-dot mapping. Preserve indicators for unselected same-state contributors, hidden/filtered rows, other hosts and explicit workspace marks. Finished/seen already has no indicator. No mutation of real status, grouping, timers or child indicators.

The contributor query uses the same chatIndicator and withPermission path as the nested AgentRow, so the parent is hidden only when the child actually carries the same mark. Extend the existing browser fixture to assert focused, unfocused and second-contributor states for every status.

Verification: row-meta tests, real-sidebar browser tests, typecheck, diff review and workspace-browser inspection. Continue through the existing approved release/install flow once checks pass. Rollback: previous plugin tag; no data migration.

Results: 24 tests passed across 2 files; typecheck and git diff --check passed. Browser fixture checks focused/unfocused/second-contributor behavior for permission, failed, unread and running. Workspace browser confirmed a selected permission chat has one child indicator and no duplicate parent indicator. Independent static review found no defects. Attention-store-only permission changes were source-checked but not separately browser-tested.
