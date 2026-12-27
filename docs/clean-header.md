# Clean Activities header without losing details

Status: verified; shipping v0.226.6. Minimal/autonomous.

Goal: reduce the visual weight of long titles and keep controls from squeezing them, while preserving full title, status facts and command information.

Design: full-width two-line title in normal heading weight; a second row combines status/time with naming, arrange and refresh controls. One subtle activity summary remains below. The title row is a labeled keyboard-accessible disclosure. Expanded details provide selectable untruncated title, status facts and full safe command or path. Existing secret redaction applies before rendering full inputs. Long content wraps rather than overflowing. The expansion identity changes with title, activity or lifecycle state so old details do not persist across new work.

Implementation: retain a structured current activity (compact label plus full detail) from the same timeline feed; do not attempt to reconstruct full commands from shortened labels. Remove duplicated latest-action scanning by delegating the old string helper to that structure.

Acceptance: full title has its own row; controls remain reachable; expand/collapse works by keyboard and pointer; original safe command survives summarization; compact and desktop layouts have no horizontal overflow; internal tools remain hidden and timeline-reset regressions continue to pass.

Scope: client header, activity formatter and existing tests. No stored-data or permission changes. Rollback is this source diff. No release/install yet.

Review fixes: expanded details moved into the existing card scroller, expansion closes on new request/activity/lifecycle events, title disclosure includes visible title in its accessible name, and shared redaction hides complete quoted secret values. No raw command is rendered before redaction.

Verification: 31 targeted tests passed across secret redaction, activity formatting and the Activities browser suite. Typecheck and diff check passed. Browser tests cover keyboard expansion, an 80-line command without growing the fixed header, same-command reuse after a new prompt, and compact/desktop overflow. Workspace browser confirmed the compact layout at 360px, full command retained on expansion, and no horizontal overflow. Shared redaction tests reran after the type-only replacement callback correction: 30 tests passed across redaction and formatting.

Approved shipping: commit/push clean-activities-header, merge its pull request into main, publish v0.226.6 and update installed morphise with the supported updater. No daemon restart. Base matches origin/main; repository hooks and deployments are empty.
