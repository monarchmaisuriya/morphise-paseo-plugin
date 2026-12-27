# Control sidebar sections

Status: implemented and verified; shipping v0.226.11. Full because device preferences and visible UI change.
Session mode: minimal. Execution mode: autonomous.

## Task brief

Goal: control Bots and Quick Chats from Morphise's Sidebar settings. Done means each visibility control changes its real section, section order persists, and the released plugin runs locally.
Scope: Morphise's device settings, settings controls, sidebar section rendering and targeted tests. Preserve chat data, agents, permissions, existing rail shortcuts and compact-layout policy.
Constraints: no daemon restart; no live-session move. Use a new worktree from origin/main. Reuse dependencies from the existing local checkout.
Decision: interpret control as visibility and section order. Keep both sections shown by default and retain the existing Quick Chats enabled preference as its sole owner.

Approved shipping actions (the task requests shipping this plugin):
- [ ] Commit and push branch sidebar-section-controls.
- [ ] Open and merge its PR into monarchmaisuriya/morphise-paseo-plugin main after checks.
- [ ] Publish the next patch release and install that exact tag with the supported Morphise updater.

Parked: none. Questions: none.

## Context and problem

The Sidebar settings page cannot control the two auxiliary chat sections. The section order is fixed. Settings must control their actual containers, including Botwise's externally mounted content.

## Goals / Non-goals

Success: both visibility controls and saved ordering pass the real sidebar fixture and settings interaction checks before shipping on 2026-12-27. Guardrail: no extra section copies and no chat mutations. No rail redesign, bot execution changes or new host API.

## What is true today

- The Sidebar page has design/look controls but no auxiliary section controls. [verified: ../client/forms/tabs.tsx:520-594]
- Quick Chats owns its device-scoped enabled setting. [verified: ../shared/quick-chat-sidebar.ts:6-8]
- Bottom sections ignore saved order. [verified: ../shared/sidebar-sections.ts:17-32]
- Botwise moves its content into the Bots slot and falls back to the view if that slot is removed. Keep that slot mounted when hidden. [verified: /Users/monarchmaisuriya/Experiment/botwise/client/rail-lift.ts:49-55]
- Settings saves use the revision-aware device helper. [verified: ../client/device-choices.ts:37-64]

## Options considered and decision

| Aspect | Existing settings and section containers | New host sidebar registrations |
| --- | --- | --- |
| Fit | Changes the owner of section layout | Controls rail contributions, not these nested sections |
| Cost | Small compatible settings extension | Cross-plugin mounting and host ordering work |
| Failure risk | Removing Bots slot could trigger fallback; retain it | Competing placement systems |

Decision: extend the existing bottom-section owner. Keep one Quick Chats visibility value. Use accessible move buttons instead of a new drag implementation.

## Cost and scope

Estimate assumption: implementation 0.3-0.7 h; tests and visual check 0.3-0.7 h; shipping 0.1-0.3 h. Total 0.7-1.7 h. Main risk is externally mounted Bots content. Bound the work to visibility and auxiliary order. No new dependencies or network calls.

## Design

Add default-true botsVisible and bounded panelOrder to bottomSectionSettings. Empty order means current default. Validate IDs at the schema; normalize known section membership and uniqueness at sidebarPanelOrder. Main stays first; external sections follow unless already ordered. Legacy settings parse without migration.

Add a Sidebar sections settings component, using the existing settings cards, switches and revision-aware save helper. Show Bots and Quick Chats toggles plus Move up/down controls for Reminders, Bots, Quick Chats and Steps. Explain that these sections appear on wider layouts and that Bots needs Botwise. Saved changes apply immediately; loading/invalid settings show the existing reset/status UI; save errors are visible.

The sidebar reads both settings owners. Hidden Bots keeps its slot and mounted child under a display:none container; it contributes no height budget. Hidden Quick Chats renders no section. Retain compact policy. The order resolver owns sequence; React keys retain section identity during moves.

Code shape: extend existing owners; one settings component hides the device document plumbing from the main form. Removing the feature would remove that component and the new schema fields/render choices. No repeated visibility preference, new service or persistence layer.

Design checks: compatible optional/defaulted fields; no auth or trust-boundary change; no personal data collected; no experiments. Visual feedback is the section's presence/order and save errors. Target keyboard access, existing theme tokens and narrow settings layout. Read design/craft.md and design/critique.md. Empty Botwise/Quick Chat lists preserve current empty behavior. Invalid documents are not overwritten. Revision conflicts use the existing helper. No new retries/timeouts. Roll back on any duplicate, missing restored section, or failed targeted check.

## Acceptance criteria

- Given default settings, existing order and visibility remain.
- Given each toggle is off, its section is hidden with no gap; turning it on restores it.
- Given a moved section, actual visual order changes and survives remount.
- Given Botwise content in the slot, hiding and showing preserves its identity and does not trigger fallback placement.
- Given compact layout, both wide-only sections stay hidden.
- Given unavailable settings or failed save, controls report the state without overwriting stored values.

## Parts

One cohesive walking skeleton through settings and rendering; no independent implementation parts.
- [x] Extend shared/sidebar-sections.ts and its tests; change client/sidebar-view.tsx to consume preferences.
- [x] Add client/forms/sidebar-sections.tsx and mount from client/forms/tabs.tsx; use existing Quick Chat preference.
- [x] Extend existing browser suites for actual settings clicks, section placement, remount and compact behavior; verify typecheck, browser and source diff.
- [ ] Review final diff, publish and install.

## Rollout and rollback

Local fixture first; abort on any failed acceptance check. Then publish/install one patch release. Verify installed version and running status. Rollback is the prior v0.226.10 through the same updater; old readers ignore added fields. No chat-data migration or irreversible data effect.

## Independent check

Independent check: no blockers; one must-verify and two notes addressed. Browser tests require MORPHISE_UI_RUNTIME=/tmp/morphise-parity1226/ui, PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright and PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers. Require executed, non-skipped sidebar-information.browser.test.ts. Use the actual installed Botwise liftOutOfRail in the local browser preview to verify retained identity, no fallback and hidden height. Update README's fixed-order statement. Target WCAG 2.2 AA with keyboard movement/focus, disabled boundary actions, 320px reflow and 200% zoom. Applied, not independently re-checked.

## Changes made / decision log

- Reuse the existing Quick Chats enabled setting to keep its current settings screen synchronized.
- Keep hidden Bots slot mounted because Botwise falls back outside the slot when it disappears.
- Main workspace list stays first; section ordering applies to auxiliary sections only.
- Preserve legacy panelOrder:null as the default. The schema bounds saved auxiliary choices to four known IDs; duplicate choices normalize once in the order resolver.
- Baseline: 5 tests passed across shared/sidebar-sections.test.ts and client/sidebar-information.browser.test.ts. Red: saved-order regression failed because the resolver returned the fixed order.
- Final review was partial: no confirmed blockers, two must-verify findings. Added refused-save, unavailable-document and overlapping-change checks. Real installed Botwise placement was exercised in the workspace browser: wide hidden → compact → wide hidden retained one original node and zero visible height; the existing compact stylesheet prevents fallback content becoming visible. Review fixes are tested, not independently re-reviewed.
- Initial browser check timed out in an existing drag test because the new narrow-layout check left a different viewport. Restored the expected viewport at the end of the new check. The browser test then passed. Failed patch-context attempts changed no source; fixture handlers were split to make edits explicit.
- Browser checks used synthetic content and the actual installed Botwise liftOutOfRail function. Hide/show retained the original node, restored its visible height, and kept one copy. At 320px and 200% zoom the settings viewport had no horizontal overflow. Existing host settings controls are stubbed in the fixture; installed UI verification follows release.
- Move controls reuse outlined icon buttons for visible focus and use 44px targets in compact settings. Settings search now finds Bots and section ordering under Sidebar. README explains the controls.
- Final checks: 12 targeted tests passed in shared/sidebar-sections.test.ts, shared/current-setup.test.ts, shared/settings-directory.test.ts and client/sidebar-botwise.browser.test.ts. The real-sidebar test passed after adding unavailable/save-conflict coverage (1 further test, no skips). Typecheck and git diff --check passed. No lint script exists in this plugin manifest. Full repository suite not run; scoped checks cover this change.
- Error-state fixture initially rendered SettingsAction as null, hiding its error text. Replaced the stub with its visible label, error and action contract; unavailable and refused-save checks now pass. Overlapping changes preserve unrelated settings.
- Desktop capture with text recognition failed; image capture succeeded, but the background settings click returned uncertain focus and did not open Settings. No click repeated. Installed verification will check runtime identity and source; real settings/sidebar interaction was verified in the workspace browser.

## Open questions

None.
