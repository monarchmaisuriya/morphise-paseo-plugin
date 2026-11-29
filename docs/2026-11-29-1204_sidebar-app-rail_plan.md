# Sidebar app rail

- Date: 2026-11-29 12:04
- Status: done; full, because it reshapes Paseo's own sidebar through DOM restyling
- Repos: morphise. Files: shared/polish/prefs.ts, client/polish/web/sidebar-rail.ts (new), client/polish/web.register.ts, client/forms/polish-tabs.tsx, client/sidebar-rail.browser.test.ts (new), shared/polish/prefs.test.ts, README.md, CHANGELOG.md, package.json
- Subagents: independent plan check only

## Context and problem

M wants Paseo's sidebar to look like Orca's: a narrow icon column on the left edge holding navigation, with the project list using the full height beside it. M picked option A (move Paseo's header buttons into a rail, desktop and web only) over B (rail inside Morphise's list) [decided: M, chat 2026-11-29, "1-a"], and authorized finishing all work, including release [decided: M, chat 2026-11-29, "finish alll"].

Today the header navigation stacks above the list as full-width rows or tiles, and the footer adds an icon row under the list [verified: Paseo v0.18.1 `packages/app/src/components/left-sidebar.tsx:905-951`, fetched from getpaseo/paseo tag v0.18.1 commit 57bdc68]. Paseo's plugin API cannot move these: a sidebar view replaces only the content between header and footer [verified: public-docs/plugins/sidebar-views.md:3,57-58].

## Goals / Non-goals

- Goal: with "App rail" on, header navigation rows render as a vertical column of icon buttons at the sidebar's left edge, and the list fills the remaining width and the full height that navigation used.
- Success metric: in M's layout (Search, New workspace, Quick Chat, Workbench, Schedules, Bots), all six appear in the rail, and the list gains the height the navigation block used (about 180px in M's screenshot, an estimate). Guardrail: rail off changes nothing (zero attributes or styles left on Paseo's DOM). Checked at completion, 2026-11-29.
- Non-goals: phones or narrow overlay sidebars; moving footer icons into the rail (kept in place, see Decision); a rail on the native app; new navigation destinations.

## What is true today

- Paseo 0.18.1 desktop sidebar order: chrome row, `sidebar-nav-scroll` (the nav rows, `maxHeight: 50%`), `sidebar-nav-separator`, the sidebar view slot, callout, `sidebar-footer`, resize handle [verified: left-sidebar.tsx:875-960, 1010-1014].
- Each nav row is a `SidebarHeaderRow`: a `role="button"` Pressable with `data-testid`, `aria-label` = label, `aria-selected` when active; an icon then a text label; tooltips are not built in [verified: sidebar-header-row.tsx:70-115]. Plugin rows use the same component with testID `plugin-sidebar-<plugin>-<id>` [verified: plugins/sidebar-items/kit.tsx:38-48].
- The shipped app bundle on M's machine contains every selector the rail needs: `sidebar-nav-scroll` (2), `sidebar-nav-separator` (1), `sidebar-footer` (5), `sidebar-search`, `sidebar-global-new-workspace`, `sidebar-schedules`, `sidebar-sessions` (1 each), `plugin-sidebar` (1) [verified: `grep -oF` over `/Applications/Paseo.app/.../index-3589b51598924fb6d64209cbd48da2fa.js`, 2026-11-29].
- Morphise's navigation restyle already finds this group by the same selectors and tags it with `data-morphise-nav-*` attributes, removing them all when off [verified: client/polish/web/sidebar-navigation.ts:9-12,53-133].
- DOM watching is shared through `watchDom` with a 250ms settle pass [verified: client/polish/web/dom.ts:137-209].
- Prefs live in `polishSchema` (optional keys) mapped to defaults in `polishPrefs` [verified: shared/polish/prefs.ts:42-50,198-208].

## Options considered

| Aspect | CSS-only rail on tagged elements | Rebuild rail in a portal that clicks Paseo's buttons |
| --- | --- | --- |
| How | Tag the nav scroll, its column and rows; CSS turns the sidebar border box into a row with the nav as a fixed-width column | Hide Paseo's rows, render Morphise icons that call `.click()` on them |
| Fit | Same mechanism as today's navigation restyle; Paseo keeps owning press, active state and keyboard | Duplicates icons and active state; must mirror every plugin row |
| Gives up | Labels hidden visually (kept as `aria-label` and tooltip) | Exact Paseo behavior; more code |
| Cost/risk | Small; one CSS block and one tagger | Larger; drift between copies |
| Completeness | 8/10 | 6/10 |

RECOMMENDATION: CSS-only rail, because Paseo's own buttons keep their behavior, focus and selection, and turning it off removes only attributes.

## Decision

- New pref `sidebarRail` (boolean, default off) [proposed: agent]. Shown under Sidebar navigation; when on, the existing layout, tile height and alignment choices are hidden because the rail replaces them.
- The rail tagger finds the desktop border box as the nearest ancestor of `[data-testid="sidebar-nav-scroll"]` that also contains `[data-testid="sidebar-footer"]`. It applies only when both exist and the box is wider than 240px; otherwise it tags nothing (phones and narrow overlays keep Paseo's sidebar) [proposed: agent].
- Layout: the border box becomes a CSS grid with a 52px rail column and a content column. The chrome row, nav scroll and separator go in the rail; the view slot, callout and footer stay in the content column [proposed: agent].
- Footer stays where it is. Reason: its buttons (Add project, Usage, Hosts, Help, Settings) use an overflow menu that measures row width; moving them risks breaking that menu. Deferred as a follow-up.
- Rows show only their icon (label text hidden with a visually-hidden rule, not `display:none`, so `aria-label` and screen readers keep it). A tooltip uses the row's existing `aria-label` via `title` on the button [proposed: agent].
- Trailing counts (Quick Chat, Workbench) render as a small badge on the icon's corner.
- The existing navigation restyle is skipped while the rail is on, so the two never tag the same group.

## Cost and scope

About 2 hours (assumption; similar to the v0.65-v0.73 navigation restyle releases, which were each one sitting). Cut first: count badges. Never cut: the width guard and full cleanup. Blast radius: Paseo's sidebar DOM on desktop/web while the pref is on; the Sidebar navigation settings section. Undo: turn the pref off (removes every attribute and the style sheet).

## Design

```text
Today                               App rail on
┌───────────────────────┐           ┌────┬──────────────────┐
│ chrome row            │           │ ch │ view slot (list)  │ <-- changed: full height
│ nav-scroll (rows)     │ --->      │ 🔍 │                   │
│ nav-separator         │           │ ＋ │                   │
│ view slot (list)      │           │ 💬 │                   │
│ callout               │           │ ▦  │ callout           │
│ footer                │           │ 🗓 │ footer            │
└───────────────────────┘           └────┴──────────────────┘
                                      ▲ rail <-- new (nav-scroll restyled)
```

1. Safe defaults: off by default; missing key means off.
2. Contract: compatible additive pref key; older Morphise ignores it (tolerant schema).
3. Quality: no measurable performance change; one extra tagging pass per settle (250ms throttled).
4. Reliability: n/a, no stored data or live service.
5. Threat model: n/a, no new input, auth, secrets or network.
6. Views: diagram above.
7. Observability: none needed in a live system; if selectors stop matching after a Paseo update, the rail simply does not apply and Paseo's sidebar shows normally.
8. Accessibility: buttons keep role, `aria-label`, `aria-selected` and keyboard focus; hidden labels stay readable by screen readers; tooltips via `title`; 36px pointer targets (above the 24px floor, WCAG 2.2 2.5.8). Design sources: references/design/ADAPTATIONS.md, impeccable/WORKFLOW.md, impeccable/reference/craft-floor.md.
9. Experiments: n/a.
10. Prerequisites: Paseo 0.18.1 DOM (verified in the shipped bundle).
11. Edge cases: no nav rows (Paseo hides the block; no rail), many plugin rows (rail scrolls inside its own column), narrow sidebar (guard), sidebar resize (re-evaluated on settle), selected row, Paseo update changing selectors (fails to normal sidebar).
12. Leverage: walked through stacked, split, tiles and rail-on/off transitions on paper; the rail-on path skips the navigation tagger entirely.
13. Margins: 52px rail = 36px button + 8px padding each side; 240px guard sits above Paseo's minimum desktop sidebar width (an assumption; verified only that narrow overlays exist).
14. Growth: moving footer icons into the rail is the natural next step if M wants it.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation / detection |
| --- | --- | --- | --- |
| Paseo update changes selectors | Medium | Rail stops applying | Fails to normal sidebar; browser test pins the structure |
| Rail and navigation restyle both tag | Low | Broken layout | Navigation tagger returns early while the rail is on; tested |
| Desktop drag region overlaps rail | Medium | Window drag on icons | Chrome row stays in the rail column; checked in the real app |
| Labels lost for screen readers | Low | Accessibility | Visually-hidden rule, `aria-label` kept; tested |

## Acceptance criteria

- Given the rail off, when the sidebar renders, then no `data-morphise-rail*` attribute exists and the layout is unchanged.
- Given the rail on and a desktop-width sidebar, then every visible nav row is in a left column at most 52px wide, shows only its icon, and the list starts at the top of the content column.
- Given the rail on, then each row keeps `role="button"`, its `aria-label` and `aria-selected`, and pressing it still runs Paseo's action.
- Given a sidebar narrower than 240px, then no rail is applied.
- Given the rail is turned off at runtime, then every attribute and the style sheet are removed.

## Rollout and rollback

Browser test, then a check in M's real Paseo 0.18.1 app bundle, then commit, merge, release and install. Rollback: turn the pref off, or reinstall v0.81.0.

## Parts

| File | Op | Why |
| --- | --- | --- |
| shared/polish/prefs.ts, shared/polish/prefs.test.ts | change | `sidebarRail` pref |
| client/polish/web/sidebar-rail.ts | create | tagger and CSS |
| client/polish/web/sidebar-navigation.ts | change | skip while rail is on |
| client/polish/web.register.ts | change | install the rail |
| client/forms/polish-tabs.tsx | change | setting |
| client/sidebar-rail.browser.test.ts | create | layout, a11y, guard, cleanup |
| README.md, CHANGELOG.md, package.json | change | docs, version |

### Pref and setting
- [x] Pref with default off; settings switch. Prefs test passes.

### Rail
- [x] Failing browser test, then tagger and CSS. Browser test passes on, off, narrow, overlay and with a plugin block.

### Ship
- [x] Check in the real app; full suite; commit, merge, release, install.

## Independent check

Independent: present after fixing 2 blocking, 3 must-verify; fixes applied and checked in the real app (not re-reviewed).

- Window buttons (blocking): the grid was replaced by an absolutely positioned rail. The chrome row stays full width above it and the rail starts below it (`--morphise-rail-top`), because macOS's buttons are 78px wide [verified: Paseo v0.18.1 constants/layout.ts `DESKTOP_TRAFFIC_LIGHT_WIDTH = 78`].
- Child placement (blocking): no grid, so every child keeps normal flow; the content children shift right by the rail width; the resize handle is absolutely positioned by Paseo and untouched [verified: sidebar-resize-handle.tsx:126-141]. The nav's 50% cap is overridden.
- Overlays (must-verify): the guard also requires Paseo's resize handle, which only the docked sidebar renders [verified: left-sidebar.tsx:953-960].
- Doc citation (must-verify): the sidebar-views page is at getpaseo/paseo v0.18.1 `public-docs/plugins/sidebar-views.md:11,65-66`.
- `title` cleanup (must-verify): titles are tracked and removed; a title Paseo set itself is left alone; tested.
- Notes applied: the navigation restyle steps aside only while the rail is applied, not while the setting is on; focus outline added for rail buttons.
- Found during build: plugin rows had an extra padded wrapper that misaligned icons (fixed, confirmed in the real app: 14px without the fix, 8px with it); a Botwise Bots block would be crushed into the rail, so the rail steps aside while one is shown (tested).

## Changes made

- 2026-11-30: rail, setting, navigation hand-off, rounded icon corners, README, CHANGELOG, v0.82.0. Real-app check on Paseo 0.18.1 (isolated daemon, copy of M's profile): rail 52px, six icons at x=8, list top 188 to 8 and height 550 to 730, off restored.

## Open questions

None.
