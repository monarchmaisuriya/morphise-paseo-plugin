# Minimal inline attachment images

- Date: 2026-12-02 18:30
- Status: approved; full because attachment loading becomes automatic

## Goal and current state

Show images immediately in connected-item details, without Preview/Open button rows or MIME/size chrome. Keep nonimage files as compact filename links. Current UI requires a mutation button and Jira thumbnail requests send an image-only Accept header; a supplied screenshot shows HTTP 406. [verified: client/task-attachments.tsx; server/connections/jira.ts:133; screenshot in task request]

## Decision and tradeoff

Use query-owned image state, automatic reads, no automatic retries and a maximum of three concurrent Jira previews via a shared client queue. Query keys include item URL, Jira connection and attachment ID. Existing keyed parent lifecycle retains scope isolation. Keep daemon-side membership, fixed site, credential confinement, streamed byte cap and deadline. Correct media negotiation to Accept */*, which allows the endpoint's actual response representation while raster validation remains authoritative. The 406 mechanism remains inferred until a real read verifies it; do not claim live success from a mocked test.

| Aspect | Button previews | Inline images |
|---|---|---|
| Behavior | Extra click per image | Loads on mounting Overview |
| Cost | No new initial reads | Up to 100 images, three concurrent Jira requests |
| Fit | Rejected interaction | Requested minimal presentation |
| Recovery | Explicit button | Quiet error and Retry only on failure |

## Design and safeguards

Image area uses contain with bounded 280px height and muted filename caption. No image open links/buttons, no metadata paragraph. Nonimage file name itself is a link. Empty section omitted. Truncation remains visible only when applicable. Errors remain explicit; Retry only for failed requests. Loading placeholder reserves height. No vendor writes, dependencies or persisted data changes. Compatible RPC unchanged. Cache private data only in installation-owned query cache with gcTime 0 after unmount; no disk writes. Thumbnail bytes remain limited to 2MiB and 7 seconds. Native UI uses React Native primitives and existing tokens. Reversible by reverting UI change; no data migration.

## Acceptance and verification

1. GitHub and Jira images appear without activation; no Preview/Open image buttons.
2. Jira fetch uses */* Accept, redirect refusal and unchanged membership checks; existing fake network tests assert exact contract.
3. At most three concurrent Jira requests; queued unmounted requests do not start, query cancellation rejects safely.
4. Late response cannot appear on another selection; image failure shows quiet actionable retry, nonimages remain filename links.
5. Targeted browser/server tests, typecheck, full Morphise suite, fresh review. Publish patch release/local update/registry PR only after verification and network restoration. Real Jira 406 resolution must be reported unverified unless exercised safely.

## Scope and cost

client/task-attachments.tsx, client/attachment-queue.ts and tests, task-detail.tsx, existing browser/Jira tests, server/connections/jira.ts and docs/version metadata. Estimated 45 minutes (assumption). Main risks: request fanout, stale data and image errors; concurrency, cancellation and query identity tests cover them. Existing GitHub Markdown inline-image behavior remains unchanged.

## Independent check

Independent review found no confirmed blocker, with retry-attempt ownership and lifecycle verification gaps. Retry now starts a fresh query identity instead of remounting stale data; browser regression covers failed RPC then successful Retry. Queue tests cover cancellation and capacity release after failure. Late-close/reopen test passes but does not distinguish old/new image bytes; this remains a coverage limit, not proven isolation. Fixes applied without second review. Real Jira HTTP 406 resolution remains unverified.

## Changes made

Minimal inline images implemented with filename captions, nonimage filename links, quiet loading/error and no Preview/Open image rows. Three-read queue and abort-aware waiting prevent automatic fanout; active calls retain capacity until settlement. Final typecheck, whitespace check and full suite pass: 204 files passed, 3 skipped; 1,534 tests passed, 24 skipped; 23.12 seconds. GitHub network resolution recovered after earlier failures. Release and supported local update can proceed; no live Jira success claimed.

## Open questions

None. Local implementation continues under delegated execution; publishing network currently unavailable.
