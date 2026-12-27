# Compact Steps details and clearer activity cards

Status: implemented and locally verified; not released or installed. Session mode: minimal, execution mode: autonomous.

## Goal and scope

Remove the full-width Task list details row from the Steps card. Preserve access to the recorded request, update date and status provenance through a small info button beside the header. Existing step publication and progress semantics stay intact. Source and browser fixture changes only; shipping follows verification.

## Evidence and decision

Additional requested scope: polish Now and Timeline. Now keeps the request prominent and groups the latest action in a quiet inset row with room for two lines. Timeline preserves chronological spans and all duration values, increases the bar height slightly, and gives each duration its own aligned label. No timing or state calculation changes. Verify long requests/actions, narrow widths, both themes and existing card ordering.

TaskListDetails in client/activities-panel.tsx renders a full text button and owns its disclosure. Group in client/activities-parts.tsx has a single folding header; Section already supports a separate header action. Add an optional sibling header action to Group, with independently visible details, so the info control is not nested inside the collapse button. Keep the visible icon small and its compact touch target at least 44px. The details reset when request/list identity changes. Current and previous lists use the same detail body.

## Acceptance

- No visible Task list details row when closed.
- Header info button opens details by pointer and keyboard without collapsing the steps.
- Details can open while steps are collapsed; closing details does not change list state.
- New request/list closes old details. Previous lists remain collapsed by default.
- Phone and desktop layouts fit, and the existing Activities browser tests and typecheck pass.

## Parts and checks

- [x] Update existing Group header composition and Steps details ownership.
- [x] Verify browser interactions at compact and desktop widths, plus typecheck.
- [x] Review focused diff and record result.

Rollback: revert the source diff. No data, schema, permission, dependency or provider change.

## Independent check

Independent Steps diff review found disclosure state could reopen after clear/restore and header actions could start dragging. Added identity-change reset, isolated the drag wrapper and browser checks. Browser suite and typecheck passed before the Now/Timeline extension; final checks pending.

Additional Now/Timeline review found misleading chronological wording in the accessible totals label and an idle marker inconsistent with its segment. Corrected both. Applied, not independently re-checked; final tests pass.

## Related diagnosis

The current Steps publication was accepted, read back, and persisted in Activities with its matching request ID. A subsequent screenshot of the live app confirmed the new list was visible. No stale-render defect was reproduced in this round. The earlier screenshot matched the previous published list; the directory-move bridge limitation remains separate and parked.

## Approved actions and parked work

Source implementation and local verification approved. No upstream OpenCode or Paseo bridge changes. No release or install performed for this change yet.

Shipping approval: commit and push minimal-steps-info, open and merge its pull request into main, publish v0.226.1, and update the installed morphise plugin through `paseo plugin update morphise --ref v0.226.1`. No daemon restart. Repository hooks and deployments both returned empty lists; no workflow directory exists. Source branch matches current origin/main before release edits.

## Changes made

Worktree: /Users/monarchmaisuriya/Experiment/morphise-steps-info, branch minimal-steps-info, base origin/main e60a702.

VERIFY: `npm run typecheck`: PASS (exit 0).
VERIFY: `MORPHISE_UI_RUNTIME=/tmp/morphise-parity1226/ui PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers npm test -- client/activities-panel.browser.test.ts shared/activity-insights.test.ts`: PASS (5 tests, 2 files).
VERIFY: `git diff --check`: PASS.
Browser inspection: actual fixture opened in Paseo browser; 390px dark and 700px light reviewed, plus 300px narrow layout. Header info opens details without collapsing steps. Browser automation covers keyboard activation, compact 44px target, clear/restore reset, drag isolation and no horizontal overflow.
Release/install remains outstanding. Existing Steps publication was visually confirmed in the installed app, separate from this local UI update.
