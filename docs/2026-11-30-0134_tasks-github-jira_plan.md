# Tasks screen with GitHub and Jira

- Date: 2026-11-30 01:34
- Status: implementation and verification complete; v0.86.0 release pending. Full, because it adds two outbound services, stores a credential, and moves Tasks out of Workbench. M repeatedly instructed autonomous completion after the priority rail fixes.
- Repos: morphise. Folders: client, server, shared
- Subagents: independent plan check only

## Context and problem

M uses Morphise's Tasks (a kanban/list of personal tasks) inside the Workbench screen, and separately tracks GitHub PRs/issues and Jira tickets in Orca. M wants one Tasks screen with its own sidebar button, a search bar, a [Tasks | GitHub | Jira] view switcher to the right of the search bar, and a New button whose popup form creates a Morphise task, a GitHub issue or a Jira ticket. The GitHub and Jira views should match Orca closely (screenshots in chat 2026-11-30): GitHub with PRs / Issues tabs, checks, merge state, reviewers, updated time, pagination; Jira with Assigned / Reported / All open / Done tabs, a current-sprint toggle, grouping by status, priority, assignee, updated time.

Decisions by M (chat 2026-11-30): Jira credentials through a Settings form [decided: M]; first release matches Orca closely [decided: M]; Tasks moves out of Workbench [decided: M]; "use your best judgement and finish all the tasks. Do not ask me" [decided: M], which covers commit, merge, release and install.

## Goals / Non-goals

- Goals: a standalone Tasks screen and sidebar row; the existing board behind the Tasks view; GitHub view (PRs and Issues involving M, open by default, search, pagination, checks, merge state, reviewers, open in browser); Jira view (tabs, sprint toggle, grouped by status, open in browser); New popup that creates a task / GitHub issue / Jira ticket; Jira connection settings with a write-only token.
- Success metric: the GitHub view lists the signed-in account's PRs with check state; checked 2026-11-30, 23 live rows returned. Jira's grouped list and create flow are checked with synthetic data; live Jira verification remains pending credentials entered by M. Guardrail: the Jira token never appears in client-readable settings or error logs; no Jira search request when not configured.
- Non-goals: merging PRs, transitioning Jira issues, editing remote items, Jira board/kanban view, saved filters, favourites, PR "Start" workspace button, OAuth app registration, GitHub Enterprise, Jira Data Center.

## What is true today

- Tasks is the Workbench view "board": `TasksBoard` mounted at `client/workbench.tsx:245`; Workbench is registered in `client/sections.tsx:264-281`; a legacy screen id `tasks` opens Workbench on Tasks (`client/workbench.tsx:33`, `client/sections.tsx:266`) [verified].
- `TasksBoard` props and the QuickAdd row (a quick-add Field plus Filter / Display / Customise buttons) are at `client/board/board.tsx:193-250, 736-871` [verified].
- Task links use `{ view: "tasks", task, opened }` (`client/task-link.ts:18-20`); `openTask` opens Workbench with them (`index.client.tsx:207`) [verified].
- The Workbench sidebar row also shows due-reminder toasts, lends the Dispatch screen opener and mounts the image-stack viewer (`client/workbench.tsx:284-306`) [verified].
- The "Show in Paseo" agent tool accepts `screen: workbench|dispatch` with `view: agents|board|bookmarks` (`shared/show.ts:34-35`) [verified, from the code map].
- Device choices persist `boardTab` including "tasks" (`client/device-choices.ts:12`) [verified].
- Server CLI runner `spawnCli` passes arguments as a list with a timeout (`server/agent-actions.ts:69-89`); private files are written 0o600 in a 0o700 folder with atomic rename (`server/work-store.ts:16-21`) [verified].
- Paseo's `Modal` (`@getpaseo/plugin/client/ui`) is the existing popup, used by the card editor (`client/board/card-editor.tsx:213`) [verified, code map].
- gh 2.105.0 is at `/opt/homebrew/bin/gh`, logged in as monarchmaisuriya with `repo` scope; a single GraphQL search returns PR number, title, repo, author, draft, updated, reviewDecision, mergeable, review requests and check rollup, with cursor pagination (live run, 24 PRs) [verified].
- Jira Cloud: the old `/rest/api/3/search` is being removed; `/rest/api/3/search/jql` with `nextPageToken` replaces it; create is `POST /rest/api/3/issue` with an ADF description; issue types come from `/rest/api/3/issue/createmeta/{project}/issuetypes`; basic auth is email + API token [verified: developer.atlassian.com REST v3 Issue search and Issues pages, and Basic auth page, last updated Nov 26 2026].
- No Jira CLI or JIRA_* variables on this machine [verified: `which jira acli`, `env`].

## Options considered

| Aspect | Daemon-side services (chosen) | Client-side fetches |
| --- | --- | --- |
| How | Server RPCs call gh and Jira; clients get rows | App calls GitHub/Jira directly |
| Credential | Stays on daemon (gh keyring; Jira token in 0o600 file) | Token must reach every client |
| Fit | Same pattern as project actions and avatars | Breaks the plugin's "credentials stay in server/" rule (Paseo reference.md:152) |
| Completeness | 9/10 | 4/10 |

RECOMMENDATION: daemon-side services, because credentials never leave the daemon and the plugin already runs CLIs and fetches there.

Tasks placement: a new screen id `task-hub` (not `tasks`, which is already the legacy Workbench alias and the workspace panel id) [proposed: agent].

## Decision

- New screen `task-hub` titled "Tasks", sidebar row "Tasks" (icon `ListTodo`) with the due count. The Workbench drops its Tasks tab. Links that asked Workbench for Tasks (`view: tasks|today|archived|board`, the legacy `tasks` screen, `openTask`, Command Center items) now open `task-hub` [proposed: agent].
- The Workbench row keeps the toasts, Dispatch opener and image viewer, but drops its due count. The new Tasks row owns the due count [proposed: agent].
- Stored Workbench `boardTab: tasks` falls back to Agents; explicit legacy Tasks routes redirect to the Tasks screen. `openOn: needs` keeps prioritising waiting agents, then redirects to Tasks for due work. `dueOpensOn` remains readable and determines the destination list. These choices remain in the existing device record for compatibility [proposed: agent, resolving plan review].
- The Tasks screen's search filters local task title/description as well as remote searches. The existing Filter, Display and Customise buttons remain in a toolbar beneath the new header; only the global quick-add input is replaced. New local tasks reuse CardEditor, which already handles full task creation [proposed: agent, resolving plan review].
- "Show in Paseo" keeps `view: board` accepted for compatibility and routes it to `task-hub` [proposed: agent].
- GitHub: server runs `gh api graphql` with fixed queries; the client sends only the tab, search text and cursor; queries are built server-side as `is:pr|is:issue involves:@me archived:false sort:updated-desc` plus a sanitised user text (max 200 characters, no newlines) [proposed: agent].
- GitHub create: `gh issue create --repo owner/name --title --body` with validated owner/name; repos offered from M's recent repos list [proposed: agent].
- Jira: credentials file `PASEO_HOME/plugin-data/morphise/connections/jira.json` (0o600, folder 0o700). A separate Connections settings page writes site, email, token through a write-only RPC; status RPC returns site, email and `tokenSet: boolean`. Site must be `https://<name>.atlassian.net`. Remote error content is scrubbed before returning or logging it; malformed service responses fail visibly instead of becoming empty results [proposed: agent].
- Jira tabs use `resolution IS EMPTY` for unresolved issues and `resolution IS NOT EMPTY` for resolved ones, per Atlassian's JQL field documentation (https://support.atlassian.com/jira-software-cloud/docs/jql-fields/). Assigned, Reported, All open and Done retain the account bounds described in README.md. Sprint adds `sprint in openSprints()`; text is one escaped JQL string [verified: `server/connections/jira.ts`, tests].
- Atlassian's policy discourages distributed apps that collect API tokens; this is a personal plugin using M's own token for M's own site, which matches Atlassian's "simple scripts and manual calls" case. Accepted risk [decided: M, choosing the Settings form].

## Cost and scope

About a day (assumption). Cut first: Jira sprint toggle, then GitHub reviewers column. Never cut: token isolation, input validation, the Tasks move redirects. Blast radius: Workbench (loses a tab), sidebar (new row), task links, Command Center, Show in Paseo routing, settings (new section), two new outbound services. Undo: revert the release; the Jira file is the only new stored data and is harmless if left.

## Design

```text
App (client)                                  | Daemon (server)                   | Outside
Tasks screen ─ view: Tasks ─> TasksBoard      |                                   |
            ─ view: GitHub ─> rpc github.list ─┼─> gh api graphql (fixed query) ───┼─> api.github.com
            ─ view: Jira   ─> rpc jira.list ───┼─> fetch /rest/api/3/search/jql ───┼─> <site>.atlassian.net
            ─ New ─> popup ─> task / github.create / jira.create                    |
Settings ─ Connections ─> rpc jira.save (write-only) ─> jira.json 0o600            |
                          rpc jira.status -> {site, email, tokenSet}               |
        trust boundary: client ↔ daemon RPC          trust boundary: daemon ↔ internet
```

1. Safe defaults: Jira not configured means no Jira requests; empty token is rejected, not stored.
2. Contracts: new RPCs only (compatible); new screen id; legacy ids keep working.
3. Quality: GitHub page size 25, Jira page size 50; each RPC under 25 s (gh 20 s timeout, fetch 15 s).
4. Reliability: no live service; failures show inline with the service's own message.
5. Threat model: tampering (crafted search text): user text is length-limited, newlines stripped, JQL string escaped, gh args passed as a list with fixed flags; information disclosure (token): stored 0o600, never returned, never logged, errors scrub the Authorization header; spoofing (site): only https `*.atlassian.net` hosts accepted, redirects refused; denial of service: page sizes capped, timeouts set; elevation: create actions only ever run on M's explicit submit.
6. Views: diagram above.
7. Observability: one log line per failed GitHub/Jira call with status (no bodies, no tokens).
8. Accessibility: segmented view switcher with labels; icon buttons labelled; form fields labelled; focus order search, switcher, New. Design sources: references/design/ADAPTATIONS.md, impeccable/WORKFLOW.md, impeccable/reference/craft-floor.md.
9. Experiments: n/a.
10. Prerequisites: gh signed in (present); M's Jira site, email and token (entered by M in Settings).
11. Edge cases: gh missing or signed out; Jira 401/403/410; empty results; search with quotes; huge result sets (paginated); network down.
12. Leverage: walked GitHub PRs, GitHub issues, Jira Assigned, Jira Done, create task, create issue through the RPC shapes on paper.
13. Margins: 20 s gh timeout under the 30 s RPC cap.
14. Growth: merge/transition actions can be added as new RPCs later.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation / detection |
| --- | --- | --- | --- |
| Token leaks to clients | Low | High | Write-only RPC; status returns boolean; test asserts no token in responses |
| JQL injection via search | Medium | Medium | Escape quotes and backslashes; test |
| Old links break | Medium | Medium | Redirect tests for each legacy route |
| Due toasts lost | Low | Medium | Workbench row unchanged |
| GitHub rate limit | Low | Low | Inline error; manual refresh |

## Acceptance criteria

- Given the Tasks row is pressed, then the Tasks screen opens on the Tasks view with the existing board.
- Given the view switcher is set to GitHub, then open PRs involving M show with checks, merge state and reviewers, paged 25 at a time.
- Given Jira is configured and Assigned is chosen, then M's unresolved assigned issues show grouped by status.
- Given New is pressed, then a popup offers Task / GitHub issue / Jira ticket and creates the chosen item on submit.
- Given Jira is saved in Settings, then no client-readable response contains the token.
- Given an old Workbench Tasks link, then the Tasks screen opens on the asked list and task.
- Given the Workbench opens, then it no longer lists Tasks, and due toasts still appear.

## Rollout and rollback

Tests, then commit, merge, release and install per M's instruction. Rollback: install the previous release.

## Parts

| File | Op | Why |
| --- | --- | --- |
| shared/connections.ts | create | RPC contracts for GitHub and Jira |
| server/connections/github.ts | create | gh GraphQL list and issue create |
| server/connections/jira.ts | create | Jira credentials, search, create |
| server/connections/*.test.ts | create | queries, escaping, token isolation |
| index.server.ts | change | register RPCs |
| client/task-hub.tsx | create | Tasks screen, search, switcher, New popup, GitHub and Jira views |
| client/sections.tsx, client/workbench.tsx, index.client.tsx, client/show.ts | change | register screen and row; move Tasks out; redirects |
| client/forms/tabs.tsx | change | Connections section |
| client/board/board.tsx | change | hosted search while retaining Filter, Display and Customise; workspace panel stays unchanged |
| client/device-choices.ts, client/task-link.ts, shared/task-navigation.ts | change/create | compatible routing and device choices |
| client/forms/connections.tsx, shared/settings-directory.ts | create/change | dedicated Connections page without client-readable tokens |
| tests, README.md, CHANGELOG.md, package.json | change | docs, version |

### Server connections
- [x] GitHub and Jira services registered, response validation, token-private storage, token redaction, destination-bound reuse, list/create and failure tests.

### Tasks screen
- [x] Screen, row, switcher, search, New popup and service views. Browser test covers both remote creation forms using synthetic data, pagination, tab/sprint filtering, failed-create draft retention and no creation before explicit submit.

### Move and redirects
- [x] Workbench without Tasks, old routes redirect and prior device values remain readable. Real isolated app confirmed the old Workbench Today URL opens task-hub Today.

### Ship
- [x] Typecheck and full suite: 1,480 passed / 24 skipped; 190 test files passed / 3 skipped, 10.69 seconds. Live GitHub: 23 PR rows. Isolated app: local task created/searched; Connections token masked; compact width fits; Workbench no Tasks tab.
- [ ] Commit, merge, release, install v0.86.0.

## Independent check

Completed by a fresh reader earlier in this conversation. Blocking Workbench fallback/needs routing gap and toolbar/search gaps are addressed by the decisions and scope above. Due count ownership is moved, not duplicated. Jira live verification is explicitly pending credentials; mocked integration tests cover it before release. Other requested checks include secret-free errors, the documented resolution-empty JQL form, and corrected file paths. Applied, not re-checked.

## Changes made

- 2026-11-30: priority rail/header fixes shipped separately through v0.85.2. This feature branch was fast-forwarded to that released base before final verification.
- 2026-11-30: service RPCs, standalone screen, Connections settings, local-board hosting and compatibility redirects implemented. New optional RPCs/settings are additive; task storage schema unchanged.
- Live Jira is not tested because credentials are not configured. Remote creation was tested only against synthetic services; no live remote writes were made. The UI discloses timeout ambiguity and avoids automatic write retries.
- Scope limits: Projects/saved filters/favourites, transitions, merging and workspace creation from remote items are not implemented, as listed under Non-goals. Jira project/type dropdowns are bounded to the first 100 entries and custom-required-field failures remain visible in the draft.

## Open questions

None.
