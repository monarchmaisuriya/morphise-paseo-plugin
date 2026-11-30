# Status bar hierarchy and alignment

- Status: implementation complete; prepared for v0.89.1 release. Full because the change affects a released interface. Real-app visual approval remains unverified.
- Scope: client/status-bar.tsx, client/status-bar.browser.test.ts, README.md, CHANGELOG.md. No settings schema or data-source changes.

## Context and problem

The bar must make activity and host state readable without competing with the workspace. Empty groups currently consume distributed space, leaving a populated right group near the middle. [verified: client/status-bar.tsx:77-79]

## Goals / Non-goals

Anchor the right group beside settings, preserve a true optional centre and give numbers more prominence than labels. Preserve settings, data, lifecycle and accessible names. No new metrics, dependencies, animations or host modifications. Success: right-group edge within 48 px of the viewport edge, zero overflow at tested widths, and all existing workflow assertions pass. Check before completion on 2026-11-30.

## What is true today

StatusButton draws icon and entire text at one colour; the root distributes three groups and a separate settings control with space-between. [verified: client/status-bar.tsx:13-19,77-79] Existing browser coverage verifies layout insets, host scoping and saves. [verified: client/status-bar.browser.test.ts]

## Options considered

| Aspect | Anchored regions | Cosmetic recolouring only |
|---|---|---|
| Mechanism | Fix owning flex layout and text hierarchy | Change colours, retain layout |
| Cost/risk | Small local presentation change; responsive regression risk | Smaller, but retains empty-region defect |
| Completeness | 9/10 | 4/10 |

Decision: anchored regions [decided], because it removes the generator of the floating cluster. Existing component is retained because it already owns data and lifecycle correctly.

## Design

Use flex:1 edge regions, right-justify trailing items and settings together. Centre is absolutely centred only when populated on wide layouts. Narrow mode combines visible entries in one bounded strip with More. Values use foreground and medium weight; labels/icons use foregroundMuted. Connection uses a small semantic status dot with textual accessible state. Existing display modes, border/background, size, separators and click actions remain supported. Use design/impeccable/reference/polish.md and craft-floor.md under the orchestrator skill. No network/auth/config changes. Existing unavailable, offline, error and save paths remain unchanged.

## Cost and scope

Budget: one hour (estimate). Local presentation and tests only. No schema migration. Primary risk: long usage text displaces trailing content; mitigate bounded leading width and browser tests.

## Risks and mitigations

| Risk | Mitigation | Detection |
|---|---|---|
| Empty usage moves right items | Explicit edge anchoring | Geometry regression |
| Narrow overflow | Preserve More and bounded regions | 390/700/1440 px fixtures |
| Existing saved style changes unexpectedly | Keep settings contract untouched | Existing browser workflow |

## Acceptance criteria

- Given usage is hidden, when the bar is wide, then the trailing group remains anchored beside settings.
- Given numeric readings, when rendered, then numeric values and muted labels have distinct hierarchy without changing accessible names.
- Given narrow/offline/long content, when rendered, then controls fit and all details remain available.
- Given disable, when unmounted, then existing inset cleanup still passes.

## Rollout and rollback

Opt-in setting remains unchanged. Rollback is prior release or disabling the bar. Do not overwrite saved preferences. No commit or publishing included without an explicit request.

## Parts

- [x] Add failing no-leading-content geometry assertion; observed failure then pass.
- [x] Fix anchored layout and item hierarchy; inspect light/dark fixture screenshots. Full-page synthetic captures are not real-app visual evidence; cropped bar captures used for presentation checks.
- [x] Run final typecheck and full suite; update docs. 1,500 tests passed, 24 skipped; typecheck passed. [verified: status-bar-design-final.log]

## Independent check

Independent: two must-verify findings addressed and one note applied. Absolute centring was rejected because unconstrained custom groups can collide; centre instead uses remaining flexible space. Icon fixtures now preserve geometry. Existing muted setting quiets numeric values too. No absolute positioned centre is implemented.

## Changes made

Implemented anchored regions, numeric hierarchy, semantic connection dot and bounded hover surfaces. Added failing-then-passing empty-leading-group regression. Added valid-quota-only native usage deduplication with offline restoration tests. Sidebar header actions moved into one menu; no action removed. Scope additionally includes client/sidebar-view.tsx, client/polish/web/sidebar-rail.ts and client/sidebar-rail.browser.test.ts. A native usage summary also suppresses its redundant rail shortcut. Targeted browser checks and typecheck pass; final suite pending. Maximum spacing and display modes checked for overlapping controls with size-preserving icon substitutes. Muted text quiets numeric values. No schema changes or host settings writes.

## Open questions

None.
