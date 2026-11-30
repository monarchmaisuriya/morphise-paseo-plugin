# On-demand remote task results

- Status: implemented and prepared for v0.90.0 release; full because user-facing pagination changes.
- Scope: client/task-hub.tsx, client/task-hub.browser.test.ts, shared/remote-pages.ts/tests, README.md, CHANGELOG.md.

## Context and verified cause

GitHub and Jira list views render only the current RPC response, replacing earlier rows when navigating. Continuation comes from GitHub pageInfo and Jira nextPageToken, not from row counts. [verified: client/task-hub.tsx:46-111; server/connections/github.ts:141-149; server/connections/jira.ts:179-190]

The GitHub screenshot shows 23 total results; the batch size is 25. That does not establish a missing continuation. Jira completion is also not proven incorrect from a screenshot. Do not manufacture extra pages or broaden search scope. GitHub Projects is a separate capped CLI-backed implementation, not included in this list-view change.

## Design and decision

Replace current-page cursor stacks with TanStack v5 infinite queries. A visible Load more control requests exactly one next batch; accumulated rows are deduplicated by GitHub URL or Jira key. No automatic drain or background bulk fetch. Convert failure envelopes into query errors so failed continuations can be retried without advancing the cursor or removing earlier rows. Reject cursor cycles. Query identity includes account/connection, service filters, search and refresh. Preserve existing remote mutation review.

Source: https://tanstack.com/query/v5/docs/framework/react/guides/infinite-queries, https://docs.github.com/en/graphql/guides/using-pagination-in-the-graphql-api, Jira REST v3 enhanced search documentation. The installed package is TanStack Query v5 (package-lock.json).

## Options

| Aspect | Load more | Fetch everything immediately |
|---|---|---|
| Requests | One batch per explicit action | Unbounded upfront work |
| Preserves rows | Yes | Yes |
| Cost/risk | Small, bounded user-controlled requests | Rate limits and startup delay |
| Completeness | 9/10 within service query limits | 5/10, does not satisfy on-demand |

Decision: Load more. Keep existing filters. Terminal text says all matching results loaded only when the service confirms the end. Show loaded count and GitHub total. Never claim all account content or bypass vendor limits.

## Acceptance and verification

- [ ] GitHub and Jira second/third batches append; first rows remain, duplicate IDs appear once.
- [ ] Initial failure, continuation failure and retry are distinct; previous rows survive continuation failure.
- [ ] No continuation request before user action; repeated clicks cannot start duplicate concurrent fetches.
- [ ] Search/tab/sprint/account changes use a new query and never reuse a previous cursor.
- [ ] Empty terminal response stops; repeated cursor produces a clear error rather than looping.
- [ ] Typecheck and full suite execute with supplied browser runtime.

## Risk, rollback and scope limits

Accumulated lists use more memory proportionate to user-requested pages. No stored data/schema migration. Failed loads keep prior results and expose retry. Rollback: previous release. No live writes or credentials inspection. Projects pagination is out of scope and retains its explicit 100-item notice; no claim it is now unlimited.

## Independent check

Independent check found host identity, refresh behavior, inconsistent continuation and duplicate-version gaps. Applied: host query keys and identity gating; explicit refresh generation restarting at page one; no focus/reconnect background refetch; server errors for explicit more-results responses missing tokens; last received duplicate version wins in stable order. Applied, not independently re-checked.

## Changes made

Implemented infinite list queries, explicit Load more, loaded counts, retained rows and retry. Added host isolation and cursor-cycle checks. Unit and browser tests pass; full suite 1,504 passed, 24 skipped, typecheck passed. [verified: remote-load-more-tests.log]

The browser fixture had an outstanding search debounce that reset results during pagination; it now waits for the cleared search query before continuing. No sleeps, retries or relaxed geometry tolerances were added. GitHub Projects is unchanged. Live vendor completeness and live app visual rendering are unverified. Release v0.90.0 retains those limits.

## Open questions

None; service-reported continuation remains authoritative.
