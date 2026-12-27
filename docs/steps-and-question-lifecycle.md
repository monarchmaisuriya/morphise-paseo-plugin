# Steps reconciliation and question layout

Status: verified; shipping v0.226.3.
Session mode: minimal; execution mode: autonomous.

## Goal

Keep finished task statuses recoverable when a follow-up arrives, and preserve the current question-button appearance while putting every answer on a full row when the group cannot fit inline. Ship both fixes through the Morphise release updater.

## Diagnosis

Steps source in server/step-publication.ts reads only the active turn and rejects any earlier request token. A completion update after a new request therefore fails, and subsequent reads can omit the unfinished prior list. The displayed historical list is accurate to the last publication but inaccurate to work actually performed. No code can infer completion safely from idle state or prose. The publisher must expose previous state and allow bounded reconciliation; instructions must require the agent to reconcile actual outcomes.

Question styling in client/polish/web/restyle-css.ts uses one plain-label-only selector for both card appearance and inline layout. Any description or preview excludes the whole form from the redesign. Existing flex wrapping also permits a mixture of inline and wrapped answers. The detailed-question regression failed with radius 0px instead of 14px.

## Decisions

- Reads return latest recorded steps, their source and a reconciliation flag, while retaining the current request token.
- Older tokens remain rejected. Reads recover earlier state so the agent can explicitly reconcile it under the current request. No old-token append is allowed, because native task writers do not participate in the publisher queue. No automatic completion or unconditional carry-forward.
- Serialize calls from this publisher per chat. Native timeline writers remain independent; this queue is not claimed to serialize the entire timeline. Existing caller scope, active provider checks and permission policy remain authoritative.
- Common question appearance applies regardless of descriptions, previews or checkboxes. Only short plain radio choices get inline chips and the existing navigation behavior. No automatic submission is added.
- Measure the complete rendered answer group, not individual labels or a viewport breakpoint. On overflow, all answers become full-width rows. Observe container resize, content changes and font loading; remove observers and attributes on cleanup.
- Question implementation is web/desktop-only, as with the existing Morphise question restyling. Native clients retain their host UI.

## Acceptance and verification

- Follow-up read returns the prior list and its source, paging through older history as needed. Failed/gapped history is explicit rather than reported as no list.
- Older-token updates are rejected with actionable reconciliation instructions; the agent explicitly republishes verified statuses under the new request.
- Native latest task records are not skipped in favor of older Morphise records.
- Short answers share one row. Overflow switches every answer to full width and narrowing/widening is reversible.
- Descriptions/previews remain visible and stacked. Multiple choice, custom text, focus, forced colors, selection and manual submit remain intact.
- Targeted tests, typecheck, browser inspection and independent diff review pass before release.

## Scope and rollback

Owning files: server/step-publication.ts and tests; question-layout.ts, web.register.ts, restyle-css.ts and quick-replies.browser.test.ts. No provider or daemon patches. No automatic completion and no new permission grants. Roll back by installing the previous Morphise tag. The separately requested stopped-swarm coordinator investigation remains open.

## Shipping

Approved: commit and push this task branch, open/merge its pull request, publish the next available patch version and install it through `paseo plugin update morphise --ref <tag>`. No daemon restart. No managed source edits.

## Run state

- Steps red regression reproduced; initial targeted suite green.
- Question detailed-surface red regression reproduced; initial targeted suite green.
- Typecheck found a nullable source timestamp annotation mismatch; corrected to the publication schema's output type.
- Independent review found bounded-history loss, native-writer races and style-only layout invalidation. Added backward paging, retained strict current-token writes, and observed style changes. Tests cover recovery beyond 200 entries and style-only inline/stacked transitions. Review fixes applied, not independently re-checked.

Final verification: 32 targeted tests passed across 6 files, including actual Chromium question and Activities tests; typecheck and git diff --check passed. Workspace browser verified full-row layout at 360px and return to inline at 800px, plus detailed-choice styling. Native-device visual behavior is unchanged and was not tested.

This fixes recovery, not unattended inference: a model can still omit publication. The instruction requires milestone/final reconciliation, and the tool now supplies the prior list instead of losing it. Historical statuses are not silently rewritten.
