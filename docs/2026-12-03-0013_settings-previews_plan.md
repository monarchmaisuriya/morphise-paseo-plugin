# Complete settings previews and discovery

- Date: 2026-12-03 00:13
- Status: in progress (delivery), full because every settings page is user-facing. Implementation authorized to completion without further prompts.
- Repos: morphise. Folders: client settings/forms, shared settings directory, documentation and release metadata.
- Subagents: independent plan and final diff checks only.

## Context and problem

Settings must let someone find a feature and understand the effect before deliberately changing it. Preserve every existing control, saved value, validation rule, save owner, reset and action. No demonstration may run a shell, contact a vendor, enable a watcher, download an icon set or submit an agent prompt.

## Goals / Non-goals

- Every registered settings page is searchable, including Auto-fix and loader/spinner synonyms.
- Every settings section has either an existing visual preview, a new local visual sample, or an explicitly labelled behavior explanation/current-choice summary for nonvisual operations. Do not describe a value list as a pixel-accurate preview.
- Visual groups stay together, with nearby previews. Loaders become a named section near the start of Look, with all variants visible and explicit restyle dependency.
- Success metric: all registered pages have directory coverage and every settings section has documented preview coverage before release on 2026-12-03.
- Guardrail: zero removed controls/setting keys, zero new preview-triggered host mutations or external requests.
- Non-goals: new settings storage, save semantics, global Paseo redesign, replacing real renderers, auth changes, feature removal, unrelated formatting, production changes.

## What is true today

- Profile screens share a draft, validation, autosave and conflict/discard controls. Preserve them. [verified: client/forms/fields.tsx:346-445]
- Main registration wraps 13 pages in search; independently registered Status bar and Auto-fix do not use that wrapper. Quick Chat owns its search wrapper. [verified: index.client.tsx:322-345; client/status-bar.tsx:98-138; client/auto-fix.register.tsx:59; client/quick-chat-preferences.tsx:35-44]
- Directory indexes 15 pages, omits Auto-fix and loader synonyms. [verified: shared/settings-directory.ts:1-17]
- Chat, Messages, Pages, Look, Agents and the General steps card already have samples. Reuse rather than replace them. [verified: client/forms/tabs.tsx:550-615,677-680,846-851; client/forms/polish-tabs.tsx:96-100,197-201,290-294; client/forms/agents-tab.tsx:127-149]
- Loader controls are inside conditional Restyle content after reply width. [verified: client/forms/polish-tabs.tsx:247-278]
- Sidebar status already previews all states and supports reduced motion in web CSS. [verified: client/forms/sidebar-status.tsx:28-38]
- Settings fields own their values/callbacks. Section children describe labels, values, options and hints; presentation may summarize these nodes but must never execute components or callbacks to obtain a preview. [verified: client/forms/fields.tsx:52-106,238-267,448-464]
- Assumption requiring tests: a section-level current-choice inspector can recognize direct settings elements and fragments without mounting descendants. Unrecognized components must be omitted, not executed; dedicated samples cover those sections.

```text
Selected host settings / shared draft (unchanged)
  -> settings controls and validation (unchanged)
  -> local section previews and current choices (new)
  -> existing save path only after actual edits (unchanged)
```

## Options considered

| Aspect | Separate demo application | Extend existing settings surfaces |
| --- | --- | --- |
| Mechanism | Parallel mock settings and previews | Reuse real renderers and add local samples beside real controls |
| Fit | Duplicates the settings tree | Keeps existing forms and save boundaries |
| Gives up | Fidelity and one owner | Exact simulation of external behavior |
| Cost/risk | High drift and large rewrite | Moderate, limited to client presentation |
| Failure condition | Mock diverges from settings | Missing preview coverage, caught by inventory/tests |
| Evidence | Existing real previews above | Existing wrappers and fields above |
| Completeness | 5/10 | 9/10 with external behavior explicitly explained |

RECOMMENDATION: extend existing surfaces to preserve behavior and minimize duplicate ownership.

## Decision

- [decided] Preserve every feature, setting key, validation, callback and storage owner.
- [decided] Use real current draft values for visual samples; synthetic data for commands, tasks and agents. Never run actions for a preview.
- [proposed] Add a shared settings-section presentation component with a current-choice summary derived only from explicit direct child props. Only supplementary summaries collapse. Controls and local validation always remain mounted and visible; no persistent collapse settings.
- [proposed] Add dedicated local visual samples for sidebar rows, custom controls/commands/prompts, status bar and Quick Chat; reuse existing Chat/Look/Pages/Agents samples. Show behavioral examples for nonvisual features and connection/setup actions.
- [proposed] Use the shared directory for all independently registered pages, add categorized navigation and clear scope text without changing screen IDs.
- [decided] Keep local plan files; no cleanup/delete step. Release and registry submission are authorized after verification.

## Cost and scope

Estimated budget: 2-4 hours with reassessment after the shared presentation trial (assumption, not a guarantee). One focused implementation cycle (assumption: no comparable measured UI rewrite found). Main cost is synthetic browser coverage across pages. Scope is client presentation and directory metadata; no server, dependencies, schemas or migrations. If time grows, reduce decorative fidelity, never coverage, safety or controls. Changes are reversible by a follow-up restoring previous client presentation with stored records untouched.

## Design

Use the established theme, kit, spacing and React Native primitives. No new visual system. References: design/ADAPTATIONS.md, design/impeccable/WORKFLOW.md, reference/shape.md, reference/clarify.md, reference/craft-floor.md under the orchestrator skill.

1. Safe defaults: no stored config added; all groups initially open; previews read-only.
2. Contracts: compatible screen IDs and saved settings unchanged. Internal optional preview props only.
3. Quality: at 390px and 1280px, light/dark, preview content stays within its frame. Expanding/collapsing keeps input state; keyboard activation works; no preview submits RPC/actions. Only the active page's samples mount.
4. Reliability: existing persistence/retry/conflict handling unchanged. Release gate is no regression in those tests, not an invented production reliability target.
5. Threat boundary: user text -> native Text in local preview; no HTML/CSS evaluation or link opening. Secrets never enter summary data. Credentials sections get fixed example/help text only. Test with synthetic secret canaries.
6. Views: plugin client adds section presentation and samples; daemon stays unchanged. Data flow is shown above.
7. Observability: visible preview labels, prerequisite notes and existing save errors. Any unexpected preview mutation, lost control or render exception aborts release.
8. Accessibility: target WCAG 2.2 AA, named controls, expanded state, readable theme colors, keyboard operation, 200% zoom and reduced-motion checks. Do not claim native-device verification from web tests.
9. Experiments: n/a, no A/B test or telemetry.
10. Prerequisites: installed SDK 0.18.2, existing React Native Web/Playwright test harness. Public plugin reference checked; installed declarations are the matching-version contract because public docs include unreleased additions.
11. Edges: empty lists show a labelled empty example; invalid values show validation instead of interpreting code; long text wraps/clips within samples; offline/error screens retain Retry/Reset; no guessed connection success. Concurrent saves use unchanged owners.
12. Shared presentation scenarios: Look/restyle off, Sidebar/device values, Commands/empty list, Connections/secret fields, Auto-fix/saving, Advanced/invalid profile. Preserve all before collapsing anything.
13. Margins: sample lists may be visually bounded with an explicit count, never truncate the actual editable list. No runtime capacity changes.
14. Growth: section summary understands public settings props, not feature IDs. Add explicit specialized samples only where meaningful.

### Coverage inventory

| Page | Preview/feedback to retain or add |
| --- | --- |
| Status bar | Local sample bar using selected size, display, grouping, order, color; behavior notes for refresh/actions/unavailable |
| Layouts | Active/editing layout names and section current choices; copy/remove explanations unchanged |
| General | Existing steps sample; behavior summaries for Workbench/Activity/updates |
| Connections | Fixed safe connection workflow examples; no secrets or test requests from preview |
| Sidebar | Synthetic rows plus current grouping/row/ordering choices; device appearance sample; existing focus controls |
| Agents | Existing real card/row sample; board and title behavior summaries |
| Chat | Existing real chat renderers; section current-choice summaries |
| Messages | Existing sample chat; local behavior summaries for Run, selection, hover, rich text |
| Pages | Existing page sample; browser installation remains deliberate |
| Look | Existing window sample; loader gallery near controls; status previews; navigation/header summaries |
| Buttons | Local labels/icons/menu/control samples; never invoke actions |
| Commands | Slash/menu/preset examples with action explanations; never dispatch |
| Prompts | Draft prompt example; no composer insertion |
| Advanced | Read-only explanation of document scope/validation, no executing JSON/CSS |
| Quick Chat | Local conversation sample with width/density/descriptions; no workspace creation |
| Auto-fix | Local trigger/attempt/queue scenario reflecting settings; no enable/check/send |

## Risks and mitigations

| Risk | Likelihood / impact | Mitigation | Detection |
| --- | --- | --- | --- |
| Summary misses nested components | Medium / incomplete explanation | Dedicated examples + coverage inventory; never execute components to inspect | Section tests |
| Disclosure unmounts input and loses unsaved text | Medium / high | Keep children mounted when collapsed | Typed-input browser regression |
| A preview performs a real operation | Low / high | No action callbacks in samples | Zero mutation canaries |
| Sensitive values appear in preview/search | Low / high | No saved-value search; skip secure fields and connection values | Canary assertion |
| Theme/compact layout overflows | Medium / usability | Wrapping and bounded samples | Width/theme matrix |

## Acceptance criteria

- Given registered settings pages, when searching loader, spinner or autofix, then the relevant page is returned, and no page is missing from the directory.
- Given settings sections, when reading/collapsing them, then current choices remain understandable and all original controls/actions remain accessible.
- Given a typed input, when its section is collapsed/reopened, then its text and validation remain intact.
- Given changed visual choices, when inspecting the local preview, then shared-draft previews reflect the existing draft; immediate-save screens reflect confirmed saved values, and neither introduces an action.
- Given restyle disabled, when opening Look, then loader examples and their prerequisite are findable without turning anything on.
- Given credential/custom CSS/JSON text, when previewing/searching, then no execution, external request or secret reflection occurs.
- Given 390/1280px light/dark and reduced motion, then samples fit their containers and animations respect reduced motion.
- Given verification passes, then release exact tested commit, activate locally, validate registry pin and open a registry PR.

## Rollout and rollback

Implement on a feature branch based on the current released main. Preserve unrelated untracked files. No dependency installation or data migration. Gate release on targeted tests, full suite, typecheck, whitespace check, independent diff review and browser render checks. Last safe state is v0.93.0. Abort for missing controls, preview side effects or failed tests. Rollback is updating the managed local plugin to that prior release; stored settings are unchanged. No cleanup deletion or live feature opt-in.

## Parts

| Path | Operation | Reason |
| --- | --- | --- |
| shared/settings-directory.ts and its test | change | Complete searchable grouped feature inventory |
| client/settings-directory.tsx | change | Grouped discovery and concise page context |
| client/settings-section.tsx (new) and tests (new) | create | Section disclosure, explicit nonsecret current choices, local behavior explanations |
| client/forms/fields.tsx, tabs.tsx, polish-tabs.tsx, agents-tab.tsx, connections.tsx, sidebar-status.tsx, sidebar-focus.tsx | change | Wire shared section presentation and retain controls |
| client/forms/previews/settings-preview.tsx (new) and tests (new) | create | Read-only synthetic sidebar/control/command/prompt examples |
| client/status-bar.tsx, quick-chat-preferences.tsx, auto-fix/settings.tsx, auto-fix.register.tsx | change | Independent settings preview and discovery coverage |
| README.md, OVERVIEW.md, CHANGELOG.md, package.json, package-lock.json | change | Usage instructions and next release metadata |

### Shared discovery and presentation
- [x] Test missing directory topics, section inspection safety, disclosure and input retention before implementation. Done: meaningful failures then green.
- [x] Implement grouped directory and safe shared section presentation. Done: no control or action removal; errors and focus behavior covered.

### Complete local previews
- [x] Add dedicated samples and loader gallery, wire per-section current choices/behavior notes. Done: every inventory row covered and preview side-effect canaries pass.
- [x] Exercise actual rendered settings samples at desktop/phone widths and light/dark. Done: no uncaught render errors/overflow; values update in preview.

### Verify and deliver
- [x] Independently review final diff and fix valid defects. Done: no unresolved blocking findings.
- [x] Typecheck, full test suite, whitespace check, docs and exact version release. Done: print verification evidence.
- [ ] Commit, merge, release, activate exact local pin and submit validated registry PR. Done: local running revision and PR URL recorded.

## Independent check

independent: present as is, 4 applied not re-checked. Findings: (1) fixed pre-save ambiguity by preserving existing draft/saved ownership; (2) section baseline recorded below; (3) removed control disclosure entirely, leaving local validation visible and inputs mounted; summary inspector only traverses existing children and only reflects boolean values or matching select labels, excluding secure/text inputs; (4) harness is client/settings-previews.browser.test.ts plus existing client/status-bar.browser.test.ts and client/auto-fix/panel.browser.test.ts, using MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules and PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright. Browser run passes. Time budget added. Rubric violations addressed; applied, not re-checked.

## Changes made

None.

## Open questions

No unresolved decisions. Detailed presentation choices use the confirmed direction and remain reversible.


## Section baseline and preservation

Existing fields and callbacks are retained, except the loader selector is replaced by the same complete enum presented as selectable labelled gallery buttons. Loader color/size/speed/direction/stroke/custom/reset are moved intact out of conditional Restyle controls. All other conditional visibility remains unchanged.

- Layouts: Active layout, Layouts list including duplicate/reorder/remove: layout behavior example plus names/counts.
- General: Steps card and existing preview; Workbench, Activity, Updates: behavior examples and current choices. Credits stays informational and unchanged.
- Sidebar: Morphise sidebar view, Rows, Chats: synthetic profile sidebar plus current choices. Look on this device, Sidebar tabs, Your groups, Auto-archive, Reminders and Remind me choices: behavior examples, current choices and original list editor. Device styling example is explanatory, not a pixel-accurate replica.
- Agents: Agents tab/Cards/Preview: existing real card/row preview. List and lanes/Phone: behavior examples and choices. Generate a title: local provider/model explanation; no generation.
- Chat: Chat rows, Tool calls, Folding, Long output, Thinking, Notices, Look, Turn recap, Phones, Hidden rows, Experimental: existing real preview and current choices; unsupported native styles remain explicitly scoped.
- Messages: Selection bar, Pictures, Hover previews, Tables, Commands, Diagrams, Rich text: existing preview plus choices; Commands adds execution-free behavior note.
- Pages: Preview, HTML pages/browser install: existing sample and explicit existing installation actions.
- Look: Theme and existing window preview; new loader gallery; Sidebar status indicators existing state previews; Sidebar navigation/Workspace toolbar/Screen header behavior notes and choices; Restyle retains dependency toggle, window/reply/icon controls; Style layer/Hidden parts get no-execution notes. CSS never interpreted by new examples.
- Buttons: Sidebar header/footer, workspace buttons, message pills/controls, nested menu/option editors: filtered labels/count example and per-action behavior example. Existing list actions retained.
- Commands: Slash commands, Command Center, workspace presets, metadata editor: labels/counts/action examples and preset behavior note; all editors retained.
- Prompts: title/star/order example plus original text and list editor. Does not insert content.
- Connections: GitHub/Jira fixed explanation only; secret values never inspected. Existing connection save/test/disconnect retained.
- Advanced: fixed document/validation explanation; original editor unchanged.
- Quick Chat: availability/startup/appearance/storage/privacy: local width/density/description sample and behavior example; original records and actions retained.
- Status bar: appearance/items/order/reset: sample reading display plus behavior notes honestly distinguishes wrapping sample from real More/group placement.
- Auto-fix: Polling/Triggers/Behaviour/Custom instructions: settings-derived synthetic scenario plus existing explicit instruction Save. Direct-render tests without directory provider retain original host sections.

Loading/error/reset/retry/save-conflict branches remain in their original owners. New summaries never hide them. Traversal does not invoke custom components, render props or callbacks. List preview bounds are labelled and never bound the actual editor.


## Final review and verification

Independent final diff review found two must-verify items: preview CSS had global loader selector overlap, and the original browser fixture did not exercise the real form owner. Both applied, not re-checked by another reader. Preview CSS now restricts overlays to data-cp-tile and dots to an explicit preview marker. Updated browser test asserts a separate non-preview loader remains unchanged. It also mounts createFormScreen with the real createDraftStore/useAutoSave, instruments settings saves, confirms no saves from mount/summary/preview, and verifies an invalid actual draft keeps validation/discard and sends no save. Targeted browser test passes. Existing Auto-fix, Quick Chat and Status bar rendered regressions pass after updating the Status bar host UI boundary stub. No setting/storage schema or backend changes.

Read the generated 390px light-theme screenshot: gallery wraps without horizontal scrolling, White samples use a dark theme-derived contrast surface, long labels wrap, and no control group is removed. This capture covers new samples, not every native platform or actual host widget styling. Native-device verification not performed.

No delivery step is complete until its recorded result below is added; checked tasks above represent implementation readiness, not an unrecorded release claim.

Final verification: npm run typecheck PASS; git diff --check PASS; full suite with explicit UI runtime and Playwright PASS: 215 files passed, 3 skipped; 1,592 tests passed, 24 skipped; 24.85 seconds. Component/actual shared-form browser coverage ran; not every profile tab was rendered as a whole, and no native device was tested. Discovery regression observed failing before index fix. Initial inspector test had a module setup failure, not behavioral red; browser behavior tests first passed after fixing their keyboard-state assertion, so no red-before-green claim is made for all preview behaviors. This test-development deviation is retained explicitly. Existing control/save code preservation was additionally inspected in the diff.
