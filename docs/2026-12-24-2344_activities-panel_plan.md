# Activities panel: where a session stands, in the right sidebar

- Date: 2026-12-24 23:44
- Status: done (v0.207.0 to v0.207.2); full, because it adds a new panel on every chat, reads every turn, and calls a model in the background
- Repos: morphise   Folders: client/, server/, shared/
- Files: listed under Parts
- Subagents: none

## Task brief (confirmed: "1-a, 2-finish all", minimal and autonomous)

1. **Goal:** ship the Activities panel (all four parts of this plan) and the swarm option A from `docs/2026-12-24-2352_agent-swarm_research.md`: a lead chat proposes a split, the person approves it, Morphise starts each part as a child agent and sends each child's result back to the lead; Activities shows every member.
2. **Done means:** the acceptance criteria below and the swarm's guardrails (member cap, split shown before anything starts, overlap warning, cost shown); tests for each; full suite green; installed with no Morphise errors.
3. **Scope:** Morphise only. No Slack. No posting outside Paseo. Model helper off by default.
4. **Approved actions (standing):**
   - [ ] merge the feature PR into `main` on `monarchmaisuriya/morphise-paseo-plugin`
   - [ ] tag and publish the GitHub release
   - [ ] `paseo plugin update morphise --ref <tag>`
   - [ ] push the pin to registry branch `update/morphise-0.191.1` and edit `getpaseo/plugins` PR #6372

## Decision log

- Workspace checkpoints removed first (v0.206.0): no checkpoint had ever been saved on this host, so the goal no longer reads one.

## Context and problem

**Who:** a person running 5 to 15 agent chats at once, often across repositories, who steps away between turns and comes back cold, sometimes on a phone.

**What they see today:** to learn where a chat stands, they scroll its reply history. The facts they need are spread across replies: the goal, questions the agent asked them, the steps left, failed commands, pull requests and their checks, and text meant to be pasted somewhere else. Morphise shows some of this already, but in separate places: the steps card at the end of the chat, the Checks panel (pull request checks), the Checkpoint panel (goal, last verified, blocked, next), Session stats, and the turn recap row.

**The function needed:** one place, beside the chat, that answers three questions in a few seconds: what is this chat for, what needs me, and what is left before it is done. It shows only what the chat actually has, and every item links back to the reply it came from.

**Inspiration:**
- DeepSpark (https://deepspark.app/, read 2026-12-24) shows an agent's live state beside the chat (for example "Quota reached"), test progress and tasks in a side panel ("2 of 4 tasks complete"), and lets the person comment on a plan before the first edit.
- The attached "Session panel product plan" (Dec 12, 2026) defines eight blocks (Header, Needs you, Path to done, Shipping, Evidence, Ready to paste, Source, Activity), six session states, and the principle "show only what exists".
- The six attached mock-ups show it in six situations: everything (Slack, git, plan), no Slack, no git (an RCA), no plan, a plain question, and an agent still working.

**Constraints:**
- A plugin cannot read Slack, Jira or other sources by itself. Morphise has Jira and GitHub connections (`server/connections/`) and nothing for Slack.
- Panels in the right sidebar are agent panels: `client.addAgentPanel` with the chat's `agentId` (`node_modules/@getpaseo/plugin/dist/client/contracts.d.ts:304`). Morphise's Notes, Stats and Auto-fix panels already use it (`client/sections.tsx:376`, `:513`; `client/auto-fix.register.tsx:98`).
- Nothing outside Paseo may happen without a click (the session plan's principle 4).

## Goals / Non-goals

**Goals**
- An **Activities** tab in the right sidebar of every chat, beside Files and Changes.
- It shows, for the open chat, only the blocks that chat has: goal and state, what needs you, steps, pull requests, ready-to-paste text, where it started, and recent activity.
- It updates after every turn and while the agent works.
- Every item links to the reply it came from. Every item can be dismissed as wrong.
- It works for the six mock-up situations.

**Success metric:** in a two-week dogfood on this machine, the panel is open in more than 60% of active chat time. **Guardrail:** fewer than 10% of items are dismissed as wrong. **Checked:** two weeks after release.

**Non-goals (do not start them in this plan)**
- Reading or posting to Slack, Teams, Discord, email or support tools, now or in a later plan. The Source block shows the first message only.
- Close-out actions that change things outside Paseo (reply in a thread, move a Jira status, merge, deploy).
- Views across chats (inbox, daily digest, blocked board).
- Feeding the brief back into the agent after compaction.
- Phone-specific layouts beyond what Paseo's panel does already.

## What is true today

| Fact | Where |
| --- | --- |
| A plugin can add a right-sidebar tab per chat, given the `agentId` | `node_modules/@getpaseo/plugin/dist/client/contracts.d.ts:234`, `:304` |
| The daemon learns when a turn starts and ends, and when a permission is asked and resolved | `node_modules/@getpaseo/plugin/dist/server/lifecycle.d.ts:191-215` (`agent.turn.before`, `agent.turn.after`, `agent.permission.before`, `agent.permission.after`) |
| A chat's timeline holds user and assistant messages, tool calls, the agent's to-do list, plans, compaction and errors | `node_modules/@getpaseo/protocol/dist/agent-types.d.ts:372-389` |
| Morphise reads the agent's to-do list as steps | `shared/steps.ts` (`readSteps`) |
| Morphise records one pull request per **workspace** (the newest one its chats opened or linked), with checks, review and state, on the workspace's metadata | `server/workspace-pr.ts:111` (`setMetadata`, `WORKSPACE_PR_KEY`), `shared/workspace-pr.ts:75` (`newestInRepo`) |
| A chat's own PR links can be read from its timeline | `shared/workspace-pr.ts:60` (`extractPrLinks`) |
| Morphise already pulls a turn's failed tool calls out of the timeline | `server/turn-recap.ts:47` |
| `agent.turn.after` carries no history; the turn is read back from the timeline | `node_modules/@getpaseo/plugin/dist/server/lifecycle.d.ts:198-202` |
| Existing hooks skip background agents (and, in the turn recap, sub-agents) | `server/workspace-pr.ts:183` (`agent.background`), `server/turn-recap.ts:36` (`parentAgentId`) |
| `messageId` is optional on assistant messages, so some items have no reply to link to | `node_modules/@getpaseo/protocol/dist/agent-types.d.ts` (`AgentTimelineItem`) |
| Morphise already runs a small background model helper, hidden from lists, as a whole hidden agent per job with a 120 s timeout | `server/titles.ts:11`, `:15`, `:125-133` (`morphise.titleHelper`, `background: true`) |
| Morphise asks agents to name files by absolute path | `server/file-links.ts` |

**Not found:**
- Paseo gives plugins no signal for "the agent is waiting for an answer" other than a turn ending and permission prompts. A question in a reply is only text.
- Morphise has no pattern for spotting secrets in text (`server/run/logs.ts` and `server/run/private-files.ts` have none; Jira replaces one exact token, `server/connections/jira.ts:73`). A secret check is new work in this plan.

## Options considered

How the brief is built from a chat:

| | A. Rules only | B. Model after each turn | C. Rules first, model for the rest |
| --- | --- | --- | --- |
| How it works | Reads the timeline: steps from `todo` items, PRs from the PR record, failed tool calls, the first user message, permission prompts | A small background model reads the last turn and returns a JSON brief | Rules fill steps, PRs, failures, source and activity; the model fills only goal, questions for you, and ready-to-paste text |
| Fits our code | Reuses `readSteps`, `extractPrLinks`, the PR record | Reuses the title helper pattern | Both |
| Gives up | No goal line, no questions with answers, no paste text | Cost on every turn; can be wrong about hard facts like PR state | Some cost |
| Cost | Low | Highest (every block, every turn) | Medium (three fields, only when the turn changed them) |
| Fails when | The agent never writes a to-do list | The model invents a step or a state | The model misreads a question; rules still hold the facts |
| Completeness | 5/10 | 7/10 | 9/10 |

RECOMMENDATION: C, because facts that already exist (steps, PRs, failures) stay exact, and the model is used only for what has to be read from prose.

## Decision

- **[decided]** Build option C, as a new Morphise agent panel titled "Activities".
- **[proposed]** The goal comes from the model when it is on, else the first user message. (Workspace checkpoints were removed in v0.206.0, so they are no longer a source.) Failed commands reuse `turnRecap`'s failure reading (`server/turn-recap.ts:47`).
- **[proposed]** Shipping shows the chat's own PR links (`extractPrLinks` on its timeline), each with the workspace PR record's checks and review when that record is the same PR. A chat that linked no PR shows no Shipping, even when its workspace has one.
- **[decided]** The model helper is off until turned on in Settings, Chat, and uses the chat's own provider and model, like Preview a title. Without it, the panel shows the rule-based blocks only.
- **[proposed]** The brief is stored per agent on the daemon (Morphise's plugin data folder), so it survives restarts and is the same on every device.
- **[decided]** Answer buttons on a question (Yes / No) send the answer as a normal message to the agent, which the person can see in the chat. Nothing posts outside Paseo.
- Rejected: A alone, because without the goal and the questions it does not answer "what needs me". B, because a model guessing PR state or step state is the "one wrong Done" risk the session plan names.

## Cost and scope

| Part | Best | Likely | Worst |
| --- | --- | --- | --- |
| 1. Brief model and rules (server) | 1 d | 1.5 d | 3 d |
| 2. Panel UI, six states | 1.5 d | 2 d | 4 d |
| 3. Model helper for goal, questions, paste text | 1 d | 2 d | 5 d |
| 4. Live updates and badge | 0.5 d | 1 d | 2 d |
| **Total** | **4 d** | **6.5 d** | **14 d** |

- **Unknown that moves the estimate most:** how reliably a small model finds "a question for me, with its answers" in a reply. Part 3's worst case is 2.5 times its likely case, so it starts with a half-day trial on 20 saved chats.
- **Cut first if time runs out:** Part 3 (the panel still works on rules); then the sidebar badge.
- **Risk:** wrong items erode trust. Every item links to its reply and has Dismiss.
- **Blast radius:** a new panel, a new store, a new hook on `agent.turn.after`. It adds an extra model call per turn only when turned on. Nothing existing changes.
- **Undo:** remove the panel registration and the hook; the store is a file per agent that can be deleted.

## Design

### What the panel shows

Blocks, each shown only when the chat has something for it (the session plan's "show only what exists"):

| Block | Content | From | Shown when |
| --- | --- | --- | --- |
| Header | State (working, waiting on you, failed, done), the goal in one line, a few short labels such as "Tests pass" or "No files changed" | State: turn and permission hooks. Goal: the model, else the first user message | Always |
| Needs you | Questions with answer buttons; permission prompts | Questions: model. Prompts: `agent.permission.before` | The agent asked something, or a prompt is open |
| Steps | Ordered steps with state and a progress bar | `readSteps` on the latest `todo` item | The agent keeps a to-do list |
| Shipping | Each pull request this chat linked: open, checks, review, merged | The chat's own links (`extractPrLinks`), with checks and review from the workspace PR record when it is the same PR | This chat opened or linked a PR |
| Failed commands | The last failed tool calls, with "Ask the agent to fix" | `turnRecap`'s failure reading (`server/turn-recap.ts:47`) | A command failed in the last turns |
| Ready to paste | Text meant for someone else, with Copy | Model | The agent produced such text |
| Started from | The first user message, its time, and a Slack or Jira link if one is in it | Timeline | Always |
| Activity | The last 10 turns, one line each with time | Turn hook | Always, folded |

### Mapping the six mock-ups

| Mock-up | Blocks shown |
| --- | --- |
| A. Slack, git and a plan | Header, Needs you, Steps, Shipping, Ready to paste, Started from |
| B. No Slack, started from a prompt | The same, with "Started from your prompt" |
| C. No git, an RCA write-up | Header ("Read only"), Needs you, Steps as a checklist, Ready to paste; no Shipping |
| D. No plan, a quick fix | Header, Shipping, Failed commands; no Steps |
| E. Just a question | Header ("Answered", "No files changed"), Needs you, Ready to paste |
| F. Agent still working | Header ("working, 6 min"), Steps with the running one marked; empty Needs you says "Nothing needs you right now" |

Evidence (links to logs and dashboards) from the session plan is folded into Ready to paste and Activity for now; it is a separate block in a later plan.

### Flow

```
agent.turn.after ──► rules read timeline ──► brief (steps, PRs, failures, source, activity)
        │                                          │
        └─► model helper (if on) ──► goal, questions, paste text ──┘
                                                   ▼
                              store per agent ──► panel (subscription) ──► Answer button ──► message to agent
agent.permission.before / after ──► Needs you prompt, state "waiting on you"
```

### Checklist (from `references/design-checklist.md`)

- **Empty and invalid input:** a chat with no turns shows Header and Started from. A model reply that is not valid JSON is ignored and logged; the rule blocks stay.
- **Retries and timeouts:** the model helper runs once per turn, using the title helper's 120-second budget (it creates a whole hidden agent), with no retry; a missed turn is caught up on the next. The trial in Part 3 measures the real time.
- **Partial failure:** each block is built separately; one failing block hides only itself.
- **Concurrent use:** one brief rebuild per agent at a time; a newer turn replaces a pending rebuild.
- **Recovery:** the brief is rebuilt from the timeline on demand ("Rebuild"). Dismissals are stored in a separate file per agent, keyed by an id built from the item's kind and its source `messageId` (or, without one, the turn id and the item's text), so they survive a rebuild and a model re-run.
- **Privacy:** ready-to-paste text is never sent anywhere by the panel. A new `looksSecret` check (in Part 1) keeps text out of the brief when it matches common key shapes (for example `sk-`, `ghp_`, `xox`, `AKIA`, PEM headers, long base64 runs); the matched span is replaced with "[hidden]".
- **Which agents:** hooks skip background agents (`agent.background`, as `server/workspace-pr.ts:183` does) and Morphise's title helper (`morphise.titleHelper`), so the model helper's own turns, which run as background agents (`server/titles.ts:130`), never trigger it. Sub-agents are not skipped: each gets its own rule-based brief, so a chat's helpers and swarm workers show their state too. The model helper runs only for top-level chats (`parentAgentId` empty, as `server/turn-recap.ts:36` checks), to keep its cost to the chats people read.
- **Members:** a chat with sub-agents shows a Members block: each child's state and its one-line goal, opening the child's own Activities. It reads the same per-agent briefs, so it covers Paseo's sub-agents and plugins that create children with `parent`, such as Paseo Swarm.
- **Live updates:** during a turn, the panel subscribes to the chat's timeline (`timeline.subscribe`, as `server/titles.ts:156` does) for steps and failures; the model fields update only after the turn.
- **Read size:** each rebuild reads the last 200 timeline entries, enough for 10 turns of Activity; a full rebuild reads up to 1,000, as `server/workspace-pr.ts:188` does.
- **Lifecycle:** `agent.archive.after` (`lifecycle.d.ts:216`) deletes the agent's brief and dismissals.
- **Links:** an item with no `messageId` links to its turn's time in Activity instead, and says so.
- **Cost:** the helper sends only the last turn's assistant text, capped at 8,000 characters, and runs only when the turn changed.
- **Interface:** follows `references/design/craft.md`: words with every colour, 44 px targets on touch, no empty placeholder blocks except the one "Nothing needs you" line.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation | Noticed by |
| --- | --- | --- | --- | --- |
| Model marks a question that is not one | Medium | Low | Dismiss on every item; link to the reply | Dismiss rate in the dogfood |
| Model cost on busy chats | Medium | Medium | Off by default; one call per turn, capped input | Session stats tokens |
| Brief goes stale while the agent works | Low | Medium | State and steps come from hooks and timeline, not the model | "Updated after turn" time in the header |
| Panel slows the chat | Low | Medium | Built on the daemon; the panel only reads the stored brief | Browser test timing |
| An answer button sends the wrong text | Low | Medium | The button sends exactly its label; the message shows in the chat | Visible in the chat |

## Acceptance criteria

- Given a chat whose agent keeps a to-do list, when a turn ends, then Activities shows the steps with the same states as the steps card.
- Given a chat that opened a pull request, when the PR record updates, then Shipping shows it with its checks and review state.
- Given a permission prompt, when it opens, then Needs you shows it and the header says "Waiting on you"; when it is resolved, both clear.
- Given the model helper is on and the agent asked "Remove worktrees after merge?", when the turn ends, then Needs you shows that question with its answer buttons, and pressing Yes sends "Yes" to the chat.
- Given the model helper is off, then no model call is made and the panel shows the rule-based blocks only.
- Given a plain question with no repository, no plan and no PR, then the panel shows Header, any question, Ready to paste and Started from, and nothing else.
- Given any item, when Dismiss is pressed, then it stays hidden for that chat.

## Rollout and rollback

- **Stage 1:** this machine only, panel on, helper off, 3 days. Abort if the panel shows a wrong step state.
- **Stage 2:** helper on, 2 weeks of dogfood; read the two metrics. Abort if dismissals pass 10%.
- **Stage 3:** release to the registry.
- **Flag:** the helper setting (off by default); remove the flag question only if dogfood passes.
- **Side effects a rollback cannot undo:** model tokens spent. None outside Paseo.
- **Undo:** turn the helper off; remove the panel in a patch release.

## Parts

| Path | Create / change | Why |
| --- | --- | --- |
| `shared/activities.ts` | create | The brief schema, block rules, RPC and subscription contracts |
| `shared/activities.test.ts` | create | Rules for each block, each of the six situations |
| `server/activities/register.ts` | create | Hooks, store, rebuild, helper |
| `server/activities/helper.ts` | create | The background model call and its JSON parse |
| `server/activities/*.test.ts` | create | Store, hooks, helper parse |
| `client/activities-panel.tsx` | create | The panel |
| `client/activities-panel.browser.test.ts` | create | The six situations rendered |
| `index.server.ts`, `client/sections.tsx` | change | Register them |
| `shared/settings-directory.ts`, settings page | change | The helper switch |
| `CHANGELOG.md`, `README.md`, `OVERVIEW.md` | change | Docs |

### Part 1: brief and rules
- [ ] Brief schema: state, goal, labels, needs-you items, steps, PRs, failures, paste items, source, activity, dismissed ids. Done: schema test passes.
- [ ] Rules for steps, PRs, failures, source, activity, state. Done: a test per mock-up situation passes on a recorded timeline.
- [ ] Store per agent with a rebuild from the timeline; dismissals in their own file. Done: a deleted brief rebuilds identically and dismissed items stay hidden.
- [ ] `looksSecret`. Done: a test hides each listed key shape and keeps ordinary text.
- [ ] Hooks skip background agents and the title helper, keep sub-agents, and run the model helper only for top-level chats; archive deletes the files. Done: tests for each.
- [ ] Members block from the children's briefs. Done: a test with a parent and two children shows both children's states in the parent.
- [ ] Shipping from the chat's own PR links. Done: a test where two chats share a workspace PR shows it only in the chat that linked it.

### Part 2: panel
- [ ] Agent panel "Activities", blocks shown only when filled. Done: the browser test renders each of the six situations at 1280 and 390 px.
- [ ] Every item opens its reply, or its turn when it has no `messageId`. Done: the browser test clicks one of each.
- [ ] Dismiss, Copy, "Ask the agent to fix", answer buttons. Done: browser test asserts each sends or hides as stated.

### Part 3: model helper (starts with a half-day trial)
- [ ] Trial: run the prompt on 20 saved chats; count right and wrong questions. Done: a short note in this file with the counts.
- [ ] Helper call, off by default, the chat's own provider. Done: a test shows no call when off.

### Part 4: live updates and badge
- [ ] Subscription so the panel updates during a turn (from `timeline.subscribe`). Done: the browser test sees a step change without a reload.
- [ ] Measure the success metric: the panel records how long it is open per chat in a local counter. Done: Settings shows the share of active chat time it was open over the last 14 days.
- [ ] A count on the tab when something needs you. Done: test asserts the count.

## Independent check

independent; present as is, 0 blocking open, 4 must-verify answered by edits (one round, minimal session mode).

Findings and responses:
- Blocking: Shipping assumed per-chat PRs; the record is per workspace (`server/workspace-pr.ts:111`). fix: Shipping now uses the chat's own links, with a test (Decision, Design, Part 1).
- Blocking: the secret pattern it relied on does not exist. fix: `looksSecret` is new work in Part 1, with a test; listed under Not found.
- Must-verify: the helper's own turns could trigger it; the 30 s timeout was below the title helper's 120 s. fix: hooks skip background agents and sub-agents; the budget is 120 s, measured in the trial.
- Must-verify: dismissals were lost on a rebuild. fix: stored separately, keyed by `messageId`.
- Must-verify: the success metric and "every item links" had no check. fix: a local counter in Part 4; a link test in Part 2, with the turn as the fallback.
- Must-verify: the open questions were marked resolved without answers. fix: they are now questions for M, below.
- Note: reuse `turnRecap` failures and the Checkpoint goal. fix: `turnRecap` failures are reused; the Checkpoint goal was dropped when checkpoints were removed (v0.206.0).
- Note: no archive cleanup, no live update source, no read size. fix: all three are now in Design.

## Changes made

- `shared/chat-brief.ts`: brief schema, rules (state, steps, PRs, failed commands, source, recent turns, labels), `looksSecret` and `hideSecrets`, helper prompt and parser, members.
- `server/chat-brief.ts`: store per agent under `plugin-data/morphise/activities` (brief and dismissals in separate files), one rebuild per agent at a time, helper for top-level chats only, archive deletes both files.
- `shared/swarm.ts`, `server/swarm.ts`: swarm option A. The lead's `swarm_propose` tool saves a split of 2 to 5 parts; Activities shows it with an overlap warning and a cost note; Start creates each part as a child (`parent` = lead) with the lead's model and mode, optionally in its own worktree; when every child has reported, one message with all results goes to the lead (queued after its turn).
- `server/activities.register.ts`: hooks (turn before and after, permission before and after, archive, open for the tool), RPCs and the change subscription.
- `client/activities-panel.tsx`: the Activities agent tab, a Command Center item, the tab title count ("Activities · 2"), live rebuilds during a turn (throttled to 3 s).
- Settings, Chat: "Activities helper" switch, off by default.

Departures from the plan:
- Shipping shows the chat's own PR links only, without the workspace record's checks and review. Joining the two needs the record per chat; left for a later release.
- The Part 3 trial on 20 saved chats was not run; the helper ships off by default, so the trial happens in Stage 2 dogfood.
- The success-metric counter (Part 4) was not built; the tab count is.
- Items do not link to the reply or turn they came from: the plugin SDK (0.22.0) has no way to scroll a chat to a message (`openAgent` takes only an agent id). Dismiss is the mitigation for a wrong item until it does.
- The "+" menu entry (`addWorkspacePanel`) was not added: Activities belongs to one chat, and the workspace "+" menu has no chat.

### Independent check of the build (v0.207.2)

A fresh reader checked the v0.207.0 and v0.207.1 diff: 3 blocking, 6 must-verify, 6 notes. Fixed in v0.207.2, each with a test:
- Blocking: the helper's answer could be overwritten by a rebuild running while it waited. fix: every write goes through the one locked rebuild, which merges the helper's answer; the brief records which reply the helper read (`helperRead`).
- Blocking: a swarm member that never finished, or was archived, blocked the lead for good. fix: an archived member counts as gone; **Finish now** sends what has come in; a lead with sent results can propose again.
- Blocking: the swarm cost was not shown with the model. fix: the proposal names the model and mode, the number of sessions, and warns when the mode runs tools without asking.
- Must-verify, fixed: old questions stayed until a new helper answer (now dropped on a newer reply or with the helper off); prompts stayed open after a canceled turn (now cleared on turn end) and briefs stayed "working" after a restart (now checked against Paseo on read); the helper used the provider's default model (now the chat's model) and the settings text understated what it is sent (corrected; the first message is also sent, after `hideSecrets`); swarm branch names repeated (now carry the start time) and the base is the default branch (now said in the panel); a member's first turn counted as its result (now a completed turn that does not end in a question).
- Must-verify, recorded: items do not link to their reply (above).
- Notes, fixed: archive racing a rebuild; member reports marked as data, not instructions; secrets in permission titles; commit hashes and paths no longer hidden; overlap now catches a folder and its files; recent turns folded; the throttled rebuild guarded against an older result.

## Open questions

None. Answers recorded:

1. The tab is named "Activities". [decided]
2. The model helper is off by default. [decided]
3. No Slack connection, now or later: "Started from" shows the first message only, and Needs you never reads outside replies. [decided]

One assumption to confirm before Part 2: the screenshot sent with the answers shows Paseo's "+" tab menu (Agent, Terminal, Tasks, Details, Checks). The plan registers Activities as an agent panel in the right sidebar; if it should also be openable from that "+" menu as a workspace tab, Part 2 adds a second registration (`client.addWorkspacePanel`, as Tasks and Checks use at `client/sections.tsx:316-319`) that shows the workspace's newest chat.
