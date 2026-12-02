# Connected item attachments

- Date: 2026-12-02 16:15
- Status: approved; full because this adds authenticated attachment reads
- Scope: shared/connections.ts; server/connections/{jira,github,register,attachments}.ts and tests; client/task-attachments.tsx, task-detail.tsx and browser test; README/OVERVIEW/CHANGELOG/version

## Context and goals

Show real attachment names and image previews in GitHub/Jira item details instead of generic Jira media placeholders. Success: both services list attachments and a user can preview a supported raster image or explicitly open a file. Guardrail: no credentials sent to the client or arbitrary hosts, no upload/delete, no new attachment-card download merely from opening a list. Existing GitHub Markdown inline-image loading remains unchanged and can request remote images on open. Check on 2026-12-02.

## Current state

Jira detail fetches description without attachment field and replaces ADF media with generic placeholders. GitHub returns raw issue body. RemoteDetail has no attachment list. [verified: server/connections/jira.ts:107-119; jira-description.ts:35; github.ts:104-109; client/task-detail.tsx]

## Options and decision

| Aspect | Direct authenticated client images | Daemon Jira preview and GitHub source links |
|---|---|---|
| Credentials | Requires browser login or exposed headers | Saved Jira token remains daemon-only |
| Fit | Fails private Jira images in other clients | Existing connection identity and fixed endpoints |
| Cost | Small UI but unreliable access | New bounded preview RPC and list UI |
| Risk | Credential handling and cross-origin failures | Bounded binary transfer, explicit preview |
| Completeness | 4/10 | 9/10 |

Decision: compatible optional attachments arrays on both detail outputs. Jira metadata contains id/name/mime/size and a same-site content link constructed from the saved site and numeric id, never trusting vendor-supplied absolute download URLs. Preview RPC accepts key, connection identity, attachment id; re-fetch issue attachment metadata and prove membership, then GET the fixed thumbnail endpoint with redirect=false and fallbackToDefault=false and saved credentials, redirects refused. Read body incrementally with 2MiB cap, 7-second timeout, accept PNG/JPEG/GIF/WebP magic only, return data URI. No disk cache. No raw token in errors. Unsupported/oversized images keep file link and truthful preview error.

GitHub attachments are recognized from description links to exact GitHub upload hosts/paths (github.com/user-attachments/assets or files; user-images.githubusercontent.com, private-user-images.githubusercontent.com). No token is exposed or forwarded. Image previews load the explicit source URL in the client on demand; auth failure leaves original browser link. External arbitrary links are not attachments. No comments/history fetch. Metadata extraction bounded to 100 unique attachments and must disclose truncation. Jira metadata also caps displayed attachments at 100 with explicit count/limit. Public metadata fields do not change existing edit fields or descriptions.

## Design and risks

Overview gains Attachments between Description and Reminder. Compact wrapping file cards show name/type/size, Open file, and Preview image for raster files. Preview uses contain sizing, max 240px height, accessible image label, loading/error and close-preview state. Errors do not block reminders. Query identity includes host/account scope and source reference. Native primitives and current tokens only; no new dependencies. Design sources: orchestrator design adaptations/craft floor and Paseo design/Markdown docs.

Trust flow: selected item -> validated RPC -> saved-site fixed Jira endpoint -> bounded binary -> data URI -> Image. GitHub explicit preview -> allowlisted public upload URL -> client Image, no daemon credentials. Threats: forged id prevented by issue membership; changed connection prevented by identity check; redirect credential leak prevented by redirect=error; memory abuse bounded while streaming; executable image formats excluded; private images remain visible only to connected clients authorized to the plugin, memory-only query cache.

Empty attachments: No attachments. Old response without metadata: attachments unavailable until refresh/update, not false empty. Unsupported types: open original only. Retry is explicit; no blind vendor mutations. Cancel/unmount hides preview; no new background watcher. Existing settings/reminders unaffected. Reversibility: remove compatible fields/UI; no persisted data migration. Expected traffic: metadata with detail read, one explicit preview at a time per card; maximum body 2MiB, maximum 100 cards, no bulk download. Future comment attachment enumeration is separate work.

## Acceptance and parts

1. Metadata/extraction: unit tests for exact hosts, unsafe URLs, dedup/limits and file labels. Jira detail returns validated metadata without exposing credentials. Existing detail consumers unchanged.
2. Preview: tests prove membership/identity/redirect/type/size guards, bounded body read, no fetch for outsider attachment. UI lists both services, explicit preview/open actions, error recovery, no initial download.
3. Review and delivery: typecheck, targeted browser and full Morphise suite, independent review/fixes, minor release 0.92.0, merge/push, supported local update, registry PR. Keep plan. Abort release on failed auth/ownership guard or regression; rollback supported plugin update to v0.91.1, never daemon restart.

## Cost, observation and limits

Estimate 1-2 hours (assumption), dominated by authenticated preview tests. Inline preview status/error is the observable signal. No new service SLO; release gate all targeted tests passing. No A/B experiment, new config, schema migration or permission changes. Existing runtime platform access retained. Vendor network reads only; no production writes. Real private GitHub auth and native devices may need external verification and must not be claimed as tested.

## Independent check

Independent plan check found GitHub inline Markdown images bypass any global no-download promise. Response: preserve existing user-requested formatted Markdown and explicitly narrow the promise to the new attachment-card preview path; no new credential-bearing arbitrary URL downloader. Found Jira thumbnail default-icon fallback: fixed with fallbackToDefault=false, assertion covers it. No remaining blocking plan issue under the narrowed documented behavior.

## Changes made

Implemented compatible attachment metadata on GitHub/Jira detail outputs, named attachment cards and explicit previews. Jira previews revalidate connection and issue membership, use fixed same-site thumbnail URLs with both redirect and fallback disabled, enforce a streamed 2MiB limit and raster signature checks. GitHub description upload extraction uses exact hosts and deduplicates; 100-file display cap retains total. Jira media placeholders are omitted only when actual metadata exists. No persisted schema changes or vendor mutations.

Independent code review found no confirmed blocking defect and two must-verify gaps. Added controlled multi-chunk overflow/cancellation, an abort-aware stalled body test (7-second deadline observed), and a deferred preview close/reopen browser check. All targeted checks pass; no speculative lifecycle code was needed because keyed detail ownership prevents late completion populating a reopened selection. Applied, not rechecked by reviewer.

Verification: typecheck and whitespace check pass. Final full suite: 203 files passed, 3 skipped; 1,532 tests passed, 24 skipped; 22.28 seconds. Browser checks GitHub preview with intercepted synthetic image, Jira preview success/error/open fallback, no preview RPC on opening details and late-response isolation. A full-suite row-geometry assertion failed when rectangles were read in separate browser calls; capture now reads both in one layout snapshot, keeping the same 2px limit. Targeted and full suite pass after that change; no claim of exhaustive flake elimination. Real private GitHub authentication, real Jira thumbnail delivery and native-device rendering are unverified. Tests were added alongside implementation, not claimed red-first; existing GitHub exact-response test failed on added metadata fields before its compatible expectation was updated.

## Open questions

None. Execution and publishing are delegated.
