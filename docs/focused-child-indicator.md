# Show working status at the focused nested row

Status: verified; shipping v0.226.7.

Goal: remove the duplicated parent working ring when the selected visible nested chat is the only source of running work. Keep the nested chat's own indicator. When selection moves away, its parent resumes showing working status.

Scope: workspace summary source tile only. Do not change workspace state, sorting, timers, accessible row status or child states. Permission, failure and unread marks remain visible. If another chat is working in the background, retain the parent ring. Hidden or filtered selected rows cannot suppress the parent ring. Host-qualified keys prevent cross-host collisions.

Implementation: shared workingShownOnActiveRow rule receives the existing workspace running query, exact listed row keys and selected agent key. Pass null to SourceTile's optional status only when the rule holds. Actual status remains unchanged for all other consumers.

Verification: shared row-meta cases for active/inactive, multiple workers, hidden rows, no work, host mismatch and attention states; existing real-sidebar browser fixture covers live selection and child state changes; typecheck and visual check.

Approved shipping: commit/push focused-child-indicator, merge its PR, publish next Morphise patch and update through the supported updater. No daemon restart. Rollback is previous plugin version.

Verification: 25 tests passed across row-meta and the real sidebar browser fixture; typecheck and git diff --check passed. Independent review found no concrete bugs. Workspace browser confirmed parent ring count 0 with sole working nested chat selected, child ring count 1; selecting the idle sibling restored parent ring count 1. Background sibling and attention safeguards are covered by tests.
