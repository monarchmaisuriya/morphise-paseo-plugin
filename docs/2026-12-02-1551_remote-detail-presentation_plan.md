# Remote detail presentation correction

- Date: 2026-12-02 15:51
- Status: approved; full because this corrects shipped UI and adds a compatible Jira detail field
- Scope: Morphise client/task-detail.tsx, client/web.ts, server/connections/jira.ts, shared/connections.ts, Jira description converter/tests, existing browser tests, docs/version metadata

## Context and problem

Connected-item descriptions must be readable formatted content in a spacious dialog with recognizable service marks. The current header passes a string as ReactNode, descriptions use Text, and the host card defaults to 520px. [verified: client/task-detail.tsx:55-65; paseo/packages/app/src/plugins/react-native/modal.tsx:18-24; paseo/packages/app/src/components/adaptive-modal-sheet.tsx:92-96]

## Goals / Non-goals

Success: graphical GitHub/Jira header marks, host Markdown for GitHub, preserved paragraph/list/mark structure for Jira, desktop width up to 960px within viewport. Check on 2026-12-02. Guardrail: zero changes to unrelated modal widths or vendor mutation behavior. No Paseo source edits, dependency additions, rich-text editing or attachment fetching.

## What is true today

Modal.icon is rendered content, not an icon identifier. Markdown is a public host component already used by Morphise. Modal.Content exposes body styling but no card-width prop. Jira detail flattens ADF into text, joining nested block paragraphs incorrectly. [verified: installed @getpaseo/plugin/dist/client/ui.d.ts:5-23,154-158; client/inbox.tsx:80; server/connections/jira.ts:113-118; paseo/public-docs/plugins/reference.md:903-956]

## Options considered

| Aspect | Replace host dialog | Scoped desktop width adapter |
|---|---|---|
| Mechanism | Own overlay/focus/keyboard | Keep host; mark detail body and style its containing dialog |
| Benefit | Arbitrary sizing | Preserve host dismissal, focus and native sheet |
| Cost | Large accessibility/lifecycle implementation | Small desktop selector, host DOM sensitivity |
| Failure | Duplicated focus machinery | Width falls back if host removes role/markup |
| Completeness | 6/10 | 9/10 |

Recommendation: scoped adapter because the installed plugin API cannot size the card; body-only width would overflow the header/card. Keep all DOM/CSS in client/web.ts. No global dialog selector without the owned marker.

## Decision

Use ServiceIcon in every remote task modal header; use the existing Icon component for nonservice forms. Use host Markdown for GitHub. Add optional descriptionMarkdown to Jira detail while keeping description and richDescription unchanged for existing edit callers. Convert Atlassian Document Format to Markdown server-side, preserving blocks, headings, lists, code, emphasis, links and tables, with literal escaped text and unsupported content labels. No remote HTML execution. Native remains host-owned, width change desktop/web only. Keep prior autonomous build/review/publish workflow.

## Cost and scope

Estimate 45-90 minutes, assumption. Risk is markdown semantics and host-specific width selection. Reversible code and optional field; old clients ignore it. Shared task persistence, reminder operations and remote mutations untouched.

## Design

Remote input -> server format conversion (Jira only, changed) -> host Markdown (changed) -> host Modal with graphical header and scoped width (changed).

Use existing design system, orchestrator design adaptations/craft floor and Paseo docs/design.md, docs/markdown-renderer.md. No launchers or new design files. Empty description remains explicit; failed reads retain retry/reminders. Width target min(960px, viewport minus 48px), no mobile overflow. No new configuration/auth/dependencies. Compatible optional RPC output only, no migration. Network remains existing vendor reads; renderer may follow explicit links and host Markdown image rules, so remote images are excluded from Jira conversion. GitHub Markdown retains normal host rendering behavior. Test escaped content/unsafe links, empty/unknown nodes and representative formatting.

Reliability/observation: inline read errors unchanged; conversion unknown nodes produce visible text rather than crash or execute content. No new live-service reliability target. Host API width capability is missing; adapter fails back to narrow modal, never unrelated global changes. No experiment. Capacity unchanged. Extend via supported host width API only when available.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Synthetic host masks defects | Test icon ReactNode and default 520px host card, assert adapter expands it |
| Jira formatting lost | Converter tests for blocks/marks/lists/code/links/tables |
| Unsafe content | Literal escaping, safe HTTP(S) links, no HTML render or external attachment fetch |
| Unrelated modal width altered | Owned testID selector and cleanup regression |

## Acceptance criteria

- Given remote details, header contains rendered service SVG rather than identifier text.
- Given Markdown description, headings/emphasis/code/lists use host Markdown.
- Given ADF, paragraph boundaries and supported formatting survive conversion.
- Given 1440px desktop, detail dialog width is 960px; at 390px it stays within viewport. Other dialogs retain default width, and unmount removes the rule.
- Existing reminders and protected remote forms retain their behavior.

## Rollout and rollback

Targeted red/green, typecheck, full Morphise suite, independent review, patch release, supported local update and registry pin PR update. Roll back to v0.91.0 with supported CLI if rendering breaks. Never restart daemon or edit managed checkout. Keep plan/RCA.

## Parts

1. Header/Markdown/scoped width with existing browser regression updated to reproduce failures.
2. Compatible Jira formatting converter with unit and server tests.
3. Review, full verification, docs, release/local update, registry PR.

## Independent check

Independent check: width scoping and optional output compatibility accepted. Three must-verify findings addressed: older Jira responses now render literal text; converter tests cover nested lists, multiline tables, embedded fences, literal image/HTML syntax and unsafe destinations; actual host HTML normalization was probed with escaped Jira content and preserved it literally. Actual host Markdown engine visual rendering was not run: standalone dependency resolution failed. Browser stub proves handoff to host Markdown, not its internal rendering.

Independent code review found entity decoding could alter literal Jira text/link destinations. Fixed ampersand escaping and Markdown-layer URL escaping with regression tests. Independent refutation confirmed the original defect and identified that URL percent-encoding would change query structure; replaced it with Markdown escaping. A direct probe through the installed mdast-util-from-markdown parser preserves the exact entity-shaped query separator. Browser assertions cover 960px width, default edit-dialog width, stylesheet cleanup and Jira formatted field. No open blocking findings. No user data or remote mutations involved.

## Changes made

Implemented graphical service header components across remote task modals, scoped desktop width and host Markdown rendering. Added optional Jira formatting field without changing edit fields. Final typecheck and full suite pass: 202 files passed, 3 skipped; 1,522 tests passed, 24 skipped; 20.54 seconds. Existing browser regression runs non-skipped. Fixture corrected to mirror header ReactNode and 520px default host width. Native-device and actual host focus/render checks remain unverified. Tests were added alongside implementation, not claimed red-first; browser width first failed at 962px, fixed by explicit border-box.

## Open questions

None. Width 960px chosen to provide readable prose without occupying the full desktop.
