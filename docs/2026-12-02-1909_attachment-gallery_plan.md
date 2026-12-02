# Compact attachment gallery and original preview

- Date: 2026-12-02 19:09
- Status: approved; full because this adds authenticated original image reads

## Goal and current facts

Move attachments to the end of Overview, after Reminder. Show a minimal wrapping gallery of small image tiles with filename captions. Clicking a tile replaces the detail body with a large original-image view and Back to details. No Preview/Open image button rows. Current Jira preview requests thumbnails while UI stretches each to a 280px-high full-width block. [verified: client/task-attachments.tsx:23-25; client/task-detail.tsx:74-82; server/connections/jira.ts:133]

## Design and decision

Keep automatic bounded thumbnail reads for gallery tiles, 168x104px desktop and responsive narrow width. Preserve contain, not cover, to avoid cropping evidence. Add original: boolean optional default false to Jira preview input; old callers keep thumbnail behavior. Original=true uses fixed same-site /rest/api/3/attachment/content/{id}?redirect=false, with same issue membership, identity, redirects refused, Accept */*, 7-second deadline and raster validation. Original streamed limit 10MiB (gallery 2MiB); output cap increased compatibly to 14,000,000 characters. Metadata size over 10MiB rejects before content download; no oversized original auto-fetch.

Viewer remains in the existing detail modal, not a second focus trap. It replaces the body with Back to details, filename and contain image up to 65% viewport height. Gallery stays mounted hidden while viewer is active to preserve loaded thumbnails/state; originals are query-owned with gcTime 0 and removed on viewer close. Three-read queue applies; full reads are explicit only. GitHub large view uses the same original upload URL; no daemon token forwarding. Image bytes cannot gain resolution if source is inherently low resolution; do not claim all blur eliminated.

Compare: enlarging thumbnail costs no fetch but cannot restore lost detail (rejected). Explicit original read costs one bounded authenticated GET and gives actual source pixels (selected). No new dependencies/persistence/vendor mutations. Rollback supported release v0.92.1. Existing Markdown inline images remain unchanged; gallery is moved at the owning Overview composition.

## Acceptance and tests

1. Gallery follows Reminder, wraps into compact 168px tiles, no Preview/Open image buttons.
2. Clicking thumbnail shows larger original view with Back; Back restores same gallery; keyboard button semantics.
3. Original Jira request uses content endpoint only after click, preserves membership/identity/redirect guards, rejects declared/streamed >10MiB.
4. Original bytes distinct from thumbnail in browser/server test; errors explicit with Retry, no silent thumbnail fallback.
5. Typecheck, targeted and full Morphise tests, independent review, patch release 0.92.2, merge/push/local update/registry PR. Native and real vendor pixels remain unverified unless checked.

## Scope, risks and cost

client/task-detail.tsx, task-attachments.tsx, shared/connections.ts, server/connections/jira.ts and attachments.ts, existing tests and docs/version. Estimate 45 minutes (assumption). Main risks are memory, stale originals and oversized downloads: 10MiB stream cap, explicit original fetch, ephemeral query cache and scoped keys. Requests and thumbnails remain read-only. No public HTML or new credential destination.

## Independent check

Fresh independent review found one blocking mismatch and two verification gaps. Fixed viewer ownership at the detail composition layer: normal body hides during original view, Back restores mounted gallery, image height follows 65% viewport height. Explicit original reads now take priority over queued thumbnails, retaining three active reads. Added queue-order regression, distinct browser thumbnail/original fixtures, original-content endpoint test, metadata-size rejection, exact 10MiB response-schema acceptance and streamed overflow. Applied, not rechecked by reviewer. Actual transport at the maximum size and real vendor/native rendering remain unverified; schema acceptance is not claimed as a transport test.

## Changes made

Implemented compact 168x104px desktop gallery after Reminder, clickable original-image viewer, viewport-relative image sizing and priority original reads. Jira original flag is optional and uses the fixed authenticated content endpoint; thumbnails retain existing behavior and 2MiB limit, originals use 10MiB. Final typecheck and whitespace check pass. Full suite: 204 files passed, 3 skipped; 1,538 tests passed, 24 skipped; 23.02 seconds. Tests added alongside implementation, not claimed red-first. Release/local activation/registry submission follow this verification.

## Open questions

None. Autonomous implementation and delivery remain authorized.
