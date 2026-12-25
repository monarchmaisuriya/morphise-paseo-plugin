# Activities: status at a glance, pull request stages, evidence and close-out

- Date: 2026-12-25 12:17
- Status: built, not merged or released; full, because it touches every chat's panel and sidebar row, runs `gh` in the background, and can move a file to the Trash or remove a worktree
- Repos: morphise   Folders: client/, server/, shared/, docs/
- Files: listed under Parts
- Subagents: one fresh reader for this plan, one for the final diff

## Task brief

1. **Goal:** the Activities panel shows how a chat ended, which step a failure belongs to, how far each pull request is, the evidence links in its messages, and the last clean-up actions. The sidebar row says when a chat needs the person.
2. **Problem:** the panel lists facts in one grey line, and nothing outside the panel says why a chat is waiting.
3. **Done means:** every acceptance criterion below has a passing test; the full suite and the typecheck pass; the panel is checked in a browser at 390, 300 and 1280 px.
4. **In scope:** the six changes under Goals, and the panel background matching Files and Changes.
5. **Out of scope:** see Non-goals.
6. **Constraints:** no new dependency; no invented data; nothing outside Paseo changes without a press; secrets are never copied into a brief.
7. **Assumptions:** `gh` may be missing or signed out, so pull request stages are optional; most chats run with the helper off.
8. **Approved actions:**
   - [x] worktree and branch `activities-status-and-closeout` from `origin/main`
   - [x] commits on that branch (standing), a push of that branch, a draft pull request
9. **Questions:** none.

**Parked:** merge into `main`; tag and GitHub release; plugin update on this Mac; registry pin.

## Context and problem

**Who:** a person running 5 to 15 agent chats at once who comes back to each one cold.

**Today:** the panel's header holds one grey line such as "5m ago · 3 file changes". A failed command sits in its own block, away from the step it broke. A pull request shows a repository and a number, not whether it is merged. Links to dashboards and logs are buried in replies. When a chat is finished, its worktree and plan file stay behind. In the sidebar, a chat waiting on a permission shows its latest message, not that it is waiting.

## Goals / Non-goals

**Goals**
1. Coloured status pills under the title.
2. A failed command under the step it happened in, with Copy.
3. Each pull request's stage.
4. The sidebar row's second line says when a chat needs the person or failed.
5. Evidence links (dashboards, logs, traces, issues) with Open.
6. Close-out actions: remove the worktree, keep or bin the plan file.

**Success metric:** in two weeks of use on this Mac, at least half of the finished worktrees are removed from the panel or the sidebar instead of left open. **Guardrail:** zero files or worktrees removed without a second press. **Checked:** 2027-01-08, by counting the Paseo worktrees whose chats are finished (`paseo worktree ls`) and comparing with the same count taken on release day. There is no baseline before that day.

**Non-goals**
- Staging and production stages. Morphise has no deploy data, so a bar for them would be invented.
- Slack replies.
- A new notifier. Paseo 0.22.4 already announces permission prompts, finished turns and errors (`packages/protocol/src/agent-attention-notification.ts`), so a second one would duplicate them.
- Backgrounds of other Morphise panels.

## What is true today

| Fact | Evidence |
| --- | --- |
| A stored brief that fails its schema reads as null, so new fields need defaults | [verified: server/chat-brief.ts `readBrief`] |
| Every brief write goes through one rebuild per agent at a time | [verified: server/chat-brief.ts `rebuild`] |
| A failed command is taken from the latest turn that has one, with an id that includes its turn and call | [verified: shared/chat-brief.ts `buildBrief`] |
| `todo` items carry the whole list each time; tasks match by id, else text | [verified: shared/steps.ts `taskItems`] |
| `gh pr view <full url>` works outside any repository | [verified: run from an empty folder with gh 2.108.0] |
| One `gh` answer becomes a record with state, checks and review | [verified: shared/workspace-pr.ts `recordFromGh`] |
| `semanticLine` words "Permission needed" and "Failed", but only the row's opened details use it | [verified: client/sidebar-view.tsx:1210, :1344] |
| Paseo's archive blocks on uncommitted files and running agents, and says why; it does not mention unpushed commits | [verified: Paseo v0.22.4 worktree-inspection.ts, checks.ts] |
| Removing a worktree leaves its branch; the only `branch -D` calls clean up a failed creation | [verified: Paseo v0.22.4 packages/server/src/utils/worktree.ts:2109, :2846, :1753] |
| Only worktrees Paseo created lose their folder on archive | [verified: client/workspaces.ts `paseoWorktree`] |
| `moveToTrash` moves a file and never deletes it for good | [verified: server/machine-cleaner/trash.ts] |
| Paseo's wrapper around a plugin panel paints no background | [verified: Paseo v0.22.4 packages/app/src/plugins/workspace-panels/panel.tsx styles.body] |

## Options considered

| | A. Extend the rule-built brief | B. Ask the model helper for all of it | C. A separate store per feature |
| --- | --- | --- | --- |
| How it works | New fields read from the timeline; `gh` status beside it | The helper returns pills, stages and evidence | One file and subscription per feature |
| Fits our code | One builder, one file, one lock | Helper is off by default and top-level only | Repeats storage and locking |
| Cost | Medium | Low code, tokens every turn | High |
| Fails when | A provider's tool output is unusual: the fact is left out | The model invents a status | Two stores disagree |
| Completeness | 9/10 | 4/10 | 8/10 |

RECOMMENDATION: A because each fact stays traceable to the timeline and works with the helper off.

## Decision

- [decided] **Pills** come from one pure function, `briefPills(brief)`, on the filtered brief, so a dismissed failure also leaves the pills. The red pill counts failures of the latest turn only; an older one stays in its block.
- [decided] **A failure's step** needs the same task id and the same text in the latest plan, because Codex and older Claude lists use the position as the id. Otherwise it shows in Failed commands.
- [decided] **"Last tests passed", not "Tests pass".** The panel knows the last run it saw, not the state of the code. It is left out when a file was edited after that run.
- [decided] **A test result is trusted only when it can be read safely.** A command with `|`, `;`, `||`, `&` or a second line can hide a failure behind exit 0, so there the runner's own summary line decides, and without one there is no pill. A run left in the background gives no result, and a chain that failed blames the tests only when nothing but `cd` ran beside them. The rule reads the whole command, not the shortened one the rows show. A newer run whose end cannot be read clears an older pass.
- [decided] **"Read only"** needs a turn whose every tool call was a read, a search or a fetch. Shell commands, MCP tools and sub-agents can all write files. Otherwise the pill says "No file edits".
- [decided] **Stages** are Open or Draft, CI, Review, Merged. CI is left out when the pull request has no checks, Review when none is asked for. A closed one says Closed.
- [decided] **Pull request status lives in daemon memory** and is added to the brief each time it is read; it is never stored. A lost cache costs one `gh` call. A status is fetched again after 5 minutes on every path, except at a turn's end and on a press of Rebuild, where 30 seconds is enough. The panel's own rebuilds during a turn never count as a press. Merged and closed ones are fetched again only by a press, which finds a reopened one.
- [decided] **Sidebar:** permission and failure text replaces the latest message. With the helper on, an open question does too; "Ready to paste" shows only while the result is unread, so it never hides the latest message for good. The lines come from one RPC, `activities.lines` (no input; output `{ lines: { agentId, kind, text }[] }`), and one subscription, `activities.lines-changed`, on the plugin's own host: a plugin's calls reach only the host it is installed on, so a row of another host shows permission and failure text but no question. The workspace's most recently active top-level chat speaks for the row, as it does for the message today. A host without this version gives no lines and the row stays as it is.
- [decided] **Evidence** comes from replies and prompts only, never from command output, which holds many unrelated URLs. Known hosts only: Datadog, Sentry, Grafana Cloud, Honeycomb, New Relic, PostHog, Amplitude, AWS CloudWatch, Google Cloud logs and monitoring, and GitHub Actions runs. Public share links are left out, because the link itself gives access.
- [decided] **Remove worktree** is Paseo's own archive without `force`. Activities never offers to override a warning; the sidebar menu already does. It is disabled when files are uncommitted, when that is not known, and when no branch is checked out (its commits would be left without a branch). The text names unpushed commits, ignored files, and how many other chats close with it. It never says the folder is gone, because Paseo keeps a folder another workspace uses. The second press must come within 4 seconds, as in the sidebar.
- [decided] **Plan file:** the panel sends an item id, never a path. The daemon looks the path up again and checks it before moving the file to the Trash. A plan file is a `.md` file with the word `plan` in its name, or in a folder named `plans`, that this chat wrote without reading or editing it first, and that git does not track. A tracked file is part of the work, and binning it would only make the worktree dirty.
- [decided] **Order:** an uncommitted plan file keeps Remove disabled until it is moved to the Trash or committed.
- [decided] **Evidence and plan files carry over** from the stored brief, because the daemon reads only the last 200 timeline entries.

## Cost and scope

Agent time per part, sized from the earlier Activities releases (0.207.1 to 0.207.5 took minutes to about an hour each).

| Part | Best | Likely | Worst |
| --- | --- | --- | --- |
| 1. Brief facts and pills | 10 min | 20 min | 45 min |
| 2. Failure under its step | 10 min | 15 min | 40 min |
| 3. Pull request stages | 15 min | 25 min | 60 min |
| 4. Sidebar line | 15 min | 25 min | 60 min |
| 5. Evidence | 5 min | 10 min | 30 min |
| 6. Close-out | 20 min | 35 min | 90 min |

No new dependency and no model cost. Background work: at most 5 `gh` calls per chat at a turn's end, and none for merged or closed pull requests.

## Design

Files used: `references/design-checklist.md`, `references/design/craft.md`.

```
timeline --> buildBrief --> brief file --> view (dismissals out) --> panel   <-- changed
                 ^                              |
   gh pr view --> status memory  <-- new        +--> lines for the sidebar   <-- new
```

**New brief fields, all with defaults**

| Field | Shape | Default |
| --- | --- | --- |
| `edits` | number of completed edits and writes in the latest turn so far; null before the first turn | null |
| `readOnly` | boolean | false |
| `tests` | `{ outcome: "passed" or "failed", command, at }` or null | null |
| `failed[].stepIndex` | index into `steps`, or null | null |
| `failed[].at` | time or null | null |
| `failed[].note` | the first error-looking output line, or null | null |
| `prs[].status` | `{ state, checks, review, fetchedAt }` or null | null |
| `evidence` | `{ id, url, label, kind, at }[]`, at most 8 | [] |
| `files` | plan files the chat wrote: `{ id, name, path }[]`, at most 5 | [] |

**Checklist**

1. Input checks: RPC inputs are zod-parsed; ids are length-limited; the agent id already passes `SAFE_ID`.
2. Empty data: every block is left out when it has nothing.
3. Invalid data: an old brief gets defaults; an unreadable `gh` answer leaves the row without a stage.
4. Retries: `gh` is tried again at the next turn end, Rebuild, or a view 5 minutes later. No loop.
5. Timeouts: `gh` 30 s, as today. The brief is shown first and the status follows, so a slow `gh` never delays the panel (RPCs die at 30 s).
6. Partial failure: one failing pull request does not affect the others; the last known status stays.
7. Concurrency: one fetch per URL at a time; brief writes stay behind the per-agent lock.
8. Recovery: after a restart a pull request shows no stage until `gh` answers the next read.
9. Security: only https evidence links; links with secret-shaped text or a signature or token parameter are dropped; a plan file must be a regular `.md` file whose real path is inside the chat's folder.
10. Undo: a binned file is in the Trash; a removed worktree keeps its branch and commits, which is why Remove needs a branch.
11. Logging: each distinct `gh` error is logged once until the daemon restarts.
12. Accessibility: each pill has words, not only colour; buttons keep the kit's sizes (44 px on phones); a disabled Remove says why.
13. Migration: n/a, defaults cover old briefs.
14. Performance: one read per chat, already made today; the sidebar uses one subscription for all rows.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| A wrong "tests passed" | Trust rules above; the pill's label says "Last" |
| Work lost with a worktree | No force; second press; Paseo blocks on uncommitted files; text says ignored files such as `.env` go too |
| The wrong file binned | Id only, checked again on the daemon, Trash not delete |
| `gh` rate limits | Only open pull requests, at most every 5 minutes on view |
| A sidebar redraw per change | One shared store; rows read only their own line |

## Acceptance criteria

1. Given a brief with a failed command, when it is dismissed, then the red pill goes too.
2. Given `npm test | tail` with exit 0 and no summary line, then there is no test pill.
3. Given a passing test run followed by an edit, then there is no test pill.
4. Given a turn that ran a shell command and edited nothing, then the pill says "No file edits".
5. Given a command that failed while step 2 was in progress, then it shows under step 2, even in a folded list.
6. Given a failure with no step in progress, then it shows in Failed commands.
7. Given an open pull request with pending checks, then CI is the current stage; given no checks, there is no CI stage.
8. Given `gh` fails, then the pull request row still opens its link and the panel shows no error.
9. Given a workspace that needs a permission, then its sidebar line says "Permission needed" with the prompt's title.
10. Given a Datadog link in a reply, then Evidence lists it; given the same link with a token parameter, it does not.
11. Given a worktree with uncommitted files, then Remove is disabled and says why.
12. Given one press on Remove, then nothing is archived; the second press archives without `force`.
13. Given a plan path that is a link to a file outside the chat's folder, then it is not offered and cannot be binned.
14. Given the panel in the right sidebar, then it paints no background of its own.
15. Given a plan that was replaced after a failure, then the failure shows in Failed commands, even when a new task has the same id.
16. Given a worktree with no branch, or whose git state is unknown, then Remove is disabled and says why.
17. Given a failure in an older turn and a clean latest turn, then there is no red pill.
18. Given a turn that started a sub-agent, then it is not called read only.
19. Given a README the chat edited, or a plan file git tracks, then it is not offered.
20. Given a link or plan file older than the 200 entries read, then it still shows.
21. Given the panel's automatic rebuilds during a turn, then `gh` runs at most once per pull request in 5 minutes.

## Rollout and rollback

Ships with the next Morphise release; no flag. Rollback: `paseo plugin update morphise --ref v0.207.5`. Older versions ignore the new fields, because zod drops unknown keys.

## Parts

| File | Part | Change |
| --- | --- | --- |
| client/activities-panel.tsx | 0 to 3, 5, 6 | background, pills, failures under steps, stages, evidence, close-out |
| shared/chat-brief.ts | 1, 2, 3, 5, 6 | new fields and rules |
| shared/brief-pills.ts (new) | 1 | `briefPills` |
| shared/test-run.ts (new) | 1 | recognise a test command and read its result |
| shared/steps.ts | 2 | export the running task's index |
| client/activities-target.ts | 2 | steps with a failure always show |
| shared/pr-stages.ts (new), server/pr-status.ts (new) | 3 | stages; status memory |
| shared/sidebar-focus.ts, client/sidebar-view.tsx, client/chat-lines.ts (new) | 4 | the row's line |
| shared/evidence.ts (new) | 5 | links from replies |
| server/plan-files.ts (new) | 6 | find and bin plan files |
| server/chat-brief.ts, server/activities.register.ts | 3, 4, 6 | wiring and RPCs |
| README.md, OVERVIEW.md, CHANGELOG.md | 7 | docs |

### Part 0: background
- [x] The panel paints no background. Done when: the browser test reads a transparent background.

### Part 1: brief facts and pills
- [x] Test run rules. Done when: criteria 2 and 3 pass.
- [x] Pills in the header. Done when: criteria 1 and 4 pass.

### Part 2: failure under its step
- [x] `stepIndex`, `at` and `note`. Done when: criteria 5 and 6 pass.

### Part 3: pull request stages
- [x] Stage rules and status memory. Done when: criteria 7 and 8 pass.

### Part 4: sidebar line
- [x] Row text and the shared lines. Done when: criterion 9 passes.

### Part 5: evidence
- [x] Link rules and block. Done when: criterion 10 passes.

### Part 6: close-out
- [x] Remove worktree. Done when: criteria 11 and 12 pass.
- [x] Plan file. Done when: criterion 13 passes.

### Part 7: docs and checks
- [x] README (including the line that still names the removed pill), OVERVIEW, CHANGELOG. Done when: they match the panel.
- [x] Typecheck, full suite with the browser tests, screenshots looked at, draft pull request.

## Independent check

One pass by a fresh reader: 3 blocking, 6 must-verify, 7 notes. All are applied in the sections above; none was contested. `Applied, not re-checked`:

- Blocking: a failure under an unrelated step (criterion 15); commits lost with a worktree that has no branch (criterion 16); "plan file" undefined and early ones lost (criteria 19, 20).
- Must-verify: `gh` limit on every path (21); stale red pill (17); sub-agents and "Read only" (18); other chats closed by Remove; the sidebar contract; the test rule.
- Notes: clean-up order, reopened pull requests, the opened-details fact, the metric's data source, evidence hosts, the 4-second second press, this file's status.

One pass by a second fresh reader on the final diff: 0 blocking, 7 must-verify, 10 notes. Every must-verify was reproduced by a failing test and fixed; `Applied, not re-checked`:

- A tracked plan could be offered when git failed for another reason: a folder counts as outside git only when no `.git` is found above it.
- Test runs behind `timeout`, a package filter, brackets, `node --test` or `!` were missed, so an older pass stayed.
- An open panel asked about a pull request every 10 minutes, not 5.
- Failure lines could show URL credentials, `password=`, bearer tokens and JSON Web Tokens, or half a key where the text was cut.
- Evidence accepted data intake addresses and links with `key=` or `jwt=`.
- Sidebar lines did not follow the helper's switch, nor changes made while the app was disconnected.
- Notes fixed: one file under two paths, rows redrawn without a change, a slow pattern on blank lines, double clicks, sub-agents of another workspace's chat, duplicated limits, git runs for chats that are offered nothing, and plan statements the code did not follow.

## Changes made

- The background part was added to the scope and built first, because it is one line and independent.
- Sidebar lines cover the plugin's own host, not every connected host. Reason: the plugin SDK's `client.rpc` and `client.subscribe` take no host, and `getPaseoClient(hostId)` offers no plugin calls.
- A sidebar line that needs the person keeps its colour on a muted row. Reason: the sidebar already does this for reminders; without it the line was grey.
- Remove worktree is left out, not disabled, when Paseo has sent no git state at all. Reason: without it the panel cannot tell a worktree from a plain folder. It is disabled with the reason when the folder is known to be a worktree but its uncommitted files are not known (criterion 16).
- An open panel reads again every 5 minutes and 10 seconds while a pull request is unfinished. The daemon counts its 5 minutes from the moment it asks `gh`, so each of those reads is due.
- A chat whose last turn was stopped by a person counts as done, so it is offered its clean-up when every step is complete. Both removals still need a second press.
- The daemon lists and moves a plan file only under the same conditions as the panel's Clean up, checked again at the press.
- A press within half a second of the first is a double click and confirms nothing.
- The sidebar reads its lines again each time its stream opens and when the helper is turned on or off.
- `files` in the brief holds `{ id, name, path, created }`, at most 20; the panel offers 5.
- The changelog entry is headed Unreleased and the version is unchanged. Reason: the release sets both.

## Open questions

None.
