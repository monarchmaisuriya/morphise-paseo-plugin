# Open Activities in new desktop workspaces

Status: approved; minimal session mode, autonomous execution. The change adds a compatible workspace metadata field and a first-open UI default.

Goal: show the right sidebar with Activities selected on the first wide desktop visit after creation. Preserve existing workspaces and remember a later close. Compact desktop and native must not open an overlay. No settings screen, daemon restart, or layout migration.

## Current behavior and decision

Paseo creates the Explorer hidden (`/Users/monarchmaisuriya/Experiment/paseo-question-keyboard/packages/app/src/stores/workspace-layout-actions.ts:1503-1520`). Morphise already arranges Activities once via device storage and background opens (`client/activities-first.ts:57-78`). First visit alone cannot distinguish a new workspace from an old one. The documented workspace creation hook accepts metadata, and the client snapshot exposes it (`/Users/monarchmaisuriya/Experiment/paseo-question-keyboard/packages/server/src/server/session.ts:9039-9077`; `/Users/monarchmaisuriya/Experiment/paseo-question-keyboard/packages/app/src/plugins/client-state/snapshots.ts:73`). The [layout API](https://paseo.sh/docs/reference/plugins.md#workspace-layout) reveals the dock without navigating.

Mark explicit workspace creation using a namespaced boolean merged with incoming metadata. Directory lookup/import does not run that hook. Unmarked existing workspaces retain current behavior; no time window or backfill. Keep the one-time arranger as owner of revealing and selecting Activities. The Morphise sidebar reports the active workspace independently of header overflow. Reveal only on a non-compact desktop visit to a workspace on the sidebar plugin's host. The default requires Morphise's sidebar view to be selected. A separate device record does not expire when legacy tab arrangement history fills up. Preserve Activities already placed by the user. Invalidate pending reveal on selection change, compact transition, or unmount. No new permissions or personal data. Missing snapshots wait, and missing device storage retains current no-op behavior.

## Proof and delivery

- [x] Add the marker in the Activities registration and verify metadata preservation and hook teardown.
- [x] Verify hidden → open with Activities selected, subsequent close respected, unmarked workspaces unchanged, and no delayed reveal after the requesting view goes away. Inspect wide and narrow layouts in a browser fixture.
- [ ] Review the diff, typecheck, run targeted tests, commit and push `activities-open-new-workspaces`, merge its Morphise PR, publish `v0.226.13`, and update the installed `morphise` plugin. Existing app and daemon stay running.

Budget: one hour for the local change and verification, excluding release checks. Important risk is opening a previously closed dock; the creation marker and persistent device record both gate the new behavior. Success is one reveal for a newly marked wide desktop workspace and none for existing, revisited, or compact workspaces, checked before release. Rollback is the previous plugin tag, which ignores the marker. Already saved dock visibility remains under user control. No open implementation question.

Independent review found header overflow, retained workspace selection and bounded history hazards. Applied fixes at the sidebar selection owner and in persistence. The layout API is scoped to one host, so foreign selections cannot trigger layout writes. Browser check used the actual arranger with a simulated host layout; it was not an installed desktop creation test.
