# Compact card disclosures

Status: implemented and verified; shipping v0.226.2. Session mode: minimal; execution mode: autonomous.

Goal: make expansion actions quiet and consistent across Activities cards, preserving counts, labels and expand/collapse behavior.

The common TextButton in client/activities-parts.tsx delegates to the general button, whose text uses a fixed base size rather than the Activities secondary text style. Previous Steps separately uses that general button. Change the shared card-level control to secondary text, a 12px icon and a 4px gap. Move previous Steps onto the same control and give provider-call expansion the same chevron. Retain 44px compact touch targets, 24px desktop minimum, accessible labels, disabled state and keyboard button semantics.

Scope: Activities Steps, pull requests, changed files, history, artifacts, calls and the existing quiet card actions using TextButton. Sidebar navigation and standalone Stats screens are separate surfaces.

Acceptance: visible type is smaller than body text; counts and labels remain clear; expansion, keyboard and card ordering tests pass at compact and desktop widths; no horizontal overflow. Rollback is the source diff; no stored-data or provider changes.

Verification pending: existing Activities browser test, typecheck, and workspace-browser visual inspection. No release or installation yet.

Verification completed: Activities browser suite passed at compact and desktop widths, including expansion, keyboard and previous-step interactions. Typecheck and git diff --check passed. Workspace browser inspection confirmed small secondary text, 44px compact hit targets and no horizontal overflow. Independent scoped review found no concrete issues.

Additional requested scope: make Now sleeker. Use normal-weight, theme-scaled base text for the request and a quiet divider above the smaller action line, removing the inset box. Preserve the complete stored request, visible three-line limit and selectable text.

Approved shipping: commit and push compact-card-disclosures, merge its pull request into main, publish v0.226.2, and update the installed morphise plugin through its supported updater. No upstream bridge changes or daemon restart.
