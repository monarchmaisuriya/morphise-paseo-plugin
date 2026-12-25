# Agent swarm in Morphise

- Date: 2026-12-24 23:52
- Status: presented
- Mode: explore options
- Repos: morphise   Folders: client/, server/, shared/
- Question / problem: what kind of "agent swarm" feature, if any, should Morphise add so one task can be split across several Paseo agents that coordinate?
- Constraints: built only on what a Paseo plugin can do (create agents with a parent, send them messages, read their timelines, hooks); no new hosted service; nothing outside Paseo happens without a click; fits beside the planned Activities panel (`docs/2026-12-24-2344_activities-panel_plan.md`).
- Answered when: 2 to 3 concrete options with evidence and cost, one recommended, ready to turn into a plan.
- Decision it feeds: which swarm option to plan.   For: M.   Out of scope: agents talking to each other freely with no coordinator; agents on other machines; cost billing.

## Options: let one task fan out to a few agents with a clear coordinator, and show their combined state, only where splitting pays off

- **Bottom line:** do not build a swarm yet. Install **Paseo Swarm** (an existing MIT plugin that already does coordinator, workers and a shared board; this host's Paseo 0.22.4 meets its 0.22.3 requirement), make Morphise's Activities panel show and link its members, and try it on real tasks. Build Morphise's own approval-first swarm (option A) only if those trials show the free board going wrong. Confidence: medium, because production evidence supports a coordinator with workers for work that splits cleanly, which is rarer in coding than in research, and Paseo Swarm has no recorded use yet.
- **Where we are:** framing done; 7 sources read (4 primary, 2 secondary, 1 tertiary); the next step is a plan for the picked option.
- **Need from M:** pick an option.

### The problem, framed

- **What:** let a person split one task across several agents that work in parallel and report back, instead of one long chat or several unrelated ones.
- **Why:** finish broad work sooner (several repos, several areas to research, several independent fixes) and keep each agent's context small.
- **Who:** the person running Paseo (M); the agents; nobody else.
- **When:** for some tasks only, chosen by the person; not every chat.
- **Where:** Dispatch (starts agents), the chat (the lead), the right sidebar (Activities), the sidebar (child agents under their parent).
- **Which:** Paseo's parent and child agents, agent messages, timelines and hooks; Morphise's Dispatch and Activities.
- **How:** describe the task, see a proposed split, approve, watch the members, get one combined result.
- **How much:** medium effort; real risk of wasted tokens and conflicting edits if used on work that does not split.

Refocused: give the person a **guided** way to fan one task out to a few agents with one coordinator, with the split approved first and every member visible, and steer them away from it when the task does not split.

### What must be true

| Input | Kind | Status |
| --- | --- | --- |
| A plugin can create an agent as a child of another (`parent`) | hard constraint | verified: `node_modules/@getpaseo/client/dist/index.d.ts:219` |
| A plugin can send a message to an agent (`send`) and make a child independent (`detach`) | hard constraint | verified: `index.d.ts:425`, `:450` |
| Paseo Swarm (an MIT plugin) already does coordinator, workers and a board, and needs Paseo 0.22.3; this host runs 0.22.4 | hard constraint | verified: its `paseo-plugin.json`; `paseo --version`, the app's `Info.plist` and the daemon log read `0.22.4` |
| Paseo already shows a chat's sub-agents (the "10 subagents" pill in the screenshot sent with the request) | convention | verified: screenshot; Morphise has no such pill (`grep` of `client/` found none) |
| Morphise's Dispatch already starts several agents at once, each in its own workspace | convention | verified: `OVERVIEW.md:51`, `client/dispatch.tsx` |
| The planned Activities panel shows sub-agents and a parent's members | hard constraint | was contradicted: that plan skipped sub-agents; the plan now keeps them and adds a Members block (`docs/2026-12-24-2344_activities-panel_plan.md`, Design, "Which agents" and "Members") |
| Parallel coding agents in separate worktrees do not conflict | assumption | unverified: depends on the split; the check is to run a 3-agent trial on one real multi-repo task |
| A child created with `parent` can also get its own worktree (option A only) | assumption | unverified: `parent` and `worktree` are separate create options (`index.d.ts:219`, `:228`); one trial creating a child with both settles it |
| The person wants agents to coordinate, not just run side by side | assumption | unverified: M picks below |

### What the sources say

- **Swarm means coordination, and more agents is not better by itself.** A swarm has to answer what needs doing, who does it, how results come back together and what each agent may access; "adding more agents doesn't automatically make a system better" ([IBM, Agent swarms, 2026-09-28](https://www.ibm.com/think/topics/agent-swarm)). Secondary, verified. Strength: moderate.
- **The pattern that works in production is a lead that splits and workers that report back.** Anthropic's Research feature uses an orchestrator and parallel subagents; it beat a single agent by 90.2% on their internal research eval ([Anthropic, How we built our multi-agent research system, 2025-06-13](https://www.anthropic.com/engineering/multi-agent-research-system)). Primary (the team that runs it), verified. The same post reports the failures beside it: early versions "spawn[ed] 50 subagents for simple queries", subagents duplicated each other's work, and vague task descriptions were the main cause. Strength: strong for research tasks.
- **It costs a lot.** Multi-agent systems used about 15 times the tokens of a chat; Anthropic says they suit "valuable tasks that involve heavy parallelization" and that "most coding tasks involve fewer truly parallelizable tasks than research" (same source). Primary, verified. Strength: strong.
- **The strongest counter-view: do not let workers decide things on their own.** Cognition argues parallel subagents that cannot see each other's decisions produce conflicting work, and recommends one thread with shared context ([Cognition, Don't Build Multi-Agents, 2025-06-12](https://cognition.ai/blog/dont-build-multi-agents)). Secondary (a vendor making its own case), verified. It notes Claude Code's subagents answer questions and do not write code in parallel. Strength: moderate; it is one company's view, and it agrees with Anthropic on where the risk lies.
- **Failures are mostly about coordination, not the model.** A study of 1,600+ traces across 7 multi-agent frameworks found 14 failure modes in three groups: system design, inter-agent misalignment, and task verification ([Cemri et al., Why Do Multi-Agent LLM Systems Fail?, arXiv:2503.13657 v3, 2025-10-26](https://arxiv.org/abs/2503.13657)). Primary (peer-reviewed, NeurIPS 2025 Datasets and Benchmarks). Verified from the abstract; the per-mode rates were not read. Strength: moderate.
- **Start simple; add agents only when it measurably helps.** Anthropic lists orchestrator-workers as fitting tasks "where you can't predict the subtasks needed", and warns to "consider adding complexity only when it demonstrably improves outcomes" ([Anthropic, Building effective agents, 2024-12-19](https://www.anthropic.com/engineering/building-effective-agents)). Primary, verified. Strength: strong.
- **A Paseo plugin already does this: Paseo Swarm** ([paseo.sh/plugins/jerryliu369/paseo-swarm](https://paseo.sh/plugins/jerryliu369/paseo-swarm), published 2026-12-24; source [github.com/JerryLiu369/paseo-swarm](https://github.com/JerryLiu369/paseo-swarm) at `4851524`, MIT). Primary (its source code), verified by reading the listing and the clone:
  - `/paseo-swarm <task>` turns a chat into the coordinator; it gets tools to add, list and remove workers, set the plan, post to a shared board and read it. Workers are ordinary Paseo chats created as children of the coordinator (`server/runtime.ts:300-302`, `parent: swarm.id`) and messaged with `send` (`server/runtime.ts:539`).
  - An `@name` post wakes that member. When everyone is idle and the job is not done, it reminds the member who was asked; after three reminders it notifies you.
  - A side panel with Overview, Board, Members, Graph and Raw tabs, and Stop (archives every worker, keeps the board).
  - Workers inherit the coordinator's permissions and, by default, its workspace. Every worker is a full session on your quota.
  - It needs Paseo 0.22.3 or later (`paseo-plugin.json`); this host runs 0.22.4 (`paseo --version`, the app's `Info.plist` and the daemon log all read 0.22.4 on 2026-12-25), so it can be installed now. About 21,000 lines, 13,000 of them in the panel. 0 installs on the listing.
  - So the peer board (option C below) and the coordinator split (option A) both exist already in one installable plugin.
- **The Medium article sent with the request** (the other was IBM's, above) describes the same parts (a coordinator, specialised agents, a message bus, shared memory) and the same execution models (sequential, parallel, hierarchical, event-driven, blackboard, voting) ([Martins, Agent Swarms, Medium, 2026-05-26](https://medium.com/@martinstm/agent-swarms-multi-agent-architectures-for-ai-systems-3e8f11bc1f48)). Tertiary (an individual blog); used for vocabulary only.

What this means: the evidence supports a swarm with **one lead, an approved split, and workers whose results come back to the lead**, used for work that splits cleanly. It does not support free-talking peer agents for coding.

### Options

| | A. Coordinator-led swarm (Swarm in Dispatch) | B. Swarm view only (watch what already runs) | C. Peer swarm with a shared board | D. Use Paseo Swarm, and link it from Activities |
| --- | --- | --- | --- |
| How it works | You describe a task; the lead chat proposes a split (each part: goal, files or repo, done condition); you edit and approve; Morphise starts each part as a child agent (`parent`) in its own worktree; when a child's turn ends, Morphise sends its result summary to the lead (`send`); the lead combines them. Activities shows each member | No new agents: a "Swarm" view groups a chat's existing sub-agents and Dispatch batches, with each one's state from Activities, and lets you message one or all | Several agents share a board file; each picks up open items, writes results back, and messages others; no lead |Install Paseo Swarm (this host already has Paseo 0.22.4); Morphise's Activities panel shows each swarm member's state and links to its swarm panel; nothing of Morphise starts agents |
| Fits our code | Reuses Dispatch (start several), Activities (state per agent), Paseo's parent link and `send` | Reuses Activities and Paseo's sub-agent links; smallest | Needs a new shared store, locking, and claim rules |No swarm code in Morphise; only a link from Activities, keyed on the coordinator (`parent`) |
| Gives up | Needs the split to be good; costs a lead plus workers | Does not split work for you | Clear ownership; the failure groups the study names |A third-party plugin to keep in step with; its board lets workers act on each other's posts with no approval of the split |
| Cost | Medium: about 6 to 10 days after Activities (split proposal and approval screen 2 to 3 d, starting children and collecting results 2 to 3 d, guardrails 1 to 2 d, tests 1 to 2 d) | Low: about 2 to 3 days after Activities (the Members block and a message-all box) | High: 10+ days, plus ongoing tuning |Low: about 1 day after Activities; no Paseo update needed |
| Risk | Token cost (about 15 times a chat, per Anthropic); conflicting edits when parts overlap | Low | High: conflicting decisions (Cognition), misalignment (MAST) |The same token cost; workers inherit the coordinator's permission mode (its listing); 0 installs so far |
| Blast radius, undo | New agents and worktrees per swarm; undo by archiving them | None outside the view | Agents act on each other's output with no approval point |Uninstall the plugin |
| Fails when | The task does not split, or parts touch the same files | There is nothing running in parallel to watch | Almost any coding task with shared files |The plugin stops being maintained |
| Evidence | Strong (Anthropic research system; orchestrator-workers pattern) | Inferred from the same sources: visibility is the low-cost half | Weak for coding (Cognition, MAST); IBM calls it harder to control |Verified: its listing and source; usage unknown (0 installs) |
| Completeness | 8/10 | 6/10 | 4/10 |7/10 |

### Dropped approaches

- **Debate or voting between agents** (IBM's critique and voting patterns): useful for reviews, but "agreement between agents does not guarantee that the result is correct" (IBM), and it doubles cost for one answer. Morphise's review flow already uses one fresh reader. Dropped for now.
- **A message bus between agents** (Martins): Paseo already delivers messages between agents (`send`); a second bus would duplicate it.
- **Do nothing:** Dispatch already starts agents in parallel, so independent tasks are covered. Kept as the baseline; option B is the low-cost step beyond it.
- **Port Paseo Swarm into Morphise** (as was done with Machine Cleaner): about 21,000 lines, most of it a panel Morphise would restyle, and it would duplicate a plugin that installs on its own. Dropped in favour of D (use it) or A (a smaller, approval-first design).

### Flow of the recommended option

```
You: task ──► lead chat proposes a split (parts, files, done conditions)
                       │
                you edit and approve   <-- new: nothing starts before this
                       │
        ┌──────────────┼──────────────┐
     child 1        child 2        child 3      (own worktrees, parent = lead)
        │              │              │
   turn ends ──► Morphise sends each result summary to the lead   <-- new
                       │
              lead combines ──► one result in the lead chat
Activities panel: each member's state, what needs you, steps   <-- reuses the planned panel
```

### Recommendation

RECOMMENDATION: D first, then A only if needed. Install Paseo Swarm (Paseo 0.22.4 is already here), and make Activities show swarm members and link to its panel (about a day). Try it on 3 real tasks. Build A (Morphise's own approval-first swarm) only if those trials show its free board causing conflicting or wasted work, which is the failure Cognition and the MAST study describe. Reason: the swarm already exists as a plugin, so the cheapest way to learn whether swarms help M's work is to use it, not to build a second one.

Guardrails the plan must carry, from the evidence:
- A cap on members per swarm (for example 5), and the lead's split shown before anything starts (Anthropic's "50 subagents" failure).
- Each part names its goal, its files or repo, and its done condition (Anthropic: vague tasks caused duplicate work).
- A warning when two parts name the same files (Cognition: conflicting decisions).
- The token cost shown before you approve, from each member's model (Anthropic: about 15 times a chat).

### Confidence and gaps

- **Medium.** The pattern is well supported for research and broad work; for coding, both Anthropic and Cognition say clean splits are less common, so the real value depends on M's tasks.
- **Not verified:** that the lead agent writes a usable split in Morphise's providers (a trial: 3 real tasks, count the splits that need no edit); MAST's per-mode failure rates (only the abstract was read); whether Paseo shows plugin-created child agents in its own subagents pill.
- **Would change it:** if most of M's parallel work is independent tasks, B (view only) plus Dispatch is enough and A is not worth its cost.

### Sources

- IBM, "What are agent swarms and how do they work?", 2026-09-28, https://www.ibm.com/think/topics/agent-swarm. "Adding more agents doesn't automatically make a system better."
- Anthropic, "How we built our multi-agent research system", 2025-06-13, https://www.anthropic.com/engineering/multi-agent-research-system. "Multi-agent systems use about 15× more tokens than chats." "Most coding tasks involve fewer truly parallelizable tasks than research."
- Anthropic, "Building effective agents", 2024-12-19, https://www.anthropic.com/engineering/building-effective-agents. "Consider adding complexity only when it demonstrably improves outcomes."
- Cognition, "Don't Build Multi-Agents", 2025-06-12, https://cognition.ai/blog/dont-build-multi-agents. "Actions carry implicit decisions, and conflicting decisions carry bad results."
- Cemri et al., "Why Do Multi-Agent LLM Systems Fail?", arXiv:2503.13657 v3, 2025-10-26, https://arxiv.org/abs/2503.13657. "14 unique modes, clustered into 3 categories: (i) system design issues, (ii) inter-agent misalignment, and (iii) task verification."
- Jerry Liu, "Paseo Swarm", Paseo plugin listing, published 2026-12-24, https://paseo.sh/plugins/jerryliu369/paseo-swarm; source https://github.com/JerryLiu369/paseo-swarm at 4851524933c5ef1def496d3881e8600b68b39979 (MIT). "The coordinator splits a task, starts workers as ordinary Paseo sessions, and the team works in parallel while talking on a shared board."
- Martins, "Agent Swarms: Multi-Agent Architectures for AI Systems", Medium, 2026-05-26, https://medium.com/@martinstm/agent-swarms-multi-agent-architectures-for-ai-systems-3e8f11bc1f48 (tertiary; vocabulary only).

## Method

| Known | Unknown |
| --- | --- |
| Paseo agents can have a parent, be sent messages, and be detached (`index.d.ts:219`, `:425`, `:450`) | Whether a provider's lead agent writes a good split |
| Dispatch starts many agents (`OVERVIEW.md:51`) | M's share of tasks that split cleanly |
| Activities is planned, not built | Whether plugin-made children show in Paseo's subagents pill |

- **Where:** the two links sent with the request; Anthropic's engineering posts; Cognition's post; arXiv for failure studies (search "Why Do Multi-Agent LLM Systems Fail arxiv MAST taxonomy"); the Morphise code and the installed Paseo SDK.
- **Chosen:** sources from teams that run multi-agent systems, one strong counter-view, and one peer-reviewed failure study. Left out: framework marketing pages.
- **Minimum:** 5 credible sources, 1 primary (minimal session mode); used 6 credible (4 primary, 2 secondary) plus 1 tertiary. Paseo Swarm was added after the first check started.
- **Time-box:** 20 minutes of searching.

## Independent check

partial; present as is after one fix, 0 blocking open, 1 must-verify open. The fresh reader checked the brief when it recommended A; option D and the new recommendation were added afterwards, from the Paseo Swarm listing sent during the check, and were not checked by a fresh reader (minimal session mode allows one round).

Verdicts: question and decision fit, method, source quality, coverage, evidence handling, reproducibility, reads on first pass: pass. Claim traceability, analysis quality, codebase fit: violation (below).

Findings and responses:
- Blocking: the Activities plan skipped sub-agents, so no swarm member would show. fix: that plan now keeps sub-agents, runs its model helper only for top-level chats, and adds a Members block; the assumption row here is updated. Applied, not re-checked.
- Must-verify: whether a child with `parent` can also have its own worktree. fix: listed as an open check for option A only. Still open; it does not affect the recommended D.
- Note: source counts disagreed, and "two articles" cited one. fix: counts corrected; the wording names both.
- Note: effort estimates had no basis. fix: A and B now list their parts.
- Note: some source details unopened by the reader. decline: the author fetched each page this session (IBM "Published 28 September 2026"; arXiv v3 "26 Oct 2025"; Anthropic's 90.2%, 15×, "50 subagents" quotes; NeurIPS 2025 Datasets and Benchmarks proceedings listed in the search results).
