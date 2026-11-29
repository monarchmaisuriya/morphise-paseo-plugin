# Rail stability, individual header buttons and workspace contrast

- Date: 2026-11-30 02:24 (system clock).
- Scope: M's requested priority fixes before continuing the Tasks/GitHub/Jira feature. M requested autonomous completion in chat.
- Status: implemented and verified; release pending.
- Session mode: minimal.

## Outcome and acceptance criteria

- The app rail remains present when plugin navigation entries are added, including Botwise's multi-row block.
- Filled container mode has a slight left inset and the same corner radius as Morphise's workspace status dropdown.
- Each built-in header action and each observed plugin header button can be hidden independently.
- Header buttons have a slight top offset, with an explicit None option.
- Rail icon size and stroke weight are adjustable.
- With workspace muting on, active/open workspace text uses the theme's full text colour. Inactive text and icons retain their colours at reduced opacity. The setting off restores the original presentation.

## Diagnosis

### Rail

- Symptom: M reported adding header/navigation entries broke the rail.
- Reproduction: an isolated Paseo 0.18.1 daemon with M's plugin set and copied profile showed `railApplied: false` while Botwise's block existed. Removing only the block marker and triggering a DOM update enabled the rail. [verified: `rail-all.cjs`, `cond.cjs` runs in this session, scripts under the approved OpenCode temporary directory]
- Mechanism: the rail installer deliberately rejected all navigation containing a `data-morphise-nav-block`. That rule protected full-width content, but made a single contribution disable the entire navigation mode. [verified: `git show 9797481:client/polish/web/sidebar-rail.ts`, `hasBlock` guard]
- Structural fix: the rail installer now maps a plugin block to one existing labelled icon button and hides only the other block contents while enabled. It keeps the existing click handler and restores all changed attributes when disabled. [verified: `client/polish/web/sidebar-rail.ts`]
- Tradeoff: a multi-row block is represented by one of its existing icon actions, not its entire list. No new action or synthetic click is invented. The full list returns when the rail is off.
- Recurrence test: no, adding the same marked block cannot disable the whole rail; the browser regression asserts that the rail remains and restores the block when disabled.

### Header visibility

- Root cause: ScreenHeader has a right container around workspace-screen's action group. The original synthetic fixture omitted that extra wrapper, so selecting one built-in slot could select the whole group. [verified: downloaded Paseo 0.18.1 `screen-header.tsx:62-63`, `workspace-screen.tsx:3246-3275`; corrected fixture failed with `other plugin buttons stay`, `false !== true`]
- Structural fix: resolve the action group inside ScreenHeader's right wrapper before finding individual built-in slots. Plugin actions retain their toolbar slot boundary. [verified: `client/polish/web/screen-header.ts`]
- Recurrence test: no for the verified 0.18.1 structure. The corrected nested fixture and real workspace check both show unrelated actions remain visible.

### Workspace contrast

- The previous release muted only the title. M clarified that all inactive text/icons should fade, and all active text should use the full foreground colour. [verified: M's screenshot and follow-up request in chat]
- Presentation is now owned by each workspace row: text colour is passed through the row's metadata components; a single content opacity preserves icon colours on inactive rows. Hover/focus removes fading; selection mode bypasses it.
- Runtime uses the same active text colour instead of independently remaining muted. No workspace state, sorting, activity detection or stored task data changes.

## Verification

- `client/sidebar-rail.browser.test.ts`: plugin block added/removed; rail off restores full block; icon size/weight; filled-container inset/radius; narrow and overlay fallbacks.
- `client/screen-header.browser.test.ts`: extra workspace wrapper; independent Git/plugin visibility; unrelated actions remain; 0/2/4 px top padding; cleanup.
- `client/sidebar-information.browser.test.ts`: inactive opacity; active metadata colour; opening a settled workspace makes it active; preview/runtime colour; closing restores muted state; hover and setting-off restoration.
- `shared/polish/prefs.test.ts`: defaults, explicit values and invalid-value fallback.
- `npm run typecheck`: PASS, exit 0 after the final code change.
- Full suite with `MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright npm test`: PASS, 186 files passed, 3 skipped; 1,456 tests passed, 24 skipped. Final run after the code changes took 9.64 seconds.
- Temporary defect probes failed for the old rail-block guard and disabled dimming. Working files were restored before final verification.
- Real Paseo 0.18.1, isolated daemon on port 6898: rail visible with Botwise/Datawise/Memorise; Explorer hidden while Remind me, Session stats, editor and Git remained; 8 px inset, 6 px radius and 4 px configured padding; compact fallback without horizontal overflow. [verified: `header-final-check.cjs` run in this session]

## Detection gap and prevention

The first real-app check loaded Morphise alone and no workspaces, which omitted the plugin-block and nested-header cases. The browser regressions now include both. Future rail/header changes should check a real workspace with the plugin set enabled, not just an empty shell. Owner: implementation maintainer, must-do before release.

## Rollback and limits

Install the prior release v0.84.0 to roll back. New preference keys are optional and preserved by tolerant profile readers. No production services or customer data are touched.

Plugin header choices use titles because Paseo's rendered buttons expose titles, not registration IDs. Duplicate titles share a visibility choice; changing a plugin's title creates a new choice. This is documented in README.md.

## In plain terms

One plugin block could previously switch the entire rail off. The rail now handles that block as one icon, and individual header visibility is resolved at the actual action group instead of its outer wrapper. Workspace muting is applied to row content, preserving icon colours rather than replacing them with grey.
