# Changelog

## 0.227.11 - 2027-01-01

- Prevent Activities card titles, badges, and actions from overlapping. Long summaries wrap when the header is narrow.

## 0.227.10 - 2027-01-01

- Expand Activities header details without repeating the title, status, or current action summary.

## 0.227.9 - 2026-12-31

- Spread Git groups evenly across the sidebar row. Truncate long branch names to keep the other groups visible.
- Give pairs of provider icons a slight overlap.

## 0.227.8 - 2026-12-31

- Group sidebar Git details in a consistent order: PR and checks, branch and local changes, then push and pull counts.

## 0.227.7 - 2026-12-31

- Tighten single-line nested rows and keep parent providers aligned when actions appear.
- Use a fixed order for sidebar Git details and resolve independent-project branches and pull requests from member repositories.
- Remove excessive gaps between adjacent timeline work rows while keeping the separation around rendered pages.

## 0.227.6 - 2026-12-31

- Put nested chats’ provider icons on the title line, just before the timestamp.
- Start workspace previews under the source icon, move provider icons below the timestamp, and group the Git icons together.
- Keep consistent gaps between timeline steps, give rendered pages breathing room, and remove the extra inset above follow-up tasks.

## 0.227.5 - 2026-12-31

- Align the Tasks progress badge with the other Activities card headers. Show cancelled and failed counts inside the expanded card.

## 0.227.4 - 2026-12-31

- Match nested sidebar chats to their workspace row's title and source icon sizes. Put the status spinner on the tile's lower-right corner and keep the provider icon beneath it.
- Show the Tasks progress summary as plain text under its title so long counts wrap cleanly.
- Give inline task updates the same spacing as command rows. Use icons that reflect the work or task state.
- Default to the Rows sidebar rail, table copying, 2 px terminal padding, and ordering projects by last use.

## 0.227.3 - 2026-12-31

- Keep the Close out actions together below the item name, with any warning beneath them.

## 0.227.2 - 2026-12-31

- Show the Quick Chats sidebar row on a fresh setup when enabled. Expand it to see “No chats” until the first Quick Chat exists.

## 0.227.1 - 2026-12-30

- Apply the Quick Chats sidebar visibility toggle immediately from Quick Chat preferences, without a separate Save step.

## 0.227.0 - 2026-12-30

- Requires Paseo 0.23.0 or later. Older Paseo keeps working with Morphise 0.226.24.
- Fixed for Paseo 0.23: work that goes on after a call has returned works again. Paseo now ends a call's access when the call returns, which stopped `/run` output, title previews, swarms, goals, Auto-fix, scheduled cleanup, the Activity tab, reminders and Activities.
- Fixed for Paseo 0.23: the message box is a rich-text editor now. The restyle, Glass, composer contrast, rounded surfaces, quiet borders, smooth scroll after Enter, pasted image names and Archive & new find it again.
- Fixed for Paseo 0.23: turns longer than one history page (200 rows) are read whole by Steps, the turn recap, Activities, workspace pull requests and Project Artifacts. The steps card, merged steps and "Copy this chat's last turn" read as far back as before.
- Fixed for Paseo 0.23: a request another plugin answers no longer shows as waiting in Activities or sends a phone notification. Project Artifacts decides its own tools before Paseo shows the request.
- Phone notifications follow the phone's "Hide previews" choice, and go only to phones signed in with access to the whole host. A phone limited to some projects gets Paseo's own notifications only.
- The turn recap leaves background helpers alone.
- Built against Paseo plugin SDK 0.23.2.

## 0.226.24 - 2026-12-29

- Restore the compact rail when Paseo wraps the desktop sidebar resize handle in a gesture element.

## 0.226.23 - 2026-12-29

- Restore the compact sidebar rail and Usage placement on Paseo 0.23.0. Keep workspace header styling active on borderless headers.

## 0.226.22 - 2026-12-29

- Align Timeline totals in compact rows so they stay readable in narrow sidebars. Give Unrecorded time a distinct hollow marker.

## 0.226.21 - 2026-12-28

- Mark the selected Timeline range with bold text instead of an underline. Keep all four ranges visible and preserve keyboard focus styling.

## 0.226.20 - 2026-12-28

- Put the Timeline range choices in its header as small text labels with an underline for the selected range. Keyboard focus remains visible.

## 0.226.19 - 2026-12-28

- Filter the Activities Timeline to 1, 6, 12, or 24 hours, with 24 hours selected by default. Expand it to see period start and end times and durations. Time outside known activity appears as Unrecorded.
- Rename the Activities Steps card to Tasks, keeping existing task lists and tools compatible.

## 0.226.18 - 2026-12-28

- Add opt-in sticky questions and sent-message edit/rewind protection on desktop and web.
- Add a confirmed Archive & new action for idle chats with empty drafts on desktop and web. Paseo’s `/clear` owns the archive and fresh draft.
- Suggest reusable questions from recent workspace chats, including archived chats. Choosing a question inserts it in the draft without sending it.

## 0.226.17 - 2026-12-28

- Enter custom terminal padding from 0 to 64 px, or clear the field for Paseo’s default. A shared live style preview follows the edited layout across Morphise settings pages.
- Hide History search behind a small magnifier. Remove the composer Find pill; Chat Finder stays in the Command Center.
- Credit Thread Map, Chat Finder, Paseo Toolkit and Tweaks, with Tweaks’ MIT license included.

## 0.226.16 - 2026-12-28

- Search saved prompts and replies in Activities → History, read matching turns in place, and open recorded files and links from each turn.
- Open Chat Finder from the composer or Command Center to search recent messages in one chat or across the connected host, with neighboring messages for context.
- Open Sessions from the workspace Explorer or Command Center to search and filter session titles, open chats, copy titles and rename them.
- Add opt-in composer fills, continuous corners, quieter borders, terminal typography and padding, and image paste filenames under Morphise’s Messages settings.

## 0.226.15 - 2026-12-28

- The Needs you arrow now jumps to the assistant reply that asked the question on desktop and web. If no source reply is recorded, it opens the chat.

## 0.226.14 - 2026-12-28

- Add a small arrow to **Needs you** that focuses the agent’s message box for text replies or opens the chat for permission prompts.

## 0.226.13 - 2026-12-28

- Open the right sidebar with Activities selected on the first wide desktop visit to a newly created workspace. Existing workspaces keep their saved visibility, and closing the sidebar keeps it closed on later visits.

## 0.226.12 - 2026-12-27

- Restore auto-advance for single-choice questions with descriptions or previews. Multiple selections, custom text and final submission remain manual.
- Guide agents to choose multi-select for independent options and single-select for mutually exclusive alternatives, using their available question tool schema.

## 0.226.11 - 2026-12-27

- Control Bots and Quick Chats visibility from Morphise's Sidebar settings. Choices apply immediately on this device and keep the existing Quick Chat preference synchronized.
- Move auxiliary sidebar sections up or down. The main workspace list stays first, and hidden Bots retains its mounted content without leaving a gap.

## 0.226.10 - 2026-12-27

- Resolve unanswered-question status consistently across workspace summaries, nested chats, standalone chat rows and parent-indicator contributors. A chat waiting for an answer no longer simultaneously shows New.
- Sidebar labels use Waiting on you for questions and permissions. Clearing the question restores the actual unread/done state; running work and failures retain precedence.

## 0.226.9 - 2026-12-27

- Apply focused nested-chat deduplication to the parent New badge in both workspace row layouts. The child keeps its badge; another unread chat or a selection change restores the parent's badge.

## 0.226.8 - 2026-12-27

- Extend focused nested-chat indicator suppression to permission, failed and unread states as well as working. The selected visible chat keeps its own indicator; its parent stops duplicating the same status.
- Retain the parent indicator for other same-status chats, hidden rows and explicit workspace marks.

## 0.226.7 - 2026-12-27

- Hide the workspace's duplicate working ring when its sole working chat is selected and visible as a nested row. Restore the ring when selection moves away or another chat works in the background.
- Keep child indicators, permission/error/unread marks, status sorting and elapsed time unchanged.

## 0.226.6 - 2026-12-27

- Activities titles have a full-width, lighter two-line header, with status and controls below rather than beside the title.
- Expand the title to read and select the full title, status facts and complete activity command or path. Details scroll with the panel and close when the request or activity changes.
- Hide complete quoted secret values before showing expanded command details.

## 0.226.5 - 2026-12-27

- Remove the Now card. Known tool activity appears as one quiet line beneath Working instead of repeating the latest prompt in a separate card.
- Hide raw internal tool names and clear outdated activity when a new request, unknown tool, rewind or reconnect changes the timeline.
- Preserve the order of remaining cards when loading saved layouts that contained Now.

## 0.226.4 - 2026-12-27

- Legacy swarm coordination rules now apply only while the swarm is running. The original coordinator can read stopped status and continue ordinary user-requested work without restarting workers.
- Reopened historical coordinators receive a stopped-role instruction, preserving existing user permissions. Worker actions and swarm mutations still require active membership.
- Stopped status reports incomplete worker cleanup separately. Goal-driven Stop/Resume is unchanged.

## 0.226.3 - 2026-12-27

- Steps reads recover the latest recorded list across follow-up requests and long turns, returning its source and whether reconciliation is needed. Agents receive explicit recovery instructions after stale updates; completion still requires evidence and a current-request publication.
- Question buttons stay inline only when the whole answer group fits. Otherwise every answer gets a full-width row, recalculated after resizing, content or text-style changes.
- Detailed choices, code previews and multi-select questions retain the redesigned card and quiet actions while keeping stacked, readable options. Answer submission remains explicit.

## 0.226.2 - 2026-12-27

- Activities expansion controls use smaller secondary text, subtle chevrons and consistent spacing across Steps, pull requests, files, history, artifacts and calls. Compact touch targets and keyboard activation remain available.
- Now uses a lighter request line and a quiet divider above the latest action instead of a nested box.

## 0.226.1 - 2026-12-27

- Steps details moves into a small header info button. The request and update date remain available without an extra text row, with keyboard access and compact touch targets.
- Now gives the latest request clearer emphasis and puts the current action in a quieter inset row.
- Timeline separates recorded durations into aligned labels beneath the activity bar, with wrapping for narrow panels.

## 0.226.0 - 2026-12-27

- Tool-capable providers receive one shared Steps publisher at every interactive open, including provider changes, instead of relying on Claude-only task instructions. Native task history remains readable.
- Request-token updates publish complete caller-only lists to the chat timeline, including explicit clearing and cancellation. Unsupported delivery and blocked tools show a reason beside Steps.
- Keep permissions authoritative and goal Work separate. Real isolated verification covered OpenCode publication and a same-chat switch to Codex, including completion and clearing.

## 0.225.2 - 2026-12-27

- Steps now leads with No current steps when the latest request has no updated list. Earlier work is behind View previous steps, without a historical progress bar or a long warning.
- Task list details holds a readable date and the original request. Unknown ownership remains Saved steps. Replacement lists reset disclosures; status-only updates keep the reader's choice.
- The new history and details buttons have 44px compact touch targets. Current task progress and workspace artifact scoping are unchanged.

## 0.225.1 - 2026-12-27

- Steps keeps its source request and labels older lists as last recorded instead of treating chat activity as task execution. Explicit empty updates clear prior lists, and completed native OpenCode task writes retain cancellation.
- Reopening Activities and timeline resets reconstruct derived history instead of trusting stale complete caches. Incomplete history stays marked partial.
- Activities Artifacts now lists only files from the current workspace, across its chats. Other workspace records and unknown ownership are excluded without deleting files or changing project-wide agent tools.

## 0.225.0 - 2026-12-27

- New swarms use goal-driven autonomous work by default, from `/morphise-swarm`, drafts and approved Activities proposals. Existing board swarms and fixed-split history stay on their original runtime.
- Work puts the goal, verified progress, blocker and next action first. Task evidence, prior attempts and accepted work expand on demand. Stop/Resume stays coordinator-only.
- Header, composer and workspace indicators track accepted outcomes, not agent activity. Failed status reads show uncertainty instead of stale completion. Draft retries reuse the original coordinator without replaying uncertain delivery.
- Keep provider permissions, approval checks and distinct stable goal/legacy tools. Real-provider verification covered claim, submission, reporting-turn completion, exact-attempt acceptance and accepted state after an isolated daemon restart. No measured efficiency or native-device claim.

## 0.224.0 - 2026-12-27

- Add opt-in `/morphise-goal outcome | acceptance criteria` for autonomous goal-driven work, with durable assignments, claim-before-work, explicit submitted versus accepted results, bounded recovery and a concise Goal Work view.
- User interruptions and Stop remain recorded across restart. Resume restores tools and requests reconciliation rather than replaying old work. Unknown delivery and damaged state stay visible as unresolved.
- Keep existing board swarms, sessions, provider permissions and tool contracts unchanged. New goal tools use distinct stable names.

## 0.223.10 - 2026-12-26

- Swarm workers use a distinct status-only tool contract, preventing OpenCode tool-definition conflicts with coordinators in the same working directory. Worker management restrictions stay enforced.

## 0.223.9 - 2026-12-26

- Sub-agent provider icons now measure 12 px. Status indicators and other row icons keep their existing sizes.
- Invalid agent-folder stores are preserved in unique backup directories, avoiding collisions when two stores are rejected within one millisecond.

## 0.223.8 - 2026-12-26

- Sub-agents now show their provider icon with the status indicator at the bottom-right. Regular chat and workspace row icons are unchanged.

## 0.223.7 - 2026-12-26

- Completed now orders projects and workspaces by the time shown on their rows when sorting by activity. A new completion moves its project immediately. Running chats no longer push older finished work ahead of newer results.

## 0.223.6 - 2026-12-26

- Nested chat source icons now measure 12.5 px. Workspace source icons stay at 14 px. The provider and status ring keep their size and position.

## 0.223.5 - 2026-12-26

- Nested chat titles now use 13 px at the default text scale and sit 1 px higher. Sidebar New badges use 10 px. Workspace titles, timestamps and row heights stay unchanged.

## 0.223.4 - 2026-12-26

- Nested chats stay on one line when selected. The provider sits just below the bare source icon and moves left to make room for a status ring.

## 0.223.3 - 2026-12-26

- Nested chat providers now match the 8 px status ring and line up with it on the opposite corner. The workspace provider stack stays at 10 px.

## 0.223.2 - 2026-12-26

- Nested chats show the provider on the lower-left of the source tile, opposite the status indicator. Selecting a chat expands it to show its latest message.
- Published pages and standalone output images stay in their original chat rows when a reply finishes. Interactive forms no longer get appended a second time after the reply. Previously moved forms keep their saved positions.

## 0.223.1 - 2026-12-26

- Nested chats now start with the source icon. The provider appears on the right just before the timestamp and uses the same size as the workspace provider icons.
- Chat titles, timestamps, source tiles and minimum row height match the workspace. Long titles still truncate. The workspace provider stack stays in place.

## 0.223.0 - 2026-12-26

- Open Cleaner → Advanced review to explore disk use, compare scans, inspect project build folders and developer caches, and review macOS app data and system health. These checks are read-only. No new automatic cleanup categories.
- Enable older installers in General → Cleaner for duplicate checks and macOS package and disk image details. ZIP name previews are a separate opt-in. Cleaner checks disk images again before moving them to Trash on macOS.
- History keeps the latest 20 manual cleanup receipts in memory. It shows skipped items, available Trash locations and the measured change in free space on the Paseo volume. Reloading the client or changing hosts clears receipts.

## 0.222.0 - 2026-12-26

- Machine cleaner is now Cleaner. Existing settings and exclusions stay in place.
- After a plan finishes, Activities asks whether to review actionable leftovers. Review shows the items and their checks. Not now leaves them alone. Plan completion never removes anything.
- In General → Cleaner, turn on Include older installers to find DMG, PKG, MPKG, ISO and XIP files unchanged for at least 30 days, even below the large-file threshold. This scans only configured folders. Installer candidates require manual review.
- Cleaner checks file identity again before moving a scanned file to the Trash. Activities checks plan files too and withholds cleanup when child status cannot be verified.

## 0.221.9 - 2026-12-26

- Session stats and Artifacts stay connected during large Swarm refreshes. Swarm counts steps in small pages and shares overlapping requests.
- The parent chat button above the composer uses the same hollow blue status ring as chat tabs. It respects reduced motion.

## 0.221.8 - 2026-12-26

- Messages adds optional smooth scrolling for new replies and keeps your place when you send with Enter while reading earlier messages.
- General → Extras adds browser audio control for inactive workspaces or inactive workspaces and tabs on Paseo Desktop. Playback continues.
- Both features start off and can be changed independently without a reload.
- Activities now calls the team card and its controls Swarm.

## 0.221.7 - 2026-12-26

- Swarm uses quieter tabs, controls and cards across Overview, Board, Members, Graph and Raw.
- Graph replaces the bees and honeycomb with initials, status dots and rounded task groups. The map and GIF export share the new design. Mentions uses plain labels.
- Replay controls wrap on narrow panels so Export GIF stays within reach.

## 0.221.6 - 2026-12-26

- Quick Replies uses a soft, rounded background and a question count. Select a progress mark to revisit a question. Single choices still advance without submitting.

## 0.221.5 - 2026-12-26

- Quick Replies labels questions and moves to the next question after a single choice. The last answer stays open for review. Selecting an option never submits the form.
- Activities separates Swarm board totals from linked chats. Worker statuses use quiet marks beside their labels and completed names fade slightly.

## 0.221.4 - 2026-12-26

- Finished unread chats and sub-agents stay in Awaiting until read, including in workspaces with running chats.
- Quick Replies are on by default on web and desktop. The Messages switch works independently of Restyle Paseo.
- Activities gives the Swarm board title its own line. Worker rows show names and status without repeating coordinator instructions.

## 0.221.3 - 2026-12-26

- Removed the instruction below the expanded Subagent calls list in Activities.

## 0.221.2 - 2026-12-26

- Activities folds completed subagent calls into one row. Expand it to see names. Failures stay visible in the summary and appear first in the list.
- Managed swarms and linked chats keep their own controls above call history. Chats needing input come first.

## 0.221.1 - 2026-12-26

- Eligible main chats now ask the model to use Morphise's proposal tool first for swarm requests. Free-text routing depends on provider support and model behavior. Use `/morphise-swarm <task>` for a direct start in an idle chat without a pending proposal.
- Review a proposal in Activities and choose **Start Morphise Swarm** to send it to a coordinator. Up to five workers share your workspace and consume provider quota. The fixed split with separate worktrees remains available.
- Activities groups recent native subagent calls, linked child chats and the shared board under Swarm. Native rows show the latest reported call status. Use the subagents menu above the message box for provider details. Existing work stays where it started.
- Shared starts reject stale proposals, changed permissions and duplicate approvals. If dispatch fails after approval, check the board before requesting a new proposal.

## 0.221.0 - 2026-12-26

Requires Paseo 0.22.3 or later on both the app and daemon.

- Simple questions use compact quick replies on the web and desktop. Longer answers wrap. Detailed options and previews keep their full layout. Paseo still handles selection, custom answers and submission.
- Use `/morphise-swarm <task>` to start a shared team. In a draft, choose a setup first. Starting authorizes the coordinator to run up to five workers at once in the same workspace. Workers consume provider quota and can edit shared files. The existing proposal and worktree flow remains available.
- Open the swarm board from Activities or Open Swarm Board. Search posts, reply, inspect workers, replay activity and stop the team. Stopping archives workers and retains local history. Mixed providers and discovery of external Antigravity history are off by default.
- Expanded workspace cards leave 4 px below the last nested highlight, matching the side inset.

## 0.220.0 - 2026-12-26

- Review a chat preview with pins or boxes and add selected feedback to the draft without sending it.
- Remember supported choices on this device for a specific chat and revision, or forget them.
- Adjust sliders and choices as a morphise-live reply arrives. Charts can use those values immediately.

## 0.219.6 - 2026-12-26

- Single commands, command groups and thoughts use the same spacing. Expanding a group keeps its nested steps together.
- Text replies keep their padding when streaming finishes, so the surrounding command rows stay in place.

## 0.219.5 - 2026-12-26

- Activities shows the chat status and time on one quiet line. The Next card is gone. Needs you and Failed commands remain available.
- The Pull requests header keeps its count pill. Long repository names shorten with an ellipsis so the PR number stays visible. Lists that are entirely merged show that status once in the header.
- Grouped command summaries have balanced space above and below, both folded and expanded.

## 0.219.4 - 2026-12-25

- Nested chats use smaller titles, timestamps and icons. The provider mark and source icon sit closer together without changing the row height.
- Sidebar runtime labels show the recorded duration without the / 24h suffix. The tooltip and screen reader label still explain the 24-hour window. The ~ still marks partial coverage.

## 0.219.3 - 2026-12-25

- Hover and selection highlights now leave 4 px of the workspace card visible on both sides. Timestamps and action buttons keep 6 px of space on the right.
- Nested chats now show the provider mark first, aligned under the workspace icon. The source icon and its status indicator follow.

## 0.219.2 - 2026-12-25

- **Sidebar: a workspace and its chats share one card.** The lighter block now covers the open workspace row and the chats listed under it, at the full width of a row, so the group reads as a single card.
- **Sidebar: chat icon first.** Each listed chat opens with its source icon, directly under the workspace's icon, and its provider's mark follows. Chats are no longer indented and no line is drawn to them; sub-agents still sit one step in, on a line from their chat's icon.

## 0.219.1 - 2026-12-25

- **Sidebar: chats under a workspace sit on a block.** The chats listed under an open workspace now share a slightly lighter block, so they read as one group. Sub-agent rows and the "Show more" row stay inside it.
- **Sidebar: provider mark beside the chat icon.** Each listed chat opens with its provider's mark in a column of its own, left of its source icon. The mark no longer overlaps the icon's corner. The provider marks under a workspace's icon are unchanged.

## 0.219.0 - 2026-12-25

- **Activities: Next.** A new first card says the one thing to do next: answer a permission prompt or a question, look at a failed turn, command or test run, fix failing checks or requested changes on a pull request, get it reviewed or merge it, answer the question the reply ended on, review changed files, or nothing. Its header is amber when it needs you and red when something failed.
- **Activities: Timeline.** One thin bar shows how the chat's time was spent: working, waiting on you, idle and failed, with the total of each under it. It covers the turns whose start and end are known, so turns stored before this version are left out.
- **Activities: Files changed.** A new card lists the files the chat edited or wrote, the latest first, each marked New or Edited with the time. It keeps the last 60.
- **Activities: decisions in History.** A turn whose reply ended on a question now shows what was asked and what you answered, or "Not answered yet". The History header counts them, and "Show only the decisions" keeps just those turns.
- **Section titles line up.** The arrow in front of Awaiting, Ongoing, Completed and Quick Chats took a 24 px column, which pushed the title further right than the Bots section's. It now takes 12 px, so the titles start at the same place.

## 0.218.8 - 2026-12-25

- **Rows rail design: one row.** Rows now puts every icon, the navigation icons and then the footer icons, in one centred row above the list, with no row below it. The icons move closer together when the sidebar is too narrow for all of them.
- **A chat that asks a question is in Awaiting.** A chat that ended its turn on a question ("Waiting on you") used to stay under Completed, because Paseo reports it as finished. It, and its workspace, now count as waiting on you everywhere the sidebar reads a status: Status sections, the status dot, filters and counts. A Done or Unread mark on the workspace still wins. Awaiting's summary now says "waiting on you" where it said "permission".

## 0.218.7 - 2026-12-25

- **App rail: Rows icons are centred.** In the Rows design the icons of both rows sit in the middle of the sidebar, next to each other.
- **Activities: no coloured card edge.** A card that needs you, and a proposed swarm, no longer have a coloured line around them. Their header icon and title, with the count, take the colour.

## 0.218.6 - 2026-12-25

- **App rail: Rows icons start at the left.** In the Rows design the icons of both rows now sit next to each other from the cards' left edge, instead of being spread across the width. The list now ends as far above the bottom row as it starts below the top row.

## 0.218.5 - 2026-12-25

- **App rail: Rows design.** Settings → Sidebar → App rail → Rail design has a third choice, Rows. It has no column: the navigation icons sit in a row above the list and the footer icons in a row below it, each spread evenly across the width, so there is no empty stretch between them and the list takes the full width. The Icons choice (Outlined or Filled) applies to it too.
- **Islands: themes removed.** Settings → Appearance no longer lists Floating Islands · Night and Floating Islands · Day. The floating layout itself is unchanged and takes the space between panels from the theme in use.

## 0.218.4 - 2026-12-25

- **Activities: colour is back, as a signal.** A state is a small tinted capsule: the chat's state under its title (Working blue, Done green, Needs you amber, Failed red) and where a pull request stands (Merged purple, Closed red, CI passed green). Finished steps and turns have a soft green check, and merged pull requests their purple mark.
- **Activities: counts in capsules, fuller bars.** A card's count sits in a gray capsule beside its title. Bars are 4 px and rounded; the Steps bar is green, and the time bar shows the model in blue and tools in purple, each named with a dot of its colour.
- Card titles and icons stay gray, and **Activities look** in Settings still turns colour and motion off.

## 0.218.3 - 2026-12-25

- **Minimal rail: outlined or filled icons.** Settings > Sidebar > App rail has an **Icons** choice under Rail design, shown for the Minimal design: Outlined (the default) or Filled. An icon with no filled version keeps its outline.
- **Status sections: pressing a workspace opens its latest chat there.** In Completed, pressing a workspace row opens its latest finished chat; in the other sections, the latest chat in that state. It used to open the workspace as it was.
- **Status sections: one row looks open.** A workspace listed in two sections is bright only in the section that holds the open chat; its row in the other section is dimmed like any other.

## 0.218.2 - 2026-12-25

- **App rail: outlined, dimmer icons.** The filled icons are gone. Icons rest dim and brighten when you point at one, focus it or have its screen open. The first icon's top meets the first card's top, and the last icon's foot meets the last card's.
- **Status sections: a workspace unfolds only where its open chat is.** In Completed (and the other sections), a workspace whose open chat is elsewhere stays collapsed.
- **Activities: calmer cards, smaller text.** Card titles are muted, finished steps, turns and merged pull requests are gray, and the bars are thinner, so only what needs you or is running stands out. Text is 1 px smaller. Nothing was removed.
- **Needs you: cleaner questions.** Each question has a small dismiss button beside it, answers sit below it, and the footer shows how many are picked next to the one Send answers button. A picked answer is outlined brighter.

## 0.218.1 - 2026-12-25

- **Islands: the status bar matches the sidebar.** It keeps the sidebar's colour in place of the workspace panel's.
- **Status sections: ordinary rows only.** A workspace listed in a second section because of one of its chats is now a normal row that shows that chat's state, time and message. The quiet name-only row is gone, and its chats show only while the workspace is open.
- **Provider icons are back on the chat's tile.** The column of provider icons before the time is gone.
- **App rail: smaller, filled icons.** 16 px, down from 18, and filled. An icon with no filled version keeps its outline. The Minimal rail is 40 px wide. Its first icon stays level with the first card and its last icon with the last card at the foot.
- **Session stats in Activities: the token total is in the header.** It no longer takes a row of its own, and the four readings under it stay in one row on a narrow panel.

## 0.218.0 - 2026-12-25

- **Islands: the status bar belongs to the workspace panel.** It was pinned to the window's foot, so it hung below the rounded panel with square corners. Now it is the panel's own foot: same width, same corners, at every spacing.
- **Islands: custom spacing.** Spacing has a fourth choice, Custom, from 0 to 32 px in steps of 1. Changes show at once, also while Settings is open.
- **Islands: two switches removed.** "Floating header and panes" and "Recent workspaces in the header" are gone. The header stays part of the workspace panel.
- **Morphise theme: the header matches the sidebar.** The title row and the tab row use the sidebar's colour (#0E0E0E) in place of the chat's. Morphise Glass is unchanged.
- **The sidebar lines up.** Every icon sits in one column and every name starts at the same place, with one row height for projects. A nested chat's provider moved from its tile to just before its time.
- **Bigger icons in the app rail.** 18 px, up from 14. The Minimal rail is 42 px wide, up from 38.
- **A clearer Session stats card in Activities.** The token total leads, then turns, steps, first token and speed in one row, then a bar each for cache hits and for model against tool time.
- **Gray icons on Activities cards.** Colour is left for states: a step's mark, a pull request's mark, and the edge of a card that needs you.
- **A quieter status line in Activities.** One gray line with a small mark, such as "Working · 21m · Last tests failed", in place of bold blue and red words.
- **Dragging a card fast to the edge of the panel scrolls it.** A quick drag that came to rest at the edge sometimes did not scroll.

## 0.217.0 - 2026-12-25

- **The Activities panel has more icons and quiet colour.** Three card colours, on the icon only: blue for the work (Now, Steps), purple for teamwork (Pull requests, Members), teal for what came out of it (Session stats, Evidence, Ready to paste, Artifacts, Close out). The state at the top, each pull request and each finished turn now have a mark of their own, and the buttons that had only words have an icon.
- **It moves a little.** Running steps show a turning ring, a step's mark grows into place when its state changes, progress bars ease to their new length, and arrows and folded cards open smoothly. The device's reduced motion setting is followed.
- **One switch turns it off.** Settings → Chat → Activities look, "Colour and motion in Activities". It is on by default and kept on each device. Red, amber and green for a state stay either way.

## 0.216.0 - 2026-12-25

- **Islands: a floating layout and a New workspace dialog.** Ported from [Floating Islands](https://paseo.sh/plugins/jeroenfrenken/islands) by Jeroen Frenken (MIT). Settings → General → Islands has a switch for each, both off by default. The layout turns the sidebar, the workspace, the files panel and the header into rounded panels with space between them, with three spacings and two themes of its own. The dialog opens New workspace over the current workspace.
- **Finished chats of a running workspace show under Completed.** A workspace was listed in one section only, so its chats in another state were listed nowhere. Now each section that has a matching chat shows the workspace's name on one quiet line, with only those chats.
- **The provider icons under a row follow its section too.** They showed the workspace's latest three chats, whatever their state. Now they show only the chats that section lists.

- **The Minimal app rail is tighter and even.** Its buttons were evenly spaced, but without borders the space you see is between the icons: 15 px at the sides and 26 px between them. It is now 12 px on every side, and the rail is 38 px wide instead of 44. The first and last icons stay level with the cards beside them.

## 0.215.0 - 2026-12-25

- **Awaiting, Ongoing and Completed list only what matches.** The chats and sub-agents under an open workspace are now in the section's state too, so a finished chat no longer shows under Ongoing. Classic's status filter now covers sub-agents as well.
- **Project icons are one size in the sidebar.** A GitHub avatar chosen as a project's icon was 14 px beside the 16 px pictures of other projects. All are now 16 px.
- **A Minimal design for the app rail.** Settings → Sidebar → App rail → Rail design. It removes the buttons' borders, narrows the rail from 52 to 44 px and leaves the same 4 px on every side of a button. Bordered stays the default.
- **An answered question goes.** It stayed under **Needs you** after you pressed an answer, or replied in the chat, until the agent's next reply had been read. Now it goes at once, and stays only if the answer could not be sent. With several questions you pick the answers and **Send answers** sends them in one message.
- **The chat's heading is no longer a sentence cut mid-word.** When the title is only the start of the first message, Activities shows what the chat is for, or that message cut at a whole word. **Name this chat** beside it writes a real title. A renamed chat shows its new title without a rebuild, and sub-agents get the same headings.
- **Numbers and labels in Activities read correctly.** Long times show hours ("18h 29m"), large counts have separators, and a wrapped line no longer splits a value from its unit or starts with a dot. "Steps" counts only the failures of the current turn, and a step left open when the chat stopped reads "not finished", not "running". A command that has not arrived yet reads "Running a command".
- A picked option is announced as picked by screen readers in the desktop and web apps, wherever Morphise uses its own option buttons.
- **The Artifacts card is shorter.** Each artifact is one line: its title and how long ago. File names show when you open one. This chat's artifacts come alone, and "Show all" adds those of the project's other chats. Copy output instructions and Refresh are small buttons beside it.
- **History reads as a timeline.** Turns hang on one line, with a dot, or an icon for a turn that failed or was stopped. The time is at the right, and "(no reply)" shows only for a turn with nothing else to show.
- **Failed commands say why in Claude chats.** They showed only "failed", because Claude's error text was not read. Each now has its error line, its exit code and how long ago. "Last tests" can now tell a failed run in these chats too. A chat's earlier failures get theirs after its next turn or **Rebuild**.
- A script typed into a command (`python3 - <<'E'`) is named by its opening comment or first telling line.
- The keyboard's focus ring on a card's header shows whole. Only its lower edge did, as a gray bar.

## 0.214.0 - 2026-12-25

- **Activities cards can be reordered.** Drag a card by its header (press and hold first in the iOS and Android apps); a line shows where it lands. The order is kept on each device, for every chat, and a card with nothing to show keeps its place. **Arrange cards**, at the top, shows only the headers with arrows to move them, and has **Default order**.
- A proposed swarm has the same header as the other cards.

## 0.213.0 - 2026-12-25

- **Close out replaces Clean up in Activities.** Besides the plan file and the worktree Paseo created, a finished chat now lists the worktrees it made itself, their local branches once merged, and a main checkout that is behind origin. Each shows only when it applies, needs a second press, and has **Keep**. An item that could lose work is disabled, with the reason. Nothing is fetched or pushed, and origin is not touched. The first time you open Activities for an earlier chat, it reads that chat once more to find its worktrees.
- **The top of Activities stays in place.** The chat's title, state, facts and **Rebuild** no longer scroll away.
- **Session stats are a card in Activities.** It shows tokens, cache hit, turns, steps, speed and times, and its button opens the whole Session stats panel. The Stats button in the top bar, its popover and its chat picker are gone; the most used skills and MCP tools are in the panel.

## 0.212.0 - 2026-12-25

- **Activities covers the whole chat.** **Now** shows what you asked last and the tool call under way. **History** replaces Recent turns: every turn from the first message (up to 200), with what you asked, how the reply starts, file changes and the steps it finished. Press a turn for those steps and its reply. Pull requests, evidence, plan files and the first message also come from the whole chat, not only its latest messages. A chat from an earlier version is read once when you open it.
- **Project artifacts are in Activities.** Its own tab is gone. The **Artifacts** card lists this chat's artifacts first, then those of the project's other chats. Press one to preview, open, show in folder, copy, delete or add it to a chat, as before. An open Project artifacts tab closes by itself, and "Open project artifacts" in the Command Center opens Activities.
- **The plan is no longer repeated at the end of the chat.** Activities has it as **Steps**. The setting "At the end of the chat" is now "In Activities"; the sidebar and in-chat choices are unchanged. The end of the chat still shows the open follow-up task. The card's duration per step and its "planned" and "revisions" facts are gone with it.
- **A long list of pull requests is short at first.** Open ones and the newest 5 finished show; a button shows the rest.
- **Activities is the first tab of the right sidebar.** The first time you open each workspace on a device, Activities is added before Files and Changes and selected. The sidebar stays open or hidden as it was, and folders open in Files stay open. If you close or move Activities later, it stays that way. In the iOS and Android apps, add it from the sidebar's **+** menu as before.

## 0.211.0 - 2026-12-25

- **Activities blocks are gray cards.** Each block has a soft gray fill, a step off the background in the sidebar and in a tab, in dark and light themes. Only **Needs you** and a proposed swarm keep a line around them.
- **Activities says each thing once.** The chat's facts are one line under its goal. The number of failed commands shows on their card, not also at the top. A failed command shows its error line; its exit code and time show when you open it (the exit code stays on the line when there is no error text). Finished pull requests are gray, so colour marks the open ones.

## 0.210.0 - 2026-12-25

- **Activities shows formatted text instead of Markdown marks.** Bold and code are drawn in the goal, steps, questions and **Recent turns**. **Started from** and **Ready to paste** are drawn like a chat message, with **Show more** for long text. Press a turn to read the reply (its first 2,000 characters); a turn recorded by an earlier version opens after you press **Rebuild**.
- **A failed command says what failed without a press.** Its line starts at the command that matters (`git merge`, not `cd` or `git -C` with a long path), with the error line and the exit code. Press it for the whole command.
- **Activities is easier to scan.** Each block has a thin frame and an icon, the chat's title comes first, **Needs you** stands out, and rows react to the pointer.
- **No false "Last tests failed" after a command that also writes a file.** An apostrophe in the text of a heredoc hid the test run that followed it, so an older failure stayed.

## 0.209.0 - 2026-12-25

- **Activities is calmer, with everything still there.** Blocks share one header that folds them; **Needs you** always stays open. A pull request is one line with one word for where it stands (Merged, CI failed, Needs review); its stages show by themselves while it is open. A failed command is one line that opens to its error and buttons. Failures of earlier turns and finished steps start folded, and **Dismiss all** clears a list of failures.
- **Pull requests a chat only read about are gone.** The list takes links only from `gh pr create` and `gh pr edit`, not from a file the chat printed. A chat from before this version updates on its next turn, or when you press **Rebuild**.
- **No false "No file edits" or "Last tests failed".** The first showed when a chat changed files through the shell. The second stayed when a later test run sat inside a loop or a condition.
- **Project artifacts and Side chat have the same background as the other panels** in the right sidebar and in a tab.
- **Security: only Morphise's own artifact tools are approved without asking.** With **Approve artifact tools without asking** on (the default), a tool from another MCP server could be approved by using the same title. Approval now needs the server and tool identity that Paseo reports; a request without it waits for you.

## 0.208.0 - 2026-12-25

- **Activities says how a chat stands in pills.** "Last tests passed", "1 command failed", "1 of 2 merged", "3 file changes", "Read only". A failed command sits under the step it happened in, with its error line and **Copy command**.
- **Pull requests show how far they are.** Open, CI, review and merged, read with the GitHub CLI on the daemon. Without it, a pull request shows as before.
- **Evidence.** Links to dashboards, logs, traces and CI runs from the chat's messages, in one list. Links that carry a key or token are left out.
- **Clean up when a chat is done.** Move the plan file it wrote to the Trash, and remove its worktree, each with a second press. Remove is disabled, with the reason, while work could be lost.
- **The sidebar says when a chat waits on you.** A workspace's second line shows "Permission needed" or "Failed", and with the Activities helper on "Waiting on you" with the question, instead of the latest message.
- **Activities has the same background as Files and Changes** in the right sidebar.

## 0.207.5 - 2026-12-25

- **Activities reads at a glance in the right sidebar.** It opens with the chat's state and name, not your first message (which was often an answer such as "1-a, 2-b" and showed twice). **Needs you** shows only when something does. A long plan shows the step under way with the steps around it, with **Show all** for the rest. **Recent turns** and **Started from** fold to one line each. Tighter spacing, and Rebuild is an icon.
- **Pull requests are the ones the chat made.** The list (renamed from Shipping) shows only pull requests that the chat's own commands printed, such as `gh pr create`, not every link a reply quoted. Each one opens on tap.

## 0.207.4 - 2026-12-25

- **Activities lives in the right sidebar.** Pick **Activities** from the right sidebar's **+** menu (next to Terminal, Agent and Preview). It shows the chat you have in focus and follows you as you switch chats; while a file or terminal has focus, it keeps the last chat. The pill above the message box is gone. The Command Center item "Open this chat's Activities" now opens it in the right sidebar. Activities can still be dragged into the main area like other sidebar tabs.

## 0.207.3 - 2026-12-25

- **An Activities pill opens Activities.** Paseo's "+" tab menu lists only workspace tabs, and Activities belongs to one chat, so it never appeared there. An **Activities** pill now sits above each chat's message box (next to Notes); it reads "Activities · 2" when two things need you. The Command Center item "Open this chat's Activities" still works.

## 0.207.2 - 2026-12-25

- **Activities keeps what the helper found.** A permission prompt or a new turn while the helper was thinking could wipe its questions. Questions now stay until a newer reply arrives or the helper is turned off, and the helper runs once per reply, on the chat's own model.
- **Activities' state clears.** A prompt left open by a canceled turn no longer shows "Waiting on you" forever, and after a daemon restart a chat stored as working is checked again.
- **Swarms can't get stuck.** **Finish now** sends the parts that reported and stops waiting; an archived part no longer blocks the results; a part that ends by asking you something isn't counted as done. The proposal names the model and mode the parts run with, and warns when that mode runs tools without asking. Parts' reports reach the chat marked as reports, not instructions.
- **Fewer false hides.** Commit hashes and file paths are no longer hidden as secrets; tokens in permission prompts now are. Overlap warnings catch a folder and a file inside it.

## 0.207.1 - 2026-12-25

- **Activities reads chats another agent started.** A sub-agent's or swarm member's prompt arrives as a message from the other agent, not as your message, so its brief had no goal, no "Started from" and no recent turns. Those messages now count as prompts.

## 0.207.0 - 2026-12-25

- **Activities beside each chat.** A new Activities tab shows where a chat stands without scrolling: its state and since when, its goal, what needs you, its steps, the pull requests it linked, failed commands (with "Ask the agent to fix"), text ready to paste, where it started, its last 10 turns and its sub-agents. Blocks show only when they have something. The tab title counts what needs you. Everything is read from the chat itself, except the goal, questions and paste text, which come from an optional helper (Settings, Chat, off by default) that reads only the latest reply. Key-shaped text is hidden.
- **Swarms.** Ask a chat to split a task across agents: it proposes 2 to 5 parts (goal, files, done condition), and nothing starts until you press Start in Activities. The split warns when two parts share a file and can give each part its own worktree. Each part runs as a sub-agent with the chat's model and mode; when all have reported, their results go back to the chat in one message.

## 0.206.0 - 2026-12-25

- **Workspace checkpoints are gone.** The Checkpoint tab in the "+" menu, the Checkpoint section of Workspace details (and its refresh button), the sidebar line that showed a checkpoint's blocker or verified result, and the `workspace_checkpoint` tool agents received are removed. No checkpoint had been saved on this host. The work-recording file (`plugin-data/morphise/work/records.json`) keeps its turn records; any saved checkpoints in it are cleared, and the empty field stays so an older Morphise version can still read the file.

## 0.205.0 - 2026-12-24

- **Machine cleaner is one simple list.** The Overview, Findings and Operations tabs, the category cards, the risk bars and the risk filter are gone. The screen shows free space, a category switch and a search, then every finding in one list: each row is a name, a word when it needs care ("Review" or "Risky"), one line of detail and its size; Info still opens the full facts. One "Scan again" button replaces Quick scan and Deep scan.
- **Select all where it helps.**
  - **Select all** above the list ticks every item shown, after the category and the search; items the search hides are never ticked. It reads "Clear selection" once everything shown is ticked.
  - **Select safe only** ticks just the items rated safe.
  - Each group's header box ticks or clears its whole group, and shows half-ticked when only some are.
  - The bar at the bottom adds **Clear** beside **Clean**.
- **Scheduled cleanup.** Under the list, Scheduled cleanup (off by default) runs daily or weekly on the daemon and removes only the kinds you allow, with a Select all: old logs and backups, developer caches, and empty worktree folders. It only ever removes items the scan rates safe, through the same checked cleanup, so worktrees with files, branches, plugin copies, broken workspaces and large files always wait for you. **Run now** runs it at once. It records each run (removed, freed, skipped and why) before it starts, so a crash is not repeated, and waits for an app to connect after the daemon starts, because the scan needs Paseo to see which folders are in use.

## 0.204.1 - 2026-12-24

- **File links in agent replies open in big workspaces.** Paseo finds a file named by a path relative to the workspace (such as `apps/brevo/services/x.py:85`) with a search that reads at most 20,000 entries. A workspace holding several repositories and their worktrees has far more (78,904 in one checked here), so the file was never reached and the link said "No file found". Every agent is now asked to name files by their absolute path, which Paseo opens directly with no search. Agents pick it up the next time they open (a new chat, or an existing one after it resumes); replies already written keep their old links.

## 0.204.0 - 2026-12-24

- **More in a project's menu.** A project heading's ⋯ menu (also right-click or long press) now has:
  - **Rename…** changes the name Paseo shows for the project (`paseo project rename`), or goes back to the folder's name.
  - **Change folder…** for a project whose folder was moved or renamed, or whose repository was renamed. Paseo can't move a project, so this adds the new folder as a project and copies the old one's name, group, colour, icon, project note and New workspace defaults to it, then offers to remove the old one. Chats and workspaces stay with the old project. A folder that is already a project keeps its own settings.
  - **Open in editor** opens the project folder in VS Code, Cursor or Zed on the daemon's computer, and **Reveal in Finder** (Show in folder off a Mac) shows it there.
  - These show for projects on the daemon Morphise runs on, and not for independent projects.
- **A missing project folder says so.** A project whose folder is gone shows "Folder missing" beside its name, and its menu puts Change folder first. Git commands that ran in a missing folder reported `spawn git ENOENT`, which reads as git not being installed; they now say "Folder not found" with the path, for example in New workspace defaults and the branch list.

## 0.203.0 - 2026-12-23

- **Delete archived Quick Chats permanently.** In Quick Chat's Archived view, each chat has a trash button beside Unarchive. After a confirmation that says it cannot be undone, Paseo removes the chat and its whole history (`paseo agent delete`; the plugin SDK has archive but no delete), and the chat's scratch folder goes to the Trash so saved files can still be recovered. Only an archived chat in Morphise's Quick Chat folder can be deleted; the daemon checks again before deleting, reads back from Paseo whether the chat is gone (its delete can finish after the command gives up) before touching the folder, finds an already-deleted chat's folder by its name, and keeps a folder another chat works in, inside, or above. The chat's background workspace and registered folder stay in Paseo.

## 0.202.0 - 2026-12-23

- **Machine cleaner.** A new screen (sidebar header row, or "Machine cleaner" in the Command Center) that finds what fills the disk on the daemon's computer and removes only what you tick and confirm. Adapted from Machine Cleaner by dutchakdev (MIT, v1.2.0; see NOTICE.md).
  - **Disk meter** for the drive that holds Paseo's data, and an estimate of what the ticked items free (files sent to the Trash counted apart).
  - **Finds:** worktrees no workspace or agent uses, workspaces whose folder is gone, plugin copies and data Paseo no longer loads, merged branches whose upstream was deleted, old daemon logs and config backups, about twenty developer caches (npm, pnpm, Bun, Yarn, pip, uv, Cargo, Go, Gradle, Xcode DerivedData, Homebrew, Playwright and more), app caches, and files above a size you set.
  - **Each row** shows size, last change, last commit, uncommitted and unmerged work, lock state and what removing it would lose.
  - **Nothing is ticked after a scan;** you tick each item. A cleanup re-checks each item first and skips one whose risk changed. Worktrees go through `git worktree remove` (never a recursive delete), branches through `git branch -d`, broken workspaces are archived, caches are emptied but kept, and large files go to the Trash.
  - **Settings › General › Machine cleaner:** log and backup retention, a grace period for recent worktrees, plugin and cache scanning on or off, the large-file size and folders, and excluded paths. Stored for the host.

## 0.201.3 - 2026-12-23

- **Notes work on iPhone and iPad.**
  - The line being edited showed only its first row and cut the rest off. It was held at a height measured once, and the phone's text box did not report its new size from inside Paseo's sheet. The line now sizes itself to its text, wrapped rows included.
  - Return on the phone keyboard now ends the line and starts the next one, continuing a list, as Enter does on a computer. Before, it put a newline inside the line being edited.
  - Backspace at the start of a line joins it to the line above on a phone too, and a line opens with the cursor where you tapped.

## 0.201.2 - 2026-12-21

- **The Notes dialog's header is just the dropdown.** The "Notes" title and its icon are gone; the header shows only the dropdown that picks the Project, Workspace or Chat note, and the close button.

## 0.201.1 - 2026-12-21

- **The edited line now matches the rendered note.** Opening a line for editing made its text larger (15 px against the rendered 14 px) and drew it in a different font, so the whole paragraph rewrapped and jumped. The edited line now uses the content text size from Settings > Appearance, as Paseo's Markdown does, and Paseo's interface font.

## 0.201.0 - 2026-12-21

- **Scope dropdown beside the Notes title.** The Project, Workspace and Chat tabs are gone. The dialog's header reads "Notes" with a dropdown beside it showing the note in view (for example "Workspace · This workspace"); its menu lists all three, each with what it belongs to and whether it has a note.
- **Smoother editing.**
  - The line being edited is in the same size, weight and spacing as when it is rendered (headings stay heading-sized), so nothing jumps when a line turns editable and back. It fades in quickly (off with reduced motion) and the cursor takes the accent colour.
  - The text box now keeps its own text while you type, instead of being reset from each render. Typing fast while a save finished could drop a character before; it no longer can.
  - The edited line's height is fitted on the element itself, without another render, which removes an update loop the browser test caught when a line grew.

## 0.200.2 - 2026-12-21

- **Notes no longer lose text.** Saving every second could write an older version of a note over newer typing: after each workspace save the editor read the note back, and a read that arrived after more typing replaced the text you had typed, which the next save then stored. What you type is now the only truth while the editor is open: the note is read once when the tab opens, nothing read later replaces it, and saves only write.
- **Saves after each pause in typing, not every second.** A note is saved 0.4 s after you stop typing, one save at a time, always with the newest text; switching tabs or closing saves anything left. If a save fails, the text stays and the footer says why.
- **The line being edited grows with its text.** A long line that wraps was held to one line's height, so its top was cut off. It now grows to fit, shrinks as text is deleted, and rewraps when the window is resized.

## 0.200.1 - 2026-12-21

- **Sidebar order follows the time each row shows.** Ordering by activity (the default) sorted workspaces, and with them their project groups, by when you last typed in a workspace, while each row's time ("1m") shows the newest of that and its agents' own last activity. A workspace whose agent had just worked could sort below one you had prompted more recently but that was idle since. Both now use the same time: the newest of your last message and the agents' last activity. "Your groups" ordered by last use follows it too.
- **Notes: no highlight on the line being edited.** The line you are typing in has no box or background, and rendered lines no longer light up on hover (the pointer shows a text cursor instead), so the note reads as one page.

## 0.200.0 - 2026-12-21

- **Notes edit in place, line by line.** The Write and Preview switch is gone. The whole note shows rendered, and the line you are on shows its Markdown text instead, in the same place and font, so nothing jumps. Click any line to edit it; the rest stays rendered.
  - **Enter** ends the line and starts the next one, continuing a list: `- `, the next number, or a new open task `[ ] `. Enter on an empty item ends the list. **Shift+Enter** is a new line inside the same block.
  - **Backspace** at the start of a line joins it to the line above. **Up** and **Down** at the first or last line move to the line above or below. **Escape** shows the line rendered again, without closing the dialog.
  - Tasks show a real checkbox that ticks with one click and saves; done tasks are struck through. Fenced code blocks and tables are edited as one block, since they only render whole.
  - Clicking below the last line adds a new one. An empty note opens ready to type.
- **Markdown rendering completed.** Each line renders through Paseo's own Markdown renderer, as replies do: headings, bold and italic, links, inline code, quotes, numbered and bulleted lists, code blocks and tables. Task lists, which Paseo's renderer shows as plain `[x]` text, get Morphise's own checkboxes. Space between lines follows the note's blank lines.
- Saving is unchanged: every second while typing, and on switching tabs or closing.

## 0.199.1 - 2026-12-21

- **Notes dialog redesigned.** One clean sheet instead of two boxed panes:
  - Tabs are an underlined row across the top (Project, Workspace, Chat), as Paseo's own tab bars are drawn, with a small dot on a tab that has a note.
  - A note reads rendered (**Preview**) and is written as Markdown (**Write**), one at a time on the full sheet, switched at the top right. A note with text opens to read; an empty one opens ready to write.
  - The dialog is a reading width (up to 760 px), not the full screen; the editor has no box inside the box, and the rendered note is left-aligned.
  - A footer line shows the save state ("Saved 13:42:07", or why a save failed) and the size. Saving is unchanged: every second while typing.

## 0.199.0 - 2026-12-21

- **Notes open in a large dialog.** The Notes pill now opens a dialog in the middle of the window (up to 1,080 px wide on desktop and web; a bottom sheet on phones), drawn like Morphise's other dialogs, with Project, Workspace and Chat tabs that show what each belongs to and a dot on the ones that have a note.
- **Markdown with a live preview.** Each tab shows a Markdown text box beside its rendered preview, which follows as you type. On a phone, Write and Preview switch between the two.
- **Saves every second.** While you type, the note is saved once a second, never twice at once; switching tabs or closing the dialog saves what is left. The status line shows the last save time, or why a save failed (your text is kept).

## 0.198.0 - 2026-12-21

- **Notes pill.** A **Notes** pill above each chat's message box opens the notes for that chat's **Project**, **Workspace** and **Chat**, one tab each. Notes are Markdown: read rendered, edited as text, saved a second after typing stops (and when you press Done or close). It opens on the narrowest tab that has a note, and its label counts the notes with text ("Notes · 2"). A workspace with no project says so on the Project tab. Turn it off in Settings → General → Extras.
  - Where each note lives: the chat note is the one the Notes panel already used (the chat's metadata), so earlier notes show; the workspace note is on the workspace's metadata; project notes are one host settings document, `project-notes`, keyed by project id, because Paseo gives projects no metadata.
- **Notes panel renders Markdown.** The chat Notes panel shows the note rendered, with Edit to change it.
- **Credits:** the tabbed pill follows Contextualise's attach pill (the idea only; no code copied).

## 0.197.1 - 2026-12-19

- **Morphise Glass: neutral sidebar.** The green, blue and violet glows behind the window are gone. The page behind the glass is near-black with two faint white glows, and the sidebar is clear, colourless translucent glass (a lighter tint, 4% white), with its rim, sheen and edge bend unchanged.

## 0.197.0 - 2026-12-19

- **Morphise Glass, redesigned.** Rebuilt after Apple's Liquid Glass as described by [Liquid Glass Design](https://liquidglassdesign.com) (its CSS and SVG, background and glassmorphism guides):
  - The sidebar floats as one rounded pane of glass, inset from the window, over a near-black page with soft green, blue and violet glows. Glass on a flat dark page has nothing to catch, so the glows give it light.
  - Each pane is a thin lens, not frosted film: a light tint, a small blur (10px, was 28px) with more saturation, a top rim brighter than the bottom, a sheen from the top left, and a shadow lifting it off the page.
  - In Paseo desktop the backdrop bends only at each pane's rim, through a displacement map drawn for that pane's size and corners. It replaces the noise ripple across the whole pane. Other browsers keep the glass without the bend.
  - The chat is a solid sheet again (glass stays out of the content layer), so replies read on one colour. Section headings in the sidebar are dense enough that rows scrolling under them stay hidden.
  - The message box is a glass capsule with a green glow while typing; menus and header buttons share the glass.
  - Reduced transparency or increased contrast turns every pane solid with a clear edge.

## 0.196.0 - 2026-12-19

- **Tasks moves into the Workbench.** The Workbench's tabs are now Tasks, Activity and Bookmarks, with Tasks where Agents was. The sidebar's separate Tasks row is gone; the Workbench row shows the due-task count instead. Tasks, Today and Archived links, the Open Tasks actions and reminder links open the Workbench on that list.
- **Agents view removed.** The Workbench's Agents tab, and its "Show the Agents view" switch in Settings → Agents, are gone, with the "Open Workbench: agents waiting on you" action. Links to Agents open the view used last. The other Agents settings are unchanged. Its "Preview a title" button moves to the Command Center as **Generate a title for this chat**, which writes the title directly.
- **Reorder the Workbench tabs by dragging.** Drag a tab along the row (or a row in the side list) to move it; a long press starts the drag on phones. The order is kept on each device.

## 0.195.0 - 2026-12-19

Requires Paseo 0.22.0 or later.

- **Workspaces with no project.** Paseo 0.22.0 can start a workspace without a project. Morphise's sidebar view threw on one; it now lists such workspaces under **No project** when grouped by project, under Ungrouped in Your groups, and finds them by search. Quick Chat offers them by their folder, and project artifacts for one are kept by its own folder.
- **Archive checks.** Paseo 0.22.0 keeps a workspace open when archiving it would lose work (uncommitted changes, a running agent, a plugin's warning). Morphise used to count that as archived. Now:
  - Archive from a row's menu opens a page listing Paseo's reasons, with **Archive anyway** and Cancel.
  - Bulk archive keeps the blocked workspaces selected and offers **Archive N anyway**.
  - Auto-archive leaves them open, never forces, and logs why.
  - **Remove project** lists the reasons when Paseo keeps the project, and offers **Remove anyway**.
- **Running commands warn before archive.** A workspace with a command still running from /run or a Run button now gets a warning in Paseo's archive check naming the command, since archiving stops it.
- Agent tree notifications' settings text said "Off by default"; it has been on by default since an earlier release. It now also says that Paseo 0.22 holds its own Agent finished notification while an agent waits on subagents it subscribed to.
- Built against Paseo plugin SDK 0.22.0.

## 0.194.0 - 2026-12-19

- **Morphise Glass replaces Clawd Glass.** Settings → General → Theme now offers Morphise and Morphise Glass. Glass paints a soft dark backdrop with a faint green and blue glow behind the window, and draws the sidebar, header, message box and menus as frosted, curved glass with a bright edge. In Paseo desktop the glass also bends what is behind it slightly (an SVG filter that only Chromium runs); browsers without it show frosted glass. A saved Clawd Glass choice opens as Morphise Glass. Clawd Glass's code and its credit are removed.
- **Phone notifications: two options.** Include subagents and Canceled turns, both off, as in Phone notify by opennavo (credited; no code copied).
- **App rail footer follows Settings > Sidebar > Footer with Usage off.** Turning off Usage's "Summary in sidebar" used to bring back every footer icon (Add project, Hosts, Schedules, Help, Settings) in the rail, ignoring the footer list. The rail found the footer list only by a button or test id inside it, and Morphise's footer-button markers have neither, so with Usage off the list went unseen. It now looks for the markers too.

## 0.193.1 - 2026-12-19

- **v0.193.0 installs again.** Paseo builds plugin code only from `client/`, `server/` and `shared/`, and Folder sat in `extras/folder/`, so the install build failed. Folder now lives in `client/folder/`, `server/folder/` and `shared/folder/`, and each file names its source in its first comment. A test now applies Paseo's folder rule, type-only imports included, so a misplaced module fails the tests instead of the install.

## 0.193.0 - 2026-12-19

- **Theme picker.** Settings → General → Theme chooses Morphise (the current look), Clawd Glass Light, Clawd Glass Dark, or Auto (follows the device). The Clawd Glass styling is ported from Clawd Glass by CtriXin (MIT).
- **Extras switches.** Settings → General → Extras turns each of these on or off:
  - **Project artifacts** (on): agents save project files with `artifacts_save`, `artifacts_list` and `artifacts_read`, and a panel lists them. Ported from Project artifacts by Wojciech Lecki (MIT).
  - **Folder** (on): a file browser with compare and copy between folders. Ported from Folder by jjayjackie (MIT).
  - **Agent UI cards** (on): agents can show interactive cards with `a2ui_render`. Ported and modified from A2UI for Paseo by Joe Hutchinson (Apache-2.0).
  - **Phone notifications** (off): pushes to phones paired with Paseo when an agent finishes, fails or asks for permission, through Expo's push service, with a Test button. Written for Morphise; the idea comes from Phone notify by opennavo.
- **Workbench Calendar removed.** Workbench keeps Activity, Agents and Bookmarks. A saved Calendar tab opens one of those instead. Agent work is still recorded for the sidebar's runtime label, and stored records are kept.

## 0.192.1 - 2026-12-19

- **Stats and Remind me popovers have room again.** Since Paseo stopped padding plugin popovers, both drew their text against the popover's edges. They now keep a 16px margin on every side and scroll when taller than the popover. The Stats popover is also tidier: even spacing between its parts, quieter counts under Most used, and a one-line footer. Every reading it showed is still there.
- **The Stats panel fills its pane.** It no longer stops at 1400px wide with an empty strip on the right. With a single turn, the Turns card shows just that turn's row; the bar chart and the picked-turn line appear from two turns on.

## 0.192.0 - 2026-12-18

- **Muted rows can keep their colour.** A new switch, Monochrome muted rows (Settings → Sidebar → On this device, under Mute inactive rows), chooses whether muted rows also turn grey. On, the default, looks as before. Off, muted rows only fade, keeping their branch, diff and provider colours. Status marks keep their colour either way. Web and desktop only: native rows only ever fade.

## 0.191.1 - 2026-12-18

- **Stacked provider icons.** When a workspace row shows three chats' provider icons, they now stack: they overlap by 5px instead of 3px, and each icon behind has a small round notch where the one in front sits. The notch is cut out of the icon rather than painted, so it matches the row when hovered or selected, in any theme. Rows with two icons look as before.

## 0.191.0 - 2026-12-17

- **Adding or removing a repository reaches open workspaces too.** A repository added to an independent project now appears as a folder in every open workspace, on that workspace's branch, and shows in its Files pane. Removing one takes its folder out of every open workspace after saving its branch back to the repository; a workspace with uncommitted changes in it keeps the folder, and Morphise says which. Workspaces that missed a repository (such as one added before this version) get it when Morphise starts.
- **A cleaner, wider Repositories page.** Each repository shows its name, a short path (`~/…`) and its own remove button; adding has one row with the field, Browse and Add.

## 0.190.0 - 2026-12-17

- **Add and remove repositories from an independent project's menu.** The ⋯ menu on an independent project in the sidebar now has **Repositories**: it lists the project's repositories and folders, adds one by Git URL or path (with Browse in the desktop app), and removes one after a confirm. New workspaces get the change; existing ones keep the repositories they were made with. Settings › Projects still has the same controls.

## 0.189.0 - 2026-12-17

- **Claude Artifacts (off by default).** Settings › Agents › Claude Artifacts gives Claude agents claude.ai's Artifacts tools: publish a page as an artifact, update it, read, list and delete your artifacts, and answer their comments. Artifacts go to claude.ai under the Claude provider's account and stay private until you share them. Needs a claude.ai sign-in; applies to Claude agents started or reopened after you turn it on. Adapted from alt3rn4t0r's Claude Artifacts plugin.
- **HTML pages: three more checks before you see a page.** The layout check now sends a page back when an image didn't load, when a chart or drawing has no size, or when the page paints its own background instead of sitting on the chat. Adapted from hansnow's Visual Replies.
- **Fixed:** the layout check's "text is cramped against its box" warning missed text in solid black boxes.

## 0.188.3 - 2026-12-17

- **HTML pages follow your text size.** A page's body, small and code text now use the sizes from Settings › Appearance (text and code size), and its headings scale from them, so a page reads at the same size as the replies around it. Before, pages always used 15px body text, larger than a chat set to 14px. A change in Settings reaches pages already open.

## 0.188.2 - 2026-12-17

- **The page kit's own parts use the type scale too.** Table headers, stat labels, chips, buttons, inputs, legends, tooltips and player readouts now draw at the scale's body or small size (they were 13px and 14px), so a page built from the kit passes its own layout check.

## 0.188.1 - 2026-12-17

- **HTML pages keep to one type scale.** Agents are told to size text only with the page's scale (body, small and six heading sizes, all following Paseo's text size), and the layout check now sends back a page that sets its own sizes (such as 1.15rem or 0.85rem), naming each size and an example, for the agent to fix before you see it. Code and small text use the scale's small size.

## 0.188.0 - 2026-12-17

- **HTML pages now show on iPhone and Android.** A page an agent draws in the chat runs on your phone, sandboxed in Paseo's own WebView, sized to its content, in your theme. Links open in the browser and the page's Ask buttons fill the message box. Before, phones showed only a note and the page's source. Show and copy source are still in the page's title row.

## 0.187.1 - 2026-12-16

- **Chat text no longer shows through the pills above the composer.** The pill row (subagents, Attach, Auto-fix, changes) floats over the chat, so a reply scrolled under it drew through the pills. The row now has the pane's background, with a short fade above it.

## 0.187.0 - 2026-12-16

- **Keep awake survives a restart.** The choice is remembered across a reload or update of Paseo or Morphise. Caffeine comes back by itself; Cocaine comes back as Caffeine with a **Turn Cocaine back on** button, since it needs your password again.
- **A clearer Keep awake menu.** Off, Caffeine and Cocaine as three choices, what is on now at the top, the chosen one marked with an accent edge and a check.
- **Focus mode is no longer in the status bar.** Paseo's own Cmd+Shift+F still hides the side panels.

## 0.186.4 - 2026-12-16

- **GitHub avatars for independent projects.** An independent project's **Colour and icon** menu now offers the GitHub avatars of its repositories' owners. It showed none, because the repositories live outside the project's own folder; they are now read from the project's list.

## 0.186.3 - 2026-12-16

- A workspace row with only a branch (no pull request) lines its branch name up under the title and message again; its branch icon stays centred under the source tile.

## 0.186.2 - 2026-12-16

- A workspace row's last line keeps its first icon centred under the source tile, and spaces everything after it evenly (the pull request number no longer sits farther from its icon than the rest).

## 0.186.1 - 2026-12-16

- A workspace row's last line: its first icon (pull request or branch) sits centred under the source tile and the provider icons, and the text after it starts where the title starts.

## 0.186.0 - 2026-12-16

- **The agent gets the whole output.** Sending a command's output to the agent (by hand or automatically) now sends up to 1,000 lines whole, instead of a summary past 200 lines. Longer output still goes as a summary with the full log saved for the agent.
- **More room for the branch name.** A workspace row's last line (pull request, checks, branch) now starts under the provider icons, at the row's left edge.

## 0.185.0 - 2026-12-16

- **Keep awake** in the status bar, right after Focus mode (Mac). **Caffeine** keeps the screen and the Mac awake while the lid is open. **Cocaine** keeps it awake even with the lid closed: it asks for your Mac password, and sleep comes back on by itself when you turn it off, when Paseo or Morphise stops, or below 10% battery.

## 0.184.0 - 2026-12-16

- **File and folder icons.** Paseo's Files panel and file tabs show Material Icon Theme's icons (the VS Code set): about 1,200 file types and 4,500 folder names, with open and closed folders.
- **Cmd+Shift+O** opens the system file browser and the picked file straight in Paseo's editor.
- **Option+Cmd+N** makes a new `untitled.md` in the workspace and opens it in Paseo's editor.
- Both shortcuts can be changed in Settings → Shortcuts and are in the Command Center.

## 0.183.0 - 2026-12-16

- **Browse for a file.** The File tab has a folder button beside the path box (desktop app) that opens the Mac file browser, starting in the workspace's folder; the file you pick opens in Paseo's editor.
- **A cleaner File tab.** One centred row: the path box, the browse button and Open, with a one-line note or error below.

## 0.182.1 - 2026-12-16

- **Independent project folders keep hiding your local files.** A repository's own `.git/info/exclude` (for example a local `docker-compose.override.yml`) now applies in each workspace's copy too, so those files no longer show as changes. Workspaces converted by 0.182.0 get it when the daemon starts.

## 0.182.0 - 2026-12-16

- **Independent project workspaces show every file.** Each repository is now a real folder inside the workspace instead of a link to a worktree stored elsewhere, so Paseo's Files panel, chat file links ("No file found") and search reach them. Each folder is a clone sharing the source's history; archiving copies the branch back to the source first. Existing workspaces are converted when the daemon starts, keeping uncommitted and ignored files.
- **Open any file by its path.** The File tab is now a path box instead of a list of the workspace's files: type a full path, a `~` path or a path inside the workspace to open it, or a new path to create it.

## 0.181.0 - 2026-12-16

- **GitHub avatars as project icons.** A project's **Colour and icon** menu offers the GitHub avatars of its repositories' owners (its folder's `origin`, and each repository inside it). Choose one to keep it as the project's icon.
- **Open or create a file lists every repository in the workspace.** A workspace that holds several repositories, as an independent project does, now lists each repository's own files, not just the files of the folder around them. Up to 50,000 files are listed.

## 0.180.0 - 2026-12-16

- **Open or create a file from the + menu.** A workspace's + menu has a **File** item, and the Command Center has **Open or create a file**. Type to find any file in the workspace and open it, or type a new path and create it as an empty file (with any missing folders). Either way it opens in Paseo's own file tab, which edits and autosaves it. New files are only created inside the workspace's folder, and an existing file is never overwritten.

## 0.179.3 - 2026-12-16

- **The branch line lines up with the text above it.** A workspace row's last line now starts at the same left edge as its title and message, whether or not the row shows a message, instead of starting under the source tile.
- **Push and pull as arrows.** Commits to push and to pull show as an up arrow and a down arrow with their counts (↑2 ↓1), in place of "2 to push · 1 to pull".

## 0.179.2 - 2026-12-16

- **A branch without a pull request shows its branch icon.** A workspace row's last line leads with the pull request when the workspace has one; without one, it now leads with a branch icon instead of showing the branch name alone.

## 0.179.1 - 2026-12-16

- **Pages always fill the chat's width and show at full height.** Every page, table and paragraph now spans the whole reply column at every size, instead of tables sizing to their content and the page stopping at 960px, which left empty space on the right of wide chats. Agents are told to make every block full width and to show all content at its natural height, with no inner scroll boxes. A table too wide for a phone still turns into a card per row.

## 0.179.0 - 2026-12-15

- **Agents design their own pages.** A page's own CSS now wins over Morphise's built-in look, which becomes the default a page starts from. Agents are told to design each page for its content (type, colour, spacing, hover and focus states) and to make it work from 360px to 960px. Pages that style tables, headings, cards or buttons are no longer rejected; only CSS with unbalanced braces is.
- **Better defaults** for pages that don't style themselves: tables with a quiet header and a line under each row instead of a box round every cell, a frame that fits the table, larger stat values, tinted status chips, underlined links and tighter heading type.

## 0.178.0 - 2026-12-15

- **Chat pages fit the reader's screen.** A table too wide for the screen turns into one card per row: the first cell is the card's title and every other value sits under its column's name, so a phone reads every column without scrolling sideways. A table that fits stays a table.
- **Tables are as wide as their content.** Short columns sit together instead of spreading across a wide chat, and a column of numbers has its header aligned with its values.
- **A readable width in a wide chat.** A page is at most 960px wide, so text and tables don't stretch across a large window.
- **Stat tiles don't leave one alone on a row.** On a phone, three or more tiles stack in a single column instead of two side by side and one alone.

## 0.177.3 - 2026-12-14

- **The branch line's original icons are back.** The pull request state icon and the CI icon (green check, red cross, yellow loader) are drawn in their own colours again, without the filled squares 0.177.2 put behind them. The line keeps its full width, its single gap and no branch icon.
- **Uncommitted changes as an icon.** While a checkout has uncommitted changes, an amber pen icon sits just before the branch name, and the branch name keeps its own colour instead of turning amber.

## 0.177.2 - 2026-12-14

- **The branch line uses the row's full width.** A two-line workspace row's last line now starts under the source tile and provider icons instead of beside them, so a long branch name has more room.
- **Status cards on the branch line.** The pull request state and its CI each show as a white single-line icon on a small rounded square in the status colour: the state in green (open), purple (merged), red (closed) or grey (draft), and CI as a check on green, a cross on red or a dotted loader on yellow. The branch icon is gone; the branch name stays, amber while the checkout has uncommitted changes. Every item on the line is the same distance apart.

## 0.177.1 - 2026-12-14

- **No disc behind provider icons.** The small provider icons under a workspace's source tile, and the one on a chat tile's corner, no longer sit on a sidebar-coloured disc, which showed as a black square or circle behind them.
- **The pull request leads the branch line.** A workspace row's pull request moves from the title line to the front of its branch line: its state icon and number (no `#`), then its CI as an icon in place of the coloured dot: a green check when checks passed, a red cross when one failed, a yellow loader while they run.

## 0.177.0 - 2026-12-14

- **A workspace shows its newest pull request, not only the checked-out branch's.** After each chat turn the daemon records the newest GitHub pull request link the chat's replies or shell output named in the workspace's own repository (your own messages never count), with its state, review, merge status and checks, and checks an open one again every 5 minutes. The row badge, hover card, Open and Copy pull request, the Checks panel and the status bar all follow it; with none recorded, the branch's pull request shows as before.
- **Monitoring and analytics chats get their own source icons.** The bug icon is for error trackers only (Sentry, Bugsnag, Rollbar and similar). A chat about Datadog, Grafana or similar monitoring shows a pulse line, and one about Amplitude, Mixpanel or similar product analytics shows a bar chart. These tools rank above Slack, Jira and the rest, as Sentry did, and when a title names more than one, the first named wins.
- **Status bar: pull request, merge and CI.** A new Pull request item shows the shown workspace's pull request as `#1017 open · conflicts · CI failed`, with the state icon; its details give the review, merge status and which checks failed. The Branch item adds commits to push and pull (`fix ↑2 ↓1`).

## 0.176.11 - 2026-12-14

- **The Quick Chats header counts use the status colours.** Working is the rows' running blue (it was the theme's accent colour), finished and not yet seen is green, failed is red, and waiting on you is yellow. Each count's text and pill now take the colour of its own spinner.

## 0.176.10 - 2026-12-14

- **The Quick Chats header uses the workspace rows' status spinners.** Its waiting, failed, unread and working counts draw the same mini spinner, size, colours and speed as the workspace and chat rows, in place of the older dot-in-a-ring mark. The counts, their order and their labels are unchanged.

## 0.176.9 - 2026-12-14

- **iOS: the sidebar's floating controls float over the rows.** The list no longer ends with an empty band under Paseo's floating Search, Settings and New controls; rows run on to the bottom edge under them. Android, desktop and web are unchanged.

## 0.176.8 - 2026-12-14

- **Sentry chats get their own source icon** (a bug), read from "Sentry" in the title or a `sentry.io` link in the first message. Sentry wins over Slack, so "Scan Sentry issue from Slack thread …" reads as Sentry.
- **iOS and Android: no gap above the floating controls.** Morphise's sidebar view now runs under Paseo's floating Search, Settings and New controls, as Paseo's own list does, and its lowest list ends with room for its last row to scroll clear of them. Desktop and web are unchanged.

## 0.176.7 - 2026-12-14

- **No status bar in the iOS and Android apps.** The bar drew as a "Focus mode" row above the phone sidebar's floating controls, whatever the device's switch said. It is now never drawn there; desktop and web are unchanged.

## 0.176.6 - 2026-12-14

- **Archive in the workspace menu:** reads "Archive workspace" in red, without the workspace's title. The first press turns it into "Press again to archive" on a red fill with white text (adding "has local work" when there is any). The bulk bar's confirm step uses the same words. Screen readers still hear which workspace it archives.

## 0.176.5 - 2026-12-14

- **Touch screens: no empty space under workspace rows.** A two-line workspace row reserved room for two rows of hover buttons, which touch screens never show; that left a gap under the row's last line. The row now takes its content's height there.

## 0.176.4 - 2026-12-14

- **iOS and Android: status spinners turn.** They were drawn still, because the turning came only from a web stylesheet. They now turn with React Native's own animation at the same speeds, and stop for reduced motion or while the app is in the background.
- **Touch screens: chat rows keep their time.** A chat row's reminder button showed in place of its time, because touch screens have no hover. A long press on the row still opens the reminder picker.

## 0.176.3 - 2026-12-14

- **Status spinners keep their colour:** on a muted row, status spinners (and the source tile carrying one) only fade; they no longer turn grey. Text, provider icons and the pull request checks dot still fade and go monochrome.

## 0.176.2 - 2026-12-13

- **Quick Chat rows:** each row now leads with the same source tile as a workspace row (its source icon, with the status spinner on the tile's corner) and the provider icon under it, in the workspace rows' style. A finished Quick Chat you have opened shows no spinner.

## 0.176.1 - 2026-12-13

- **Status spinners:** the blue working spinner turns at the same speed as the arc loader on the composer's background-task pill (one turn every 0.9 s, was 0.7 s). Both read one shared constant, so they stay in step.

## 0.176.0 - 2026-12-13

- **Status spinners:** every status dot (sidebar rows, chat rows, sub-agents, Quick Chats, agent tabs) is now a mini spinner: a faint ring with one bright quarter turning. Running is blue and turns fast; waiting on you (yellow), failed (red) and a finished chat not yet opened (green) turn slowly. Reduced motion stops them.
- **No pull request state:** a finished chat with an open or draft pull request no longer shows a mark once opened; the row's pull request badge already shows it.

## 0.175.0 - 2026-12-13

Settings are down to the choices that turn something on or off or decide what you see; every option that only tuned how a feature looks or behaves is gone, fixed at the setup Morphise is tuned for. No feature is removed.

- **Kept:** every feature and its on/off switch; the Controls tab (your own buttons, pills, controls, slash commands, Command Center items, New workspace presets and prompts); the sidebar's List, Group by, Sort by, Then by, Status order, Classic or Status design, each status section's own options, the "…" filters, Show background workspaces, steps card placement, and the Your groups ordering switches; the Agents and Tasks List/Board toggles; Jira connection, Add project location, reminder sound and notification, Quick Chat model memory.
- **Fixed:** sidebar rows (spacious, two lines, 5 per group, branch, time in status, bold group names, folder icons, GitHub avatars, muted inactive rows at 60%, recent activity first over 7 days), the three status tabs, the status bar's look and items, chat rows (compact tool rows, folded thinking, merged steps, notices, timestamps, 12 output and 30 code lines), the selection bar, pictures, previews, run output, rich text, pages, Quick Chat's look, Workbench navigation, agents board cards and lanes, agent titles, Auto-fix's polling, triggers and behaviour, the rail and navigation, header buttons, and the arc loader.
- **Removed:** the Look tab (the Morphise theme is built in; Restyle Paseo's switch moves to Chat, Messages), Layouts, the Advanced JSON editor, the style layer (custom CSS and hidden parts), the conversation-detail header button and the Command Center items that set removed options.
- **Saved settings:** the profile moves to version 5; options Settings no longer offers are dropped when read, so a profile saved by an older Morphise still loads. A fresh install starts as the current setup.

## 0.174.6 - 2026-12-13

- New loader, Arc: a faint full ring with one bright quarter turning round it. It replaces the dot ring wherever the dot ring was chosen (the working indicator and composer track pills), and is in the loader gallery.

## 0.174.5 - 2026-12-13

- A workspace's hover card drops the "Click Info for agents, usage and workspace details" line and shows more at a glance: project, branch (with uncommitted changes, commits to push or pull, and changed lines), pull request and checks, chats, sub-agents and how many are running, services, labels, last prompt and creation time, and folder. Each line shows only when it has something to say.

## 0.174.4 - 2026-12-13

- The workspace hover card shows a reminder as one short line with its date and time ("Reminder: Mon 15 Dec, 09:00", plus how long ago once due), instead of the task title and note, so the card's other lines stay in view.

## 0.174.3 - 2026-12-13

- A row's reminder moves from the source tile's corner to a small alarm just before the time on the first line, muted, or orange once due. Its time, task and note show in the workspace row's hover card; the alarm itself has no hover. On a muted row a due reminder keeps its colour, and one not yet due fades with the row.

## 0.174.2 - 2026-12-13

- Reminders move off the workspace row's last line onto the source tile: a small alarm on its top-right corner, muted, or amber once due. Hovering it shows when it is due, the task and its note. Chat rows get the same badge. On a muted row a due reminder keeps its colour.

## 0.174.1 - 2026-12-13

- The busy ring in a composer track pill (background tasks, sub-agents, heartbeats) now shows the same loader as the working indicator, drawn in the muted text colour so the pill stays monochrome.
- The sidebar rail's footer buttons sit as far apart as its header buttons (8px between bordered or filled buttons, 4px otherwise); they were 4px apart below 8px-spaced header buttons.

## 0.174.0 - 2026-12-13

- New defaults, so a fresh install or a reset starts like the setup Morphise is tuned for: the Morphise sidebar view, Mute inactive rows, turn recaps, Quick Chat, agent tree notifications and asking agents to check UI changes in the browser are on unless turned off. Saved choices are unchanged.
- The profile settings document moves to version 4. Upgrading drops options Settings no longer offers (none yet; later releases remove them one tab at a time, each fixed at the current setup's value).

## 0.173.3 - 2026-12-13

- The status dot on a sidebar source tile now sits inside the tile and slightly overlaps the source icon's lower-right corner (by 2px, ringed in the tile's colour), like the agent tab's dot but less; it used to hang off the tile's outer corner.

## 0.173.2 - 2026-12-13

- Codex and OpenCode icons are white (the theme's text colour) everywhere: agent tabs, chat tiles, under workspace tiles and in Quick Chats. Their logos are monochrome, so the teal and blue tints from 0.173.1 are gone; other providers keep their brand colours.

## 0.173.1 - 2026-12-13

- A new chat's tab shows the blue running dot while Paseo creates its agent, in place of Paseo's own ring; every tab Paseo gives a status now gets Morphise's dot, not only agent tabs.
- Provider icon colours are richer, so Codex, OpenCode, Copilot, OMP, Antigravity, Kiro and MiniMax read as their own hue instead of near-white on the dark sidebar and tabs. Claude and Pi are unchanged.

## 0.173.0 - 2026-12-13

- The status dot no longer shows a merged pull request (purple). A finished chat with a merged pull request shows no dot once opened, or the white unread dot before; the pull request badge on the row still shows the merge. Settings → Status dots lists the five dot states: waiting on you, running, failed, PR open and unread.

## 0.172.0 - 2026-12-13

- No dot unless there is a status: a finished chat you have already opened, with no open or merged pull request, now shows no dot in the sidebar or on its agent tab (it used to show grey, or white on the chat you were in). The **Done, nothing to ship** state is gone from the Status dots legend.

## 0.171.7 - 2026-12-13

- **Mute inactive rows** now also fades the pull request checks dot after a row's PR number (green passed, amber running, red failed); it was the one part of a muted row that kept its colour.

## 0.171.6 - 2026-12-13

- **Mute inactive rows** now covers everything in a row: the source tile, its status dot and the provider icons fade and go monochrome with the row's text, and come back on hover or focus. With the setting off, every row keeps its colours.
- Provider icons keep their brand colours again on every row; the muting setting alone decides when a row goes monochrome (the 0.171.4 always-grey change is undone).

## 0.171.5 - 2026-12-13

- The source icon on a sidebar tile is now monochrome white; it no longer takes its status colour (the 0.171.3 change is undone). Only the status dot carries the status colour.
- Status dots are smaller: 6px on workspace tiles and in standalone marks (was 8px), 5px on chat tiles (was 6px).

## 0.171.4 - 2026-12-13

- Inactive sidebar rows are monochrome apart from their status: provider icons under a workspace's tile and on chat tiles keep their brand colours only on the open workspace and chat. The status dot and source icon keep their status colour everywhere.

## 0.171.3 - 2026-12-13

- A sidebar row's source icon now takes its status dot's colour (amber, blue, red, green, purple, white or grey), so the whole tile reads as that status. Tiles without a status keep the muted icon.

## 0.171.2 - 2026-12-13

- The chat you are in shows its grey "nothing to ship" dot in white: on its row, on its workspace row and on its selected agent tab (Quick Chats and Bots rows too). Every other status colour is unchanged.

## 0.171.1 - 2026-12-13

- A finished chat you have not opened yet, with no pull request, now shows a white dot (Paseo's main text colour) instead of the same grey as a seen one. It turns grey once opened. Unread chats with a pull request keep green or purple. The Status dots legend in Settings lists the new **Done, unread** state.

## 0.171.0 - 2026-12-13

- Workspace rows show one very small provider icon per chat for their latest three chats, most recent first, instead of one per provider.
- Chat rows under a workspace show their own status dot on the source tile's lower-right corner and their provider on its lower-left, as workspace rows do.
- Agent tabs draw the status dot on the provider icon's lower-right corner, ringed in the tab's own colour, instead of between the icon and the title.

## 0.170.1 - 2026-12-13

- The chats card is gone: workspaces list their chats as before 0.170.0 (under the open workspace, or all, as Settings chooses). Instead, very small icons under each workspace's source tile show the providers its chats use, side by side and most recently used first (four, then a count).
- Agent tabs no longer show Paseo's running ring next to Morphise's dot. 0.170.0 hid the ring one level too high in the tab, where a running tab has nothing; it now hides Paseo's ring, failure dot and alert where they actually sit.

## 0.170.0 - 2026-12-13

- **Status dots.** Every status is one dot, in the sidebar and on agent tabs: waiting on you amber, running blue, failed red, and a finished chat green with an open or draft pull request, purple with a merged one, grey with none (or a closed one). Live, failed and unread dots pulse; a finished chat already opened holds still; reduced motion stops the pulse. On agent tabs the dot sits after the provider icon instead of Paseo's ring over it. Settings → Look → Status dots replaces the ring style, ring colour and rotation choices (saved values are kept, unused).
- **Source tiles.** Workspace rows lead with a tile for where their latest chat came from: Slack, Jira, Notion, a pull request review, a branch or repo task, a plain chat, or a Botwise bot run, with the status dot on the tile's corner. Chats under a workspace show a smaller tile. The source is read from the chat's title, then from its first message's links (the daemon reads it once from the provider log), and Botwise marks its own chats. The provider icon under the tile is gone: the chats card shows each chat's provider.
- **Chats cards.** Each workspace with chats folds them into a card: each chat's provider icon ringed in its status colour (four, then a count) and a chevron; click to unfold the chat rows. Every workspace gets one, folded unless opened; with chats listed for the open workspace only, its card starts open.
- A project's main checkout shows a small home after its name, instead of a lock.

## 0.169.2 - 2026-12-12

- Branch and Uncommitted changes now really show for the chat on screen. The sidebar view hands the status bar Paseo's own reference to the shown workspace; 0.169.1 built one from the task host, which reported nothing when the workspace was not on that host.

## 0.169.1 - 2026-12-12

- Branch and Uncommitted changes show for the chat on screen. 0.169.0 asked Paseo for the workspace by its bare id, which only resolves on surfaces Paseo gives a host; the status bar now passes a full workspace reference.
- Focus mode leaves no empty band: the bar is drawn from the sidebar, which focus mode hides, so the chat now runs to the window's foot while the bar is hidden, and gets its room back when focus mode ends.

## 0.169.0 - 2026-12-12

- The status bar drops Running, Waiting and Done today, which repeated the sidebar's counts, and adds, in this order: **Focus mode** (a button: hides both side panels, as Paseo's Cmd+Shift+F), **Branch** (the branch of the chat on screen) and **Uncommitted changes** (its lines added and removed, such as +2.1k −110). A saved list keeps its arrangement: the three new items take the places of the three removed ones.

## 0.168.0 - 2026-12-12

- The status bar sits under the chat area only: the left sidebar and the Explorer panel run the full window height, and the bar spans just the chat area. Built against Paseo 0.21.1's live desktop window: the bar finds the shown workspace's panes (workspace-pane-<id>) and takes the widest box that still spans exactly them, which stops at the sidebar and at an open Explorer panel. Screens with no workspace panes (Settings) keep a full-width bar.

## 0.167.3 - 2026-12-12

- The status bar is back to 0.166.2's full-width bar. The 0.167 attempts to put it under the chat pane only misplaced it in the desktop app (a sliver at the left, then covering the bottom of the sidebar); they are withdrawn until the chat pane can be found reliably in Paseo's real window.

## 0.167.2 - 2026-12-12

- The status bar finds the chat pane from the docked sidebar's resize handle (the same anchor the sidebar edge used before), so it sits under the chat pane only; 0.167.1 still fell back to a full-width bar in the desktop app.

## 0.167.1 - 2026-12-12

- The status bar actually shows under the chat pane. 0.167.0 took the window row's last child as the content column, but Paseo adds a zero-size element after it, so the bar collapsed to a sliver at the far left. The bar now finds the chat pane from the shown workspace's own tab row.

## 0.167.0 - 2026-12-12

- The status bar sits under the chat pane only, between the side panels: the left sidebar and the Explorer panel both run the full window height, and the bar spans just the chat pane's width. The chat pane ends above the bar instead of the whole app shrinking.

## 0.166.2 - 2026-12-12

- 10px of space (was 6px) between the status bar and the sidebar's last bottom card and the app rail's last footer button.
- The app rail's first button and the sidebar's first card start exactly at the top of the active agent tab again. They measured the first tab strip in the page, which is often a hidden one Paseo keeps for another open workspace, or the Explorer panel's own tabs.

## 0.166.1 - 2026-12-12

- The status bar's top line runs across the whole window again, over the sidebar and the Explorer panel too, as one even line.
- 6px of space between the status bar and the sidebar's last bottom card (Quick Chats) and the app rail's last footer button (Settings), which still end on the same line.

## 0.166.0 - 2026-12-12

- The status bar's edge meets the side panels at square corners again, on both sides: no rounded corner into the sidebar or the Explorer panel. The line still runs only between them, nothing under a panel.
- Even spacing in the workspace header: the space above the title-row buttons, between them and the tab row, and below the tabs is now the same. Before, the buttons sat close to the window's top while the tabs had a wide gap above them.

## 0.165.2 - 2026-12-12

- The status bar's edge actually rounds into the Explorer panel now, and stops under it, as on the sidebar side. 0.165.0 measured the first Explorer panel in the page, which is often a hidden one Paseo keeps mounted for another open workspace (zero width), so it never drew the right corner and ran the line under the panel.

## 0.165.1 - 2026-12-12

- The rule under the Explorer's Name / file-actions toolbar (and the Changes tab's toolbar) stays, as Paseo draws it. 0.165.0's rounded corner into the Explorer panel is unchanged.

## 0.165.0 - 2026-12-12

- The status bar's edge now rounds into the Explorer panel on the right as it does into the sidebar on the left: the chat pane gets a matching bottom-right corner, and the edge line stops there instead of running under the Explorer.
- No rule under the Explorer's Name / file-actions toolbar (and the Changes tab's toolbar) again, so its header area runs straight into the search box and the tree.

## 0.164.8 - 2026-12-12

- The rule under the Explorer's Files and Changes toolbars (the Name row and the diff options) is back, as 0.164.5 drew it. Only the line under the Files / Changes tabs stays removed.

## 0.164.7 - 2026-12-12

- The line under the Explorer panel's tabs is really gone. Paseo draws it as a separate 1px view under the tab rail (`tabRailDivider` in explorer-sidebar.tsx), not as the tab row's border that 0.164.5 cleared; Morphise now hides that view.

## 0.164.6 - 2026-12-12

- The Explorer panel draws no rule under its header area: the toolbar at the top of the Files and Changes tabs (sort, file actions, diff options) loses its bottom rule too, so the line 0.164.5 left under the Name row is gone.

## 0.164.5 - 2026-12-12

- The Explorer panel on the right (Files, Changes) has no rule under its tab row, and its tabs sit 4px lower, clear of the window's top edge. The row keeps its height.

## 0.164.4 - 2026-12-12

- Status bar popovers are drawn as Paseo draws its own menus and tooltips: its popover colour, a 1px `borderAccent` edge and its medium shadow, so they match the thinking and model menus. 0.164.3 used that edge on a lighter fill, where it disappeared.

## 0.164.3 - 2026-12-12

- Status bar popovers draw their edge in Paseo's own popover edge colour (`borderAccent`, as its menus and tooltips use), so they match the app's other popovers instead of 0.164.2's brighter mixed line.

## 0.164.2 - 2026-12-12

- Status bar popovers have a visible 1px edge. Their border used Paseo's border colour, which in dark themes matches the popover's own fill, so the edge disappeared; it now mixes a sixth of the text colour into the fill colour.

## 0.164.1 - 2026-12-12

- The status bar's Ports item (now named Agent ports) lists only ports agents started, not every listening port on the computer. A port counts when its process runs inside an open workspace's folder (as Orca attributes a port to a workspace) or descends from an agent the Paseo daemon started. Paseo's own processes, plugin hosts and provider servers never count. Each row names its workspace (a folder several chats share is named after its project), and Stop works only on these rows, after a fresh scan.

## 0.164.0 - 2026-12-12

- The status bar's Workspaces item is replaced by Listening ports: the number of TCP ports processes on the daemon's computer are listening on. A saved Workspaces item becomes Ports in the same place, with the same visibility.
- Its popover lists each port with its process, process id and command line, rescanned when it opens. Hover a row for a stop button: it stops that process (SIGTERM) after a fresh scan confirms the same process still holds the port. Paseo itself, the daemon and macOS system services have no stop button. Modelled on Orca's status bar ports list (`lsof -nP -iTCP -sTCP:LISTEN`).

## 0.163.0 - 2026-12-12

- Status bar popovers (an item's details and the overflow list) open just above the item that opened them, aligned to its left edge (its right edge for items on the bar's right half), instead of always at the window's right corner.
- The popover is minimal: the item's name and value on one line, the detail below in muted text, and a small x at the top right to close it. The Close and Customise status bar buttons are gone; status bar settings stay in Morphise's settings page.

## 0.162.4 - 2026-12-12

- Even sidebar gutters with filled or bordered rail buttons: the cards and rows now sit 8px from the rail's buttons, as they sit 8px from the sidebar's right edge. Before, the list started after the rail column plus its own 8px card margin, so the gap on the left was 16px against 8px on the right.

## 0.162.3 - 2026-12-12

- The status bar no longer shows a settings button at its right end. Its settings stay in Morphise's settings page; the button at the right end now appears only when items overflow, to show the hidden ones.

## 0.162.2 - 2026-12-12

- Stacked sticky status headers (Awaiting, Ongoing, Completed) now stick 4px apart below the first card's top line. Since 0.162.1 the first card starts at the tab tops, but the headers under it still stuck at the old 8px offset, so they overlapped the card above.
- The status bar has 2px of space above and below its items (was 4px).

## 0.162.1 - 2026-12-12

- The app rail's first button and the sidebar's first card now actually meet the top of the workspace's tab cards. Paseo's tabs start inside the height of the sidebar's top row, so 0.162.0's gap could only grow, never shrink, and the two still started lower; the rail and the sidebar view now lift into that row by the difference.

## 0.162.0 - 2026-12-12

- The app rail's first button and the sidebar's first card (Awaiting) start at the top of the workspace's tab cards, so the rail, the sidebar and the tab strip share one top line. The rail measures the tab strip; with no tabs on screen the usual 8px gap stays.
- The bottom section cards (Bots, Quick Chats) sit 4px apart, as the status section cards at the top do. The rail's footer buttons follow the same pitch, so each card still meets a button, and the last card and button still end on the chat card's bottom edge.
- The status bar has 4px of space above and below its items.

## 0.161.10 - 2026-12-12

- The app rail's last footer button and the sidebar's last bottom card end on the chat card's bottom edge (the pane holding the chat and composer), not on the composer's bottom edge 16px above it.

## 0.161.9 - 2026-12-12

- The app rail's last footer button and the sidebar's last bottom card now end on the chat composer's bottom line, 16px above the status bar, as Paseo places the composer. Before, both stopped 8px lower than the composer, so the three did not line up.

## 0.161.8 - 2026-12-12

- The bottom section cards sit at the same height as the app rail's footer buttons: the last card now rests on the sidebar's bottom edge, leaving the same 8px below it as the rail leaves below its last button (0.161.7 matched the spacing but left the cards 8px higher).

## 0.161.7 - 2026-12-12

- The sidebar's bottom section cards (Bots, Quick Chats) line up with the app rail's footer buttons: each folded card is 36px tall with 8px below it, the rail's own button pitch, so card and button tops and bottoms meet the same lines.

## 0.161.6 - 2026-12-12

- The status bar's edge now continues the sidebar's edge: the sidebar's vertical line comes down to the bar and turns right through a rounded corner (the chat pane's bottom-left corner), then runs along the top of the bar to the window's right edge. Nothing is drawn under the sidebar. Before, the corner sat inside the bar, curving down instead of joining the sidebar's line.

## 0.161.5 - 2026-12-12

- The status bar's line no longer runs under the sidebar. The window-wide bar is drawn as a browser popover, which brings its own default border; 0.161.3 dropped the rule that removed it, so a full-width line showed above the bar. That rule is back, so only the edge along the chat and composer side, with its rounded corner, shows.
- The edge finds where the docked sidebar ends even though Paseo's resize handle sits in a narrow wrapper of its own.

## 0.161.4 - 2026-12-12

- The status bar's edge now runs along the chat and composer side only: no line under the sidebar, and a rounded corner where the edge meets the sidebar, like the panes above it. It follows the sidebar as you resize or fold it; with no docked sidebar the line runs the full width.

## 0.161.3 - 2026-12-12

- The status bar has the sidebar's edge: a 1px line along its top and sides in the same colour as the sidebar's border, with rounded top corners. The status bar settings' Top border switch turns it off.

## 0.161.2 - 2026-12-12

- The status bar always takes Paseo's sidebar colour. 0.161.1 made that the default but kept a background colour saved in the status bar settings, so a bar set to a raised colour stayed lighter than the sidebar. The background setting is gone; the bar matches the sidebar on every theme.

## 0.161.1 - 2026-12-12

- The status bar takes Paseo's sidebar colour, so it reads as one surface with the sidebar. 

## 0.161.0 - 2026-12-12

- The status bar uses both ends of the window: provider usage, running, waiting, done today and tokens today sit at the left; workspaces and the host at the right. A bar you never rearranged takes this layout; one you arranged keeps yours.
- The status bar matches Paseo's chrome: the page background, no separator lines, Paseo's small text size (following your text size setting), medium-weight figures instead of bold, and smaller icons that brighten on hover.
- The status bar now gets the full width when Morphise's sidebar view draws it; before, it could fall back to the narrow three-item layout.

## 0.160.1 - 2026-12-12

- The status bar shows when it is on. Morphise's sidebar view now draws it itself, so it no longer depends on the Status bar row in Settings > Sidebar > Footer, which Paseo adds switched off. Without Morphise's sidebar view, that footer row still places it.

## 0.160.0 - 2026-12-12

- Morphise's agent tools (Show in Paseo, Workspace checkpoint, Auto-fix), its saved MCP servers and its browser-check instruction reach a chat only when its provider can take them, and tools a provider's Paseo tool policy blocks are left out. Settings > Chat > Show in Paseo names any Morphise tools a provider's tool policy blocks.
- Settings > Sidebar has **Use Morphise's sidebar**, which switches this window between Morphise's sidebar view and Paseo's own, and the Command Center has **Toggle Morphise sidebar** (Paseo 0.21 or later).
- Project headings in the sidebar and the project on Agents cards and rows show Paseo's own project icon. A project colour you picked, and a heading with no project, keep Morphise's letter tile.
- Morphise's sidebar, Agents view and screens follow Paseo's text size setting.
- In the Agents view's details, a sub-agent in another workspace opens in Paseo, where Paseo shows its pull request, checks and changes; one in the same workspace still opens in the details.
- On phones, the end of Morphise's sidebar stays clear of Paseo's floating Search, Settings and New workspace controls.
- A workspace that is its project's main checkout (not a worktree) shows a small lock after its name in the sidebar, and its label and tooltip say "Main checkout".
- The status bar is on by default; a device that turned it off keeps it off. It has two new items, **Done today** (workspaces that finished today) and **Tokens today** (tokens used today in Claude Code and Codex chats, for example "240M today"); both can be moved, hidden or given a click action like the others. The Activity index reads every chat log once more to count tokens.

## 0.159.0 - 2026-12-12

- App rail: Schedules moves from the rail's footer to its header. It is a Settings > Sidebar > Header item, next to Search, that you can move or turn off; it opens Paseo's Schedules. The Schedules row leaves Settings > Sidebar > Footer, and Paseo's own footer Schedules button no longer shows in the rail. Without the rail, Paseo's footer keeps its Schedules button.

## 0.158.0 - 2026-12-12

- App rail: Paseo's fixed footer buttons are now listed in Settings > Sidebar > Footer as **Add project**, **Hosts**, **Schedules**, **Help and support** and **Settings**, next to Usage and plugin footer items. In the rail, each shows only while it is on there, in one order with the other footer items (move any of them above or below the others). Each is still Paseo's own button, with its menu, tooltip and shortcut. Without the rail these items draw nothing and Paseo's footer is unchanged.

## 0.157.1 - 2026-12-12

- App rail: Settings > Sidebar > Footer alone decides whether Usage shows in the rail. Paseo adds its own Usage icon to the footer's icon line whenever the Usage footer item is off; the rail now always hides that icon, so turning Usage off removes it from the rail.

## 0.157.0 - 2026-12-12

- App rail: Paseo's Settings > Sidebar > Footer now controls the rail's footer. Each footer item it keeps on (Usage, Tags, Project knowledge and other footer rows) shows as an icon at the bottom of the rail, above Add project, Hosts, Help and Settings, in the same order; turning one off or moving it changes the rail. Usage shows its gauge icon. Items that are not rows (the status bar) stay under the list.
- App rail: Paseo 0.21's Search and New workspace leave the sidebar's top row while the rail shows. Search comes back as the rail's own Search item, ordered or turned off in Settings > Sidebar > Header; it opens Paseo's Command Center. New workspace stays in the Command Center, the keyboard shortcut and each project's plus.

## 0.156.0 - 2026-12-12

- The sidebar icon rail shows its icons again on Paseo 0.21.1. Paseo 0.21 draws each sidebar row as an empty press target with the icon and label beside it; the rail now shrinks the whole row, keeps the icon, hides the label (still read by screen readers) and keeps count badges, selection and keyboard focus.
- Upper navigation layouts (split, tiles, alignment) lay out the row's icon and label on Paseo 0.21.1 rows, and drop the Sessions row Paseo 0.21 removed.
- Back and Forward sit just left of Paseo 0.21's Search and New workspace in the sidebar's top row instead of covering them.
- Paseo 0.21's Waiting status (an agent waiting on its background work or other agents) is a status of its own: it lists under Ongoing in the Status design, counts in Ongoing's summary, joins the Active focus tab, draws in the working blue with a slow turn, and reads "Waiting on tasks". A saved status order gains Waiting right after Running.
- A test checks every Paseo test ID the web restyles query against a Paseo source checkout (`PASEO_SOURCE`), and the rail, navigation and Back/Forward browser fixtures copy Paseo 0.21.1's row markup.
- The HTML-page tool keeps preapproved provider tools that have no MCP server when it updates an agent's tool policy.
- Requires Paseo 0.21.1 or later on the daemon and app, and builds against `@getpaseo/plugin` 0.21.1. Paseo 0.20 daemons and apps no longer load this version; update Paseo first.

## 0.155.5 - 2026-12-11

- Plan card: each finished task shows when it was ticked off on its right ("22:31", with the date when it was another day), after how long it took when that is known ("9m 58s · 22:31"). Tasks ticked off without a seen start, which showed nothing before, now show their finish time. The task in progress still shows when it started.
- Plan card task marks (the plan card in the chat, not the sidebar): a finished task has a green dot instead of a tick, and the task in progress a pulsing blue dot. Pending tasks keep their hollow ring.

## 0.155.4 - 2026-12-11

- The draft mark shows once: on the chat row while its workspace is open, and on the workspace row only while that workspace is not open.

## 0.155.3 - 2026-12-11

- The draft mark also shows on a workspace row when any of its chats has text not sent yet, so a draft is visible even with the workspace's chats hidden or the row muted.
- The mark is smaller and lighter: a thin 10px pencil at a fixed soft opacity, unaffected by row muting.

## 0.155.2 - 2026-12-11

- Draft mark: a small muted pencil after a chat's name in the sidebar (chats under workspaces, sub-agents and Quick Chats) while its message box holds text not sent yet. It is not faded on muted rows, and it goes away once the message is sent or the box is cleared.

## 0.155.1 - 2026-12-11

- Independent is now the first tab and the default (Cmd+1). Its new Add from your projects list shows your Paseo projects and nearby repositories with checkboxes and a filter: tick one to add it as a repository, untick to take it out. Existing, Clone and New folder move to Cmd+2 to Cmd+4. Paths may be written with ~.
- Add project dialog, clearer without losing anything:
  - Existing: folders already added are grouped under Projects with an Added tag, and the button reads Go to project. Others are grouped under Not added yet. Rows are compact, with Git repositories marked by their own icon, and the matched part of a search is highlighted. Paseo's data folder is no longer offered. The empty and loading states explain what to type.
  - Clone and New folder: the field says what is wrong as you type, and a line shows exactly where the project will be created.
  - Independent: each repository shows whether it is a URL or a path, and has its own folder-name field (defaulted from the source, editable). Duplicate names are caught before anything is created, and the button says how many repositories it will add.
  - The footer shows progress ("Cloning web...", "Adding api (1 of 2)...") and errors with an icon. Enter is listed with the other keys.

## 0.155.0 - 2026-12-11

- Add project from the sidebar: the Add project button opens Morphise's Add project dialog. It has Paseo's Existing, Clone and New folder tabs with the same layout and keys, plus Independent, which creates an independent project with its repositories in one step and opens it.
- Paseo's own dialog, opened any other way (for example Cmd+O, Ctrl+O elsewhere), is closed as it appears and Morphise's opens instead.
- Settings, General, Add project (replaces the Independent projects page): switch the dialog off to use Paseo's own, pick the tab it opens on and the default location, and manage independent projects' repositories.

## 0.154.0 - 2026-12-11

- Independent projects: create a project made of several Git repositories (by URL or local path) under Settings, General, Independent projects. Each new workspace is a folder with one worktree per repository on the workspace's branch, so your checkouts are never edited. Local is refused for these projects. Archive removes the worktrees and keeps the task when any repository has uncommitted changes; restore brings them back.
- A project saved as Local in New workspace defaults opens as a worktree if it is an independent project.

## 0.153.0 - 2026-12-11

- Section header details: each Status card shows a short muted summary after its count. Awaiting says why items wait ("2 permission · 1 failed · 1 unread"), Ongoing the longest run ("longest 1h 55m"), Completed the latest finish ("latest 3m"). A new Section header details switch under Sidebar design (on by default) hides them. The card stays 36px, and the summary shortens first on a narrow sidebar.
- Even spacing in Status sections: the first heading under a card no longer adds extra space, and the last row gets the same space before the next card, whether the section is grouped (by project, for example) or a flat list. Later project headings in a section keep their usual gap.

## 0.152.0 - 2026-12-11

- Sticky section headers: in the Status design the Awaiting, Ongoing and Completed cards stay stacked at the top of the list while you scroll, open or folded. Rows scroll under them, and the first card still lines up with the first app rail icon. A new Sticky section headers switch under Sidebar design (on by default) turns this off. Desktop and web only; on phones the cards scroll with the list.

## 0.151.1 - 2026-12-11

- Finished, unread results now sit under Awaiting with permission requests and failures, so Awaiting holds everything that needs you. Completed keeps only results you have read. The row's New tag and state indicator are unchanged.
- Link icons check every redirect before following it (at most 5 hops), so a public site that redirects to a private or local address can no longer make the daemon contact that address. Before, the landing host was checked only after the request.

## 0.151.0 - 2026-12-11

- Status sections open by themselves when they have items and fold when empty. A manual fold or unfold lasts until the section next empties or fills.
- The section cards now match the Bots header: 36px tall, chevron on the left, count in a pill. The first card lines up with the first app rail icon.
- Drag a section card up or down to reorder Awaiting, Ongoing and Completed (long-press first on touch). The order saves to the same device setting as Status group order.
- Section menus no longer offer status filters; each section is already one status. A status filter saved by 0.150.x inside a section is ignored.
- New Show scrollbar switch under Sidebar design: off by default in Status, on in Classic.

## 0.150.2 - 2026-12-11

- Fixed: the Status design showed the old summary bar and project groups unless Group by was set to Status. It now always shows the Awaiting, Ongoing and Completed sections, with no summary bar, and applies your normal grouping (for example projects), sorting and filters inside each section. Each section's menu still overrides those choices for that section only. Row state indicators are unchanged.

## 0.150.1 - 2026-12-11

- Redesign status-group headers as neutral rounded bars without state icons or state-colored text/counts/backgrounds. Each section has its own complete grouping/sorting/filter popover and independent device preferences, Clear and Reset. Existing row state indicators and animations are unchanged. Empty sections retain recovery controls; shared row rendering preserves project actions, row-limit exceptions and recent-activity protection.

- Restore Classic's grouping, sorting and filtering in the Status design. Appearance no longer forces status grouping or replaces the saved status filter. Project/custom/activity/label/none groupings retain their hierarchy and actions.
- The Status ellipsis opens the shared options popover with inline status selections, Group by, Sort by, project/changed/pinned filters, Clear filters, Dispatch and All sidebar settings. Clear filters also resets status selections.
- Summary counts are informational, avoiding a mismatch with customized status filters. Existing indicator icons and colors remain unchanged.

## 0.150.0 - 2026-12-11

- Add an optional Status sidebar design with scoped counts, Awaiting/Ongoing/Completed groups, next-attention navigation and existing row actions. Classic remains the default; its saved grouping is unchanged.
- Customize device-local section placement above or below the main list, including Reminders, and reorder the three status groups. Stable keyed panel ownership preserves expansion while moving; reset restores legacy order. Auxiliary panels share a bounded height budget and compact exclusions remain.
- An explicit device-setting edit can save again after a refused write at the same revision, without automatic retry loops.

## 0.149.5 - 2026-12-10

- A finished plan shows once, at the end of the turn that finished it. After the next prompt it no longer appears at the end of the chat: new work doesn't carry the old plan card. A plan with tasks still open keeps showing.

## 0.149.4 - 2026-12-10

- The plan at the end of a chat shows during a live turn only while one of its tasks is in progress. A plan that is already done, or not started, from earlier work no longer sits at the end of a reply about something else; it shows again, by its usual options, once the turn ends.

## 0.149.3 - 2026-12-10

- Fixed: 0.149.2's rounded quote corners didn't reach every quote. They now also reach the replies Morphise draws in its own rows (a reply folded into merged steps, a plan row, a tool row's text), which sit outside Paseo's reply element.
- A quote inside a list item no longer sits flush against the item's text with a wide gap below it: 8 px above and 4 px below (plus the 4 px between items), so the list keeps its rhythm.

## 0.149.2 - 2026-12-10

- Quoted blocks in replies and prompts (a draft to paste elsewhere, for example) have 8 px rounded corners instead of Paseo's square ones, matching the review cards and code blocks. Desktop and web; the copy button inside a quote stays visible.

## 0.149.1 - 2026-12-10

- Fixed: plan tasks showed "done 14:13" for every task when the agent ticked several off at once, though none was seen starting. A task now shows a time only from what its updates show: how long it took once its start was seen (not for one ticked off within a second of starting), or "since" for the task in progress. The plan heading adds when it was planned and how often the agent revised it ("Plan done · all 4 tasks · planned 07:15 · 6 revisions").

## 0.149.0 - 2026-12-10

- The plan at the end of a chat shows when its tasks ran. Each finished task shows how long it took (or when it finished, if its start wasn't seen), the task in progress shows when it started, and a finished plan's heading adds how long the whole plan took ("Plan done · all 4 tasks · 41m 12s"). Agents post no times, so these come from when Paseo stored each plan update in the chat; tasks match by id, else by their text, and a reopened task loses its finish time.

## 0.148.4 - 2026-12-10

- Fixed: the plan box at the end of a chat sat almost against the step row above it. Morphise's step rows pull the next item up 8 px, and a chat footer gets no gap from Paseo, so the box now adds the row's pull-back to Paseo's 16 px: it sits as far below the last row as a review card does.

## 0.148.3 - 2026-12-10

- The plan box at the end of a chat lines up with the chat: 16 px above it and the same 8 px side inset as the review cards and step rows above (Paseo gives chat rows both but not a footer). It now starts with a monochrome list icon, and its fold chevron sits at the right end.

## 0.148.2 - 2026-12-10

- The plan at the end of a chat uses the same box as Memorise's review card: a thin border, ▸ / ▾ and one line ("4 tasks · 1 done · current step", or "Plan done · all 4 tasks") that folds to list every task.

## 0.148.1 - 2026-12-10

- Paseo's own "N/M tasks" pill above the composer is hidden while the plan shows as the card at the end of the chat, so the plan appears once. It comes back with any other "Where" choice or with the steps card off. Desktop and web only; phones keep the pill.

## 0.148.0 - 2026-12-10

- The plan at the end of a chat is now one minimal line ("Plan 2/4" and the current step) that folds and unfolds to list every task, drawn like the chat's own step rows. The filled card, its progress bar and its dismiss button are gone; "When" and "After the last step" still decide when the plan shows. The step limit, "Hide finished steps" and the progress bar apply only to the sidebar and in-chat cards, so Settings hides them for "At the end of the chat".

## 0.147.0 - 2026-12-10

- New switch under Settings, Messages, Commands: send output to the agent when a run finishes. Off by default. When on, a command from a Run button, `/run` or Rerun that exits (successfully or not) or can't start goes to the chat's agent on its own, exactly as Send would send it: long output as a summary with the full log saved, steered into a turn that is running, and once only. Runs you stop are not sent, and nothing is sent while the agent waits for your approval; the card keeps its Send button then.

## 0.146.3 - 2026-12-10

- The chat's follow-up task line waits until the chat's turn finishes; only the plan card stays at the end of a chat during a live reply.

## 0.146.2 - 2026-12-10

- The steps card's footer leaves space above it, and the chat's follow-up task is drawn as a step-style row instead of a filled card.
- Chat footer lines now share one layout with Paseo's own step rows: space above, so they never run into the row before them, the same left inset, an icon, muted text and no card.

## 0.146.1 - 2026-12-10

- Fixed: with Mute inactive rows on, a row's reminder ("due now", "in 25m") faded and turned grey with the rest of the row. The reminder now keeps its full colour, so a due reminder still stands out.

## 0.146.0 - 2026-12-10
- The steps card shows at the end of each chat by default (Paseo 0.20.3's chat footer), with the chat's open follow-up task under it; tap the task to open it. Plan updates in the chat stay as folded progress rows. Paseo before 0.20.3 draws the card in the chat as before. Settings, Sidebar, Steps card, Where has the new "At the end of the chat" choice.
- MCP tool rows, tool summaries and permission requests name the server and tool Paseo reports (0.20.3), so Codex MCP calls read "linear › List issues" instead of a bare elicitation.
- Auto-archive reads only the due workspaces from the host before archiving, instead of every workspace.
- Fixed: three settings subscriptions were never released when Morphise stopped; failed notification sends, window-use reports and an unopened Show-in-Paseo channel are logged with their error instead of dropped; website-icon and avatar failures and taken task links no longer pile up in memory.
- Built against `@getpaseo/plugin` 0.20.3; still runs on Paseo 0.20.2.

## 0.145.0 - 2026-12-09

- Sign in or reconnect remote MCP servers from MCP servers: Sign in appears on Claude Code, Codex and OpenCode servers that need sign-in or failed. It runs the provider's own login command and opens the authorization page in the browser; only an https page that returns to the daemon's computer is opened.
- Status is a small icon and one word again (Connected, Sign in needed, Failed), and the on/off switch is a compact 28 by 16.

## 0.144.0 - 2026-12-09

- Live status for OpenCode (`opencode mcp list`) and real connection status for Codex (`codex app-server`, `mcpServerStatus/list`), alongside Claude Code. Providers without a status command show none.
- Status is now a small coloured dot before the summary, named on hover and to screen readers, instead of a word.
- The on/off switch uses Paseo's small size (34 by 20) in theme colours.

## 0.143.0 - 2026-12-09

- Claude Code servers get an on/off switch. Claude keeps on/off per project, so the switch writes `disabledMcpServers` in every project Claude has recorded in `~/.claude.json`, leaving projects with their own server of that name alone; a server reads as off only when it is off in all of them.
- Each server shows its live status as one coloured word before its summary: Connected, Needs sign-in or Failed to connect. It comes from `claude mcp list` and `codex mcp list --json`, loads after the list without delaying it, is reused for a minute, and Refresh checks again. Providers without a status command show none.

## 0.142.0 - 2026-12-09

- MCP servers uses the same shell as Paseo Settings: a full-height provider list on the left with a divider, muted rows that turn foreground when selected, and the selected provider in a centered 720px detail column that scrolls on its own. Refresh moved to the list header; the backup note moved under the servers.
- Provider logos take the theme's colours (muted, or foreground when selected and in the editor title), so dark logos such as OpenCode, Pi and Muse Code stay visible on dark themes.

## 0.141.0 - 2026-12-09

- MCP servers manages global (user-level) configuration only. Project files and Claude's private per-project servers are no longer listed or edited, and workspaces and projects are no longer scanned (the "Only the first 100 project folders" notice is gone).
- Make the detail pane consistent with Paseo settings: the provider name is the section title with Add server beside it, the file and provider notes sit behind its info icon, and notices use settings cards.

## 0.140.0 - 2026-12-09

- Redesign MCP servers in Paseo's list and detail layout: providers with their logos and server counts on the left (a list you tap into on phones), the selected provider's servers grouped by configuration file in Paseo settings cards, with a switch, edit and delete on each row.
- Add and edit servers in a dialog: name, file, transport, command with one argument per line, and masked environment variables or headers. Saves and errors show as toasts; delete takes a second press.

## 0.139.1 - 2026-12-09

- Fix plugin install failing with "Cannot find module './impl/format'": the JSONC editor is now imported from its ES module build, which the daemon's server bundler can follow. A test now bundles the server entry the way the daemon does.

## 0.139.0 - 2026-12-09

- MCP servers is now one screen that manages each connected provider's own MCP configuration: one list per provider with every server in its user and project files, and add, edit, delete and on/off written into that file (Claude Code, Codex, OpenCode, Pi, oh-my-pi, Copilot CLI, Antigravity, Muse Code). The Inventory and Managed tabs are gone.
- Edits change only the affected entry and keep comments, formatting and unknown fields. Every write saves a backup under `PASEO_HOME/plugin-data/morphise/mcp-backups/` and is refused if the file changed since it was loaded.
- Servers created by Morphise 0.137 to 0.138 can be moved into the provider files; providers that cannot take a server keep receiving it from Morphise until it can be moved.

## 0.138.0 - 2026-12-09

- Open MCP servers to an inventory-first dashboard of existing native provider declarations and Morphise-managed assignments, grouped by provider and source. Managed editing remains available separately.
- Inspect known user/project configuration sources read-only with bounded parsing and sanitized metadata. Configuration state is distinct from live connection state; unsupported and incomplete coverage stay visible.
- Preserve managed drafts across view changes. Inventory does not run commands, connect to MCP servers, edit native configuration, or expose credential values.

## 0.137.1 - 2026-12-09

- Keep a completed answer's HTML and output images visible while later prompts run. Media ownership no longer depends on the entire agent being idle.
- Store all newly published HTML in lasting source storage, including direct publications. Unpublished previews and browser-only cache remain temporary.
- Add follow-up lifecycle regressions with actual page/image viewers, including repeated prompts and interactive page state.
- Recover mounted historical source turns beyond the newest history window without treating skipped history as adjacent conversation content.

## 0.137.0 - 2026-12-09

- Add MCP servers in the sidebar and Command Center: create, edit, enable, assign providers and delete host-local stdio, HTTP and SSE definitions from one compact screen.
- Keep environment/header values write-only on the daemon. Revision checks reject stale edits; changing connection details requires replacing or removing retained credentials.
- Inject enabled definitions only into explicitly assigned interactive providers on subsequent session opens. No native CLI configuration edits, automatic running-session restart, connection probes, OAuth gateway or catalog dependency.

## 0.136.0 - 2026-12-09

- Show published HTML and output-image thumbnails alongside the completed final answer, rather than requiring activity expansion. Preview screenshots remain in activity. Streaming replies keep the native rendering path.
- Associate deliverables within the actual chat and loaded turn. Incomplete or ambiguous history retains original content; source media returns when its owning answer leaves the rendered window. No transcript migration or server-side timeline writes.
- Reuse existing page/image viewers and the host's projected-reply Copy/Fork footer. Completed replies use host Markdown while page presentation is enabled.

## 0.135.0 - 2026-12-09

- Expose six existing pane-layout commands and Tasks, Today and Workbench navigation as host-rebindable actions under Settings, Shortcuts.
- Keep existing Command Center rows linked to those actions, with no duplicate rows, default key assignments or global keyboard listeners.

## 0.134.3 - 2026-12-09

- Require Paseo 0.20.2 or later on the daemon and app, and pin the development SDK to 0.20.2. No stored-data or feature behavior changes.

## 0.134.2 - 2026-12-09

- Bind turn recaps to the exact completed turn, so a delayed hook cannot summarize newer work with an older outcome.
- Read optional model details only from that turn's timeline metrics. Omit thinking and structured usage when exact-turn values are unavailable instead of copying the agent's latest state.

## 0.134.1 - 2026-12-08

- Keep update notices and other full-width sidebar content inside the space beside the icon rail, including with a wider rail. Text and update actions no longer extend beyond the sidebar edge.
- Refine the status dropdown: selection marks lead each row, counts align in a separate muted column, selected rows have a quiet background, and a divider separates All/reset from Active and Asking. Multi-selection and saved preferences are unchanged.

## 0.134.0 - 2026-12-08

- The sidebar status dropdown supports selecting Active and Asking together. Each is a checkbox, the menu stays open while toggling, and the list shows either group's configured states. The combined label counts matching rows once, even when group memberships overlap.
- All clears the selection; unchecking the last group also returns to All. Choices stay on this device, and existing single-choice preferences carry over.

## 0.133.3 - 2026-12-07

- Restore header divider, button visibility and spacing preferences on Paseo 0.20.0. Header preferences and flat/floating window styles now share row discovery that tolerates the new titlebar drag wrapper and ignores unrelated borders. Older supported headers still work.
- Clear window-style tags when the style is disabled and reset shell discovery so enabling it again restores floating backgrounds correctly.

## 0.133.2 - 2026-12-07

- Quick Chats sidebar header: its state counts now look and behave like the Bots section above it. Each count has the same ring mark (spinning while working, turning slowly while waiting or unread, still when failed), in the same order: an amber "N waiting" pill, a red failed count, a green unread count, then a blue working pill.

## 0.133.1 - 2026-12-07

- Quick Chats sidebar header: its state pills now cover every coloured mark the rows show. Before, it counted only chats waiting on you and chats working, so a finished chat you had not opened yet (green ring) or one that failed showed nothing in the header. It now adds a green pill for finished-not-seen and a red one for failed.

## 0.133.0 - 2026-12-06

- Back and Forward buttons in the sidebar's top row on the desktop app, at the right end across from the collapse button. They step through the chats and workspaces opened in this window (up to 50), like a browser's history. Shown while Morphise's sidebar view is in use.
- Fix: the **+** on the sidebar's Quick Chats section opened the Quick Chat page instead of starting a chat. It now starts a new Quick Chat with the saved model and opens it, once per click (a reload or going back does not start another). With no model available, the page opens and says to choose one.

## 0.132.0 - 2026-12-06

- On phone-sized (compact) layouts, Morphise's sidebar no longer shows the Quick Chats and Bots sections at the bottom, leaving the screen to the chat list. Reminders and Steps still show. Wider layouts are unchanged.

## 0.131.1 - 2026-12-06

- Link icons: every website shows its own icon (favicon) again, well-known sites included. Their bundled logo now shows only until the favicon arrives, or when a site has none. "Matching text" still draws one-colour logos and fetches nothing.

## 0.131.0 - 2026-12-05

- Link icons look consistent with the text: every mark is the same 1em box, aligned to the words with the same gap, at one opacity. For a link shown as inline code (`automations.json`), the mark sits inside the code chip instead of outside it.
- More icons: about 140 sites now show a bundled logo (up from 23), including Python, Docker, Kubernetes, Shopify, Stripe, Brevo, Supabase, Google Docs, Sheets and Drive, Hugging Face and more. Sites with a bundled logo keep it instead of switching to their favicon; other sites still show their own icon.
- File links get a mark for their type: code, text, image, video, audio, archive, spreadsheet, script, secret, config, data or font, plus files known by name such as Dockerfile and Makefile.
- New Icon style setting (Settings › Chat › Messages › Links): Site icons (default) or Matching text, which draws every mark in the link's colour and fetches no site icons.

## 0.130.1 - 2026-12-05

- Link icons: file links with a line reference and no folder, such as `SOUL.md:40-48`, now get their file mark. Before, the part before the colon was read as an address type (like `mailto:`), so these links had no mark. Line references in the forms `:12`, `:12:3-40`, `(12,3)` and `#L12-L40` are all recognised.

## 0.130.0 - 2026-12-05

- Link icons now show each website's own icon (its favicon) instead of a generic mark. The daemon fetches it once per site, from public hosts only, size-limited and checked to be a real image, and keeps it for a week; a site without one keeps the globe. Icons keep their colours, with a faint outline so dark icons still show on dark themes.

## 0.129.0 - 2026-12-05

- Link icons: on desktop and web, every link in a reply or Markdown preview gets a small mark before it, in the link's colour. Well-known sites show their logo (GitHub, Anthropic, Claude, Google, Notion, Figma, Linear and others), other web pages a globe, and file paths a file, code file or folder mark. On by default; Settings › Chat › Messages › Link icons turns it off. Logos come from Simple Icons (CC0).

## 0.128.0 - 2026-12-05

- Links Morphise opens now go to Paseo's workspace browser by default on the desktop app: HTML pages from chats, links inside pages, pull requests, CI runs, dev servers, task and attachment links, and links in command output. A link with no workspace of its own (a task card, for example) opens in the workspace on screen.
- New setting, Settings › Chat › Pages › Open links in: Paseo browser (default) or System browser.
- On the web and on phones, and for links that are not web pages, links still open in the system browser. Links in Paseo's own chat messages follow Paseo, which Morphise cannot change; right-click one for Open in Paseo.

## 0.127.2 - 2026-12-05

- Pages agents draw now ask Paseo to keep them in view when Collapse turns folds a finished turn, beside the turn's summary row instead of inside it. This needs a Paseo release with the new timeline row field (proposed upstream in getpaseo/paseo#12135); until then Paseo ignores the request and pages fold as before.

## 0.127.1 - 2026-12-05

- Auto-fix is back under each chat's message box as a pill, showing that chat's status and opening its panel. Since 0.94 it was a workspace header button, which Paseo could push into its header overflow menu when the header was full, so it seemed to disappear. `/autofix` and the Command Center's Toggle Auto-fix are unchanged.

## 0.127.0 - 2026-12-05

- Workspace browser, on Paseo's desktop app: HTML pages in chats and sidebar service links open in the workspace's browser tab; elsewhere they still open in the system browser.
- Command Center, in a workspace: Open a page in the workspace browser, Open dev server in the workspace browser, Recent browser pages, Move browser tab to a split on the right, and Focus browser tab.
- Recent pages: the pages Morphise opened on this device, newest first, with the browser tabs open now. Pages reached by clicking inside a browser tab stay with Paseo, which does not share them with plugins.
- New setting, Settings › Agents › Workspace browser (off by default): asks agents to check user-interface changes in the workspace browser.

## 0.126.0 - 2026-12-05

- Reminders' header matches Bots and Quick Chats: the same small bold title, with the count in a pill beside it instead of a bare number at the far end. Steps uses the same header.
- Reminders is always the first bottom section in the sidebar. The other sections still reorder below it; the Bottom sections setting shows Reminders as Always first.
- New option, Settings › Sidebar › Reminders › Reminders section: Always open keeps the section expanded with no fold control. Folds on a click stays the default.

## 0.125.0 - 2026-12-04

- Checkout preferences is renamed New workspace defaults, matching Paseo's wording.
- New settings page, General › New workspace: lists every project on the host with what its next New workspace starts with (for example "New worktree off origin/release (saved)") and resets a saved choice. Settings search finds it by workspace, worktree, base or branch.
- Choices saved by 0.123.0 and 0.124.0 move to the new storage folder once, on first start, so none are lost.

## 0.124.0 - 2026-12-04

- Settings are regrouped from 18 tabs into six: General, Sidebar, Chat, Agents, Look and Controls. A tab with several pages switches between them at its top. Links that opened a page (status bar, Agents view, Quick Chat, Connections, Branch cleanup) open its tab on that page.
- Search moves into one Find a setting section on General, and each result shows where its page lives. The separate Search settings tab and the search box repeated above every page are gone.
- Pages are quieter: no repeated explanation paragraphs, no Current choices summaries, no prose-only preview boxes, and no read-only list repeating the Buttons, Commands and Prompts editors. Section help stays in each section's info tip; visual previews stay.
- Form pages show a save status only while saving or when something needs fixing. General opens with Updates, Workbench and Activity; Agents opens with Agent tree notifications.
- Quick Chat and Status bar settings no longer draw their own page title and scroll area inside the settings page.

## 0.123.0 - 2026-12-04

- Checkout preferences: New workspace starts a Git project in New worktree off its primary branch, or the checkout mode and base last chosen for that project; plain folders start in Project directory.
- Remembered bases is removed, together with its settings page and New workspace item. Its saved mappings are no longer read. Branch cleanup is unchanged. Credits for the new features are in NOTICE.md.
- Agent tree notifications, off by default in Settings > Agents: one notification when an agent and its same-host subagents are done or stuck. Turn off Paseo's Agent finished notification while it is on.
- Workspace split actions in the Command Center: split right or down, move the focused tab into a new split, focus the next split, close the focused split. Built on Paseo's public layout API.

## 0.122.3 - 2026-12-04

- Chats listed under a workspace follow the same Mute inactive rows rule as every other row: a chat that is not open (and does not hold the open sub-agent) is faded to the muted opacity and monochrome on web, and returns to full colour on hover or keyboard focus.
- Provider icons in muted rows turn monochrome and faded with the rest of the row again. Since 0.122.0 drew them through Paseo's provider icon, they had kept their colour in muted rows.

## 0.122.2 - 2026-12-04

- With Mute inactive rows on, only the open chat and the chat that holds an open sub-agent use full text colour under the open workspace; the workspace's other chats keep the muted colour again. 0.122.1 brightened every chat listed under the open workspace.

## 0.122.1 - 2026-12-04

- With Mute inactive rows on, the chats listed under the open workspace are no longer greyed out: they use the same full text colour as the open workspace, so the workspace and its chats read as one active block. Other workspaces' chats stay muted.

## 0.122.0

- Keep tab provider colours current after provider switches, reconnects and agent removal, and release directory observations when tabs close.
- Render provider artwork through Paseo while preserving Morphise's provider accent colours.
- Require Paseo 0.19.1 or later and check development contracts against its SDK.

This project follows [semantic versioning](https://semver.org).

## 0.121.0 - 2026-12-04

- Agent tabs in Paseo's workspace tab strip show their provider icon in the provider's colour, matching the sidebar rows: Claude, Codex, OpenCode and the other known providers each keep one colour across the sidebar and the tabs. Each tab's provider is read once when the tab first appears, so background and helper agents opened as tabs are coloured too. Unknown providers, provider subagent tabs, terminal and file tabs, the status ring and dot keep Paseo's colours. Web and desktop only; turning Morphise off restores Paseo's colours.

## 0.120.0 - 2026-12-04

- Agents can look at a page before you see it without writing it twice. `html_preview` now gives a page that passes its checks a Preview id, and `html_render` publishes that page from `{ title, preview }`, running every check again with the publishing agent's own folder. Previewing used to mean sending the whole page a second time, and the tool's own instructions told agents to skip it; on one machine agents had published 12 pages and previewed none. The preview tool and the system-prompt rule (for agents created while the layout-check browser is installed) now ask agents to preview reports, dashboards, mock-ups and drawings and check the screenshot against the design rules.
- A page published from a preview is kept for as long as its chat, since the chat holds no copy of it, and the chat loads it by its page id. Previews last 24 hours. A preview with problems gets no id; passing both html and preview, a mode with preview, or an unknown id fails with a message that names the fix, and a page that cannot be stored fails instead of reporting it was shown. Update the Morphise client together with the daemon: an older client shows a preview-published page as a plain tool row.

## 0.119.0 - 2026-12-04

- Agents follow seven design rules when they draw a page, served in the page tool's description so existing chats get them too: open with the answer and put dates, sources and file paths last; no h1 in reports (the chat already shows the title); say each number once; stat tiles hold a number with its unit, not a phrase; colour only for state, actions and information, always with words; no private codes that need a key; and empty results that say what was checked. Published pages often opened with a metadata line, put phrases like "Yes, widely" in stat tiles or used codes such as "nf" in tables.
- A new `reports` page guide gives the report shape top to bottom: the answer, one section per question with a heading that states the point, supporting detail in folded sections, and method last. The mock-ups guide adds a short list of styles that make a mock-up look generated. The description stays under 5,900 characters, checked by a test.
- The Quick Chats sidebar browser test runs on a fixed clock at its fixture date, so it no longer starts failing the day after its sample chats.

## 0.118.0 - 2026-12-04

- HTML pages written as plain blocks no longer render as a wall of touching elements. The page's body (and a lone wrapper element it nests everything in) now spaces its blocks 12px apart, with 8px after a heading, and a `.card` spaces its contents 8px apart. Only block elements are spaced: inline chips and buttons stay on their line, hidden elements add no space, and absolutely positioned boxes keep their offsets. A body, wrapper or card the page lays out as flex or grid keeps only its own gap (judged again once the page has loaded, so late layout styles count), a margin the page sets itself still wins, charts and players drawn into an empty mount are untouched, and `.stack` and `.report` layouts are unchanged.
- Area charts with several series draw every fill beneath every line, with lighter fills, so one series no longer veils another's line and overlaps no longer blend into a muddy colour. A single series keeps its fuller fill.
- Donut legends show each label and its value as separate parts, the value muted with aligned digits, instead of one run of text such as "A 5 (50%)".

## 0.117.1 - 2026-12-04

- Closing the last open section in an HTML page no longer leaves a large empty space under it in the chat. The page frame now shrinks back when you close a section, switch a tab or filter, by mouse or keyboard. A page that shrinks on its own (an animation or live readout) still keeps its height, so the chat does not jump while you read. Agent guidance now allows height changes the reader causes and still forbids them for animations.

## 0.117.0 - 2026-12-03

- The Quick Chats header shows live status pills like Bots: an amber "N waiting" pill for chats waiting on a permission request, and a blue count for chats that are working. Counts follow the same rule as each row's status dot and respect the Last active within filter; each pill disappears at zero.
- Morphise names its own features everywhere. HTML page tool rows from older agents now read "morphise_pages › Html render", the pages server introduces itself as morphise_pages, and settings, comments and browser storage keys use Morphise names. The original plugin is named only in the credits, NOTICE.md and each ported file's provenance line. Older agents keep their stored tool registration and token, and the phone rows choice saved under the old key is still read. A test now fails if the old name appears anywhere else in the source.

## 0.116.2 - 2026-12-03

- Botwise alone sets the height of its chat list. Morphise no longer overrides it, so a future Botwise change to that limit takes effect. With Botwise 2.10.10 nothing changes (both used half the window); with older Botwise the list returns to its own 40% limit.

## 0.116.1 - 2026-12-03

- Bots in its fallback position (outside Morphise's bottom slot) and unslotted external sections may use 60% of the sidebar instead of 30%, so five rows fit on tall windows.
- Details keeps a block's reading position when you move to another block right after scrolling. A delayed scroll event from the closed reader could reset it to the top.

## 0.116.0 - 2026-12-03

- Quick Chats always shows five rows before scrolling. Remove the Visible chat rows setting; the stored value is kept for older clients but no longer read. Filters and sorting are unchanged. Allow a 50% sidebar-height section budget and 60% shared bottom-stack budget on constrained windows.
- Increase shared secondary accordion body allowance to 260px (five standard 52px rows). Remove the old 180px Bots clamp; its measured five-row viewport may use up to half the window. Registered external sections receive bounded scrolling. Keep bottom margin, header geometry, shortcuts and full-list scrolling.

## 0.115.0 - 2026-12-03

- Remove Quick Chats Show more/Show less. All age-filter-matching chats are immediately scrollable inside the fixed-height section. The saved count now sets visible row height; rename its setting to Visible chat rows without changing stored values. Workspace-list controls remain unchanged.
- Remember each retained Details block's Wrap/Markdown choices and independent raw/rendered vertical positions across navigation and panel remount. Keep state within bounded client/workspace history; pause Follow tail on block changes. Restore after delayed content, relinquish restoration after user input, and capture final web position before unmount so delayed scroll events cannot lose it. Text selection/native-device parity remain unverified.

## 0.114.2 - 2026-12-03

- Hide the Quick Chats count badge when the active filter contains zero chats. Keep the header, shortcuts and empty-filter explanation; restore the badge when a positive count arrives.

## 0.114.1 - 2026-12-03

- Leave an 8px margin below the shared bottom-section stack so the last accordion does not touch the sidebar edge. Section ordering, header geometry and shortcut tooltips remain unchanged.

## 0.114.0 - 2026-12-03

- Use matching inset rounded, borderless headers for bottom sections: 36px desktop and 44px compact. Remove accordion-title tooltips inside Morphise, retaining shortcut tooltips.
- Add Sidebar > Bottom sections Move up/down controls with device-saved order. Keyed section slots retain fold state while moving. Preserve missing sections and append newly registered external sections.
- Support Botwise's optional ordered slot (requires Botwise 2.10.6). Marked external providers can opt into matching slots with cleanup restoration. Standalone/native Botwise placement remains unchanged.

## 0.113.0 - 2026-12-03

- Make the Morphise sidebar workspace-first, with initially folded Quick Chats, Reminders and visible sidebar Steps in bounded bottom accordions. Preserve existing row actions/settings and workspace scrolling. Steps reports aggregate visible content and retains observation while folded.
- Adapt existing Botwise/explicitly marked external section siblings below Morphise on desktop/web, without clone/reparent or Botwise source changes. Same-parent order aligns keyboard/visual order; cleanup restores original order. Default/native Botwise remains unchanged. Unknown unmarked external blocks are not automatically classified.
- Move muting from row ancestors to content text/provider/meta wrappers so state indicators retain color/full opacity. New unread tags retain accent/full opacity even in selected rows. Workspace/Quick Chat content still follows configured mute opacity.
- Focused integrated layout/state ancestry/New accent and external ordering/lifecycle checks pass; rendered fixture inspected. Physical native-device and exhaustive Steps subscription-transition checks remain unperformed.


## 0.112.0 - 2026-12-03

- Follow agent pagination for Auto-fix header registration instead of stopping at the first 200 agents. Bind older-page reads to subscription generations and preserve intervening live updates/removals; repeated cursors report an error. Git-only eligibility remains unchanged.

- Separate screen selection from execution/attention for sidebar muting. Unselected running, waiting, failed and unread workspace/Quick Chat rows remain muted; status indicators retain their independent meaning. Hover/focus temporarily restores emphasis.
- Add device Muted row opacity customization, default75%, validated25-100%, shared across workspace and Quick Chat rows. Keep existing muting toggle and inactive web grayscale behavior.
- Update stale settings help/documentation. Browser regressions cover background running/unread, screen selection and live custom opacity.


## 0.111.0 - 2026-12-03

- Replace the rejected jade Cursor Dark preset with a role mapping of the requested cedricverlinden.cursor-dark2.2.0: neutral black/gray surfaces and its blue button/link accent. No green-tinted canvas/sidebar/controls. Flatten translucent surfaces and keep secondary text readable; include source credit and MIT license. Reapply Cursor Dark to replace already-saved jade values; unrelated custom palettes are not overwritten.
- Add direct custom remote-base entry in Remembered bases: select a Git project, enter origin/release or a full remote-tracking ref, and explicitly Save. Validate syntax and locally available refs before revision-checked persistence. Missing refs preserve saved values; no fetch, branch creation or existing-workspace changes.
- Focused rendered custom-base success/missing-ref and palette neutrality/contrast checks pass. Additional assertions passed first rather than observed behavioral red.


## 0.110.0 - 2026-12-03

- Mark the selected detail mode with a check and include its value in the overflow title. Header still shows value only.
- Refine Cursor Dark preset with charcoal/jade surfaces, warm text and stronger muted-text contrast; saved custom palettes remain unchanged until the preset is reapplied.
- Share provider-specific presentation accents across workspace and Quick Chat icons; inactive muted rows stay grayscale on web.

- Desktop/web muted inactive workspace and Quick Chat rows are monochrome, including branch/diff/icon colors. Shared row-shell hover/focus restores normal color; active rows remain colored. Native keeps existing opacity behavior; grayscale is web-only.

- Apply the existing Mute inactive setting to Quick Chats through the shared row shell: idle unselected chats fade; hover, keyboard focus and active/selected chats retain visibility. Browser regression observed failing before implementation and passing after.

- Replace the oversized custom Auto-fix popover with a compact native menu: bounded chat titles, explicit off/live status and per-chat panel actions. Preserve Git-only visibility and no automatic enable.

- Show only the selected conversation-detail value in the header (Custom/Simple/Standard/Detailed); retain the descriptive tooltip, icon and dropdown choices.

- Use existing shared GitHub/Jira service marks in the Create new chooser, with the Task icon at the same18px size in a shared20px column. Left-align option text with uniform44px minimum rows; creation/confirmation behavior unchanged.


## 0.109.0 - 2026-12-03

- Hide Auto-fix unless the workspace metadata confirms a Git project; unknown/non-Git workspaces do not register it. Live workspace updates remove/add eligibility and teardown releases observation. Behavioral registration test covers those transitions.
- Final serial browser-enabled regression: 1,685 passed, 11 skipped; typecheck/whitespace clean. Earlier concurrent run had nine browser timeouts; no timeout increases or assertion skips applied.

- Register Detail for the deduplicated union of workspace and agent-owned workspace IDs, covering Quick Chats absent from the normal workspace directory. Register it before secondary Morphise header controls; ignore agent-order churn in its reconciliation key.
- Include background-workspace agents in Auto-fix header observation while admitting owned Quick Chats and excluding hidden helpers through the existing visibility policy.
- Header overflow is host-owned (first three controls on wide windows, one on narrow); the public API cannot guarantee always-visible placement against other plugins. No private host UI changes or claimed overflow override.


## 0.108.0 - 2026-12-03

- Move conversation Detail from the composer to one labelled header dropdown per workspace. Preserve all four modes, disabled behavior and active-layout persistence.
- Move Auto-fix from per-chat composer pills to one workspace header dropdown with explicit chat selection and live per-chat icons. Keep panel/actions unchanged; opening the picker does not enable Auto-fix. Native header overflow owns compact presentation.
- Add 4px between the Quick Chats heading and rows, preserving row spacing and scroll-budget accounting.


## 0.107.0 - 2026-12-03

- Fix fresh Quick Chat activity being ranked below older chats until the next minute tick. Live snapshot queries evaluate against the current clock, so the active row stays visible with its running/permission/failure/unread/idle indicator. Regression reproduces a running update with a timestamp newer than the display clock.

- Tighten Quick Chats spacing: desktop heading 44px to 32px, row slots 64px to 52px, reduced two-line padding and no redundant host text line. Full host identity remains in row accessibility labels. Touch heading retains 44px.
- Keep fixed-height Show more, previews, runtime, hover/actions and filtering; preview visibility math follows the compact row size. Browser assertions verify 52px rows, no extra inter-row gap and stable hover height; rendered layout inspected.

## 0.106.0 - 2026-12-03

- Match Quick Chats to the Bots/workspace sidebar presentation: compact heading/count badge, Plus and open shortcuts, provider artwork, latest reply preview and available recorded workspace runtime. Remove the redundant provider/status text line.
- Reuse the workspace RowShell, shared state/permission indicators, hover fill and keyboard action reveal. Row menus remain open after pointer exit and offer native Open chat/Open workspace, Copy title and same-host Continue in project. Plus opens the existing model/start screen without automatically creating a chat.
- Preserve count/sort/age filtering and fixed-height Show more. Reset scroll on count/filter/expansion changes. Preview reads use bounded tail100 and at most 12 nearby visible-row subscriptions, released on scroll/filter/collapse/unmount; no off-screen timeline fan-out, polling, prompt or wake.
- Browser parity checks cover header destinations, preview, provider/state changes, hover fill/action traversal, keyboard focus, stable row height and menu lifetime. Actual rendered layout inspected with provider artwork. Independent static review partial; subscription-bound correction applied with regression, not independently rechecked. Physical native-device behavior remains unverified.

## 0.105.0 - 2026-12-03

- Add a live Quick Chats section above Morphise's sidebar filters while preserving the existing rail shortcut and native conversations. Default 3 chats; device customization supports 1-20, newest/oldest activity or title sorting, and All time/24h/48h/7d/30d last-active filtering.
- Show more uses the same fixed-height vertical scrolling area, capped responsively at 35% of the sidebar. Very short sidebars show a compact notice instead of a zero-height list; the full Quick Chat shortcut remains available. Age-excluded chats are never revealed by Show more or archived/deleted.
- Keep sidebar preferences in a separate explicit-save device record with validation and save-error feedback. Use host-qualified navigation, exact ownership/top-level filtering and live snapshots, without new polling, transcript reads or prompts.
- Browser-tested default/expanded counts, scrolling, age filtering, native-navigation routing, settings controls/errors and short/narrow layouts; preserve existing Quick Chat/handoff behavior. Physical native-device verification remains outstanding. Internal-agent visibility follows host public snapshot filtering. Review allocation correction applied with regression, not independently rechecked. Broader capability roadmap remains in progress.

## 0.104.0 - 2026-12-03

- Add bounded, read-only summaries for recognized Hub jobs/peers/receipts and explicit GitHub operation records, including supported host plain-text labels. Keep recorded output and raw input/result accessible; malformed known fields, oversized records and unsupported shapes retain generic display. No payload-controlled actions, permission responses or networking.
- Accept summaries only when complete raw data fits existing presentation limits; do not call clipped tails a complete raw record. Preserve existing generic clipping bounds.
- Reconcile the capability tracker with releases and distinguish delivered web behavior from incomplete work, public API gaps and unverified native/device behavior. Translation and full localization remain excluded; Morphise stays English-only.
- Repair optional browser-test completion/fake-clock/animation-settle harness defects without weakening product assertions. Browser-enabled full verification: 1,677 passed, 11 skipped; typecheck/whitespace clean. Provider-summary review corrections applied with focused regressions, not independently rechecked. Broader roadmap remains in progress.

## 0.103.0 - 2026-12-03

- Add optional daily Claude/Codex/OpenCode stable-version checks, off by default in Agents settings. Save admission before outbound work, recheck consent immediately before every registry request, and admit at most one scheduled attempt every 24 hours including restart. No software installs or burst catch-up.
- Persist attempt time/latest result in a bounded local cache. Corrupt/unwritable admission state blocks scheduled networking; interrupted/failed attempts may consume the day. Last scheduled version check reads that cache without networking. Manual checks remain explicit and separate.
- Release settings observation and hourly due timer on stop; prevent unsent requests after disabling/stopping during version discovery. Existing already-sent requests remain bounded and cannot be recalled. Display actual settings-save errors.
- Verify scheduler, consent revocation, teardown, real cache persistence and rendered off/opt-in/error states using synthetic network/process boundaries. Installed setting remains off; no live scheduled check trial or install. English-only preserved. Remaining host/native/action-parity work is not declared complete.

## 0.102.0 - 2026-12-03

- Publish explicit HTML layout-check metadata: passed, unavailable or deliberately bypassed. Failed checks still reject publication. Historical calls without metadata remain Unknown instead of inferring success from source validity, iframe load or missing errors.
- Parse one exact metadata line only from supported response-text envelopes; ignore diagnostic properties, duplicates and malformed values. Display layout outcome separately from resource policy and document readiness.
- Correct preview wording when the browser/checker is unavailable: source checks can pass without a runtime layout-check success. Verify the Passed branch through a controlled checker, publication output and actual row parser; preserve existing recovery/session/full-screen behavior.
- English-only, theme, loader and attribution unchanged. No dependency/minimum host change. This does not complete the remaining automatic/native/provider/action-parity roadmap.

## 0.101.0 - 2026-12-03

- Discover fixed VS Code/Zed CLI names on Unix daemon PATH and direct Zed executables on Windows, without batch wrappers or shell execution. Prefer the installed macOS VS Code CLI for line navigation; preserve ordinary macOS application requests.
- Add optional validated 1-based line targeting in Details; unsupported line navigation reports an error instead of ignoring the requested line. Preserve executable/script reveal-only handling and remote-daemon disclosure. Launch success remains request acknowledgment, not confirmed document display.
- Fix editor selector popup ownership: the required popup host lives inside expanded Details so top-layer presentation and focus containment include the choices. Clear previous line-validation errors on valid submission.
- Verify discovery/argument/safety boundaries and the actual expanded selector with invalid-then-valid line input. Actual Linux/Windows GUI delivery remains unverified. English-only retained; no dependency/minimum host change. Broader roadmap remains unfinished.

## 0.100.0 - 2026-12-03

- Give new HTML tool publications and previews a versioned self-contained subresource policy: block remote scripts/styles/fonts, fetch connections and form submission; retain bundled inline helpers and data images/fonts. No unrestricted network opt-out is added.
- Carry the same policy through stored source, transcript reconstruction, checker, bookmarks, inline view and HTML exports. Compose resource and report/mockup markers without changing historical stored files. Unmarked historical pages retain their legacy policy, disclosed in conversation and bookmark toolbars.
- Verify real-browser subresource rejection even when authored content adds a permissive CSP; inline helpers still run. This restricts subresources/network APIs, not all possible navigation. Explicit external links keep existing behavior. English-only remains; no dependency/minimum host change.
- The broader roadmap remains in progress. No automatic helper isolation, native gestures/selection, provider-native child API or optional reply-action parity claim is made.

## 0.99.0 - 2026-12-03

- Show provisional text during explicitly requested manual title previews, sampled through existing status polling. Create the helper idle, establish and await its timeline observation before sending; partial text cannot be applied, and final provider output remains authoritative.
- Fail interrupted/replaced/reconnected observations visibly and release them before helper cleanup. Bound archive confirmation to 15 seconds; retain worker files if archive is unconfirmed instead of deleting under a potentially live helper. Existing job deadline still applies. No automatic title generation or tool-isolation claim.
- Extend manual stable-channel CLI checks to OpenCode alongside Claude and Codex, using fixed npm metadata and a version-only command. No installs, automatic network checks, dependency or host-minimum change.
- Verification uses synthetic helper events and rendered controls, not a live provider generation. This remains incremental roadmap delivery; unresolved host/native/automatic capability gates are not marked complete.

## 0.98.0 - 2026-12-03

- Add selected/whole-table PNG copying on supported web clipboards using plain cell text and selected-column headers, without HTML capture or network resources. Bound rows, columns, text and canvas allocation; show denied/unsupported failures without success claims.
- Add pointer-anchored wheel zoom, drag pan and two-pointer browser pinch to the existing image viewer. Reset, source changes and zoom-mode changes cancel active gestures. Large zoomed images stay centered on the same viewport origin. Native pinch/swipe remains unverified and is not claimed.
- Add read-only paginated question transcripts for supported question-tool payloads, recorded results and raw input. Unsupported payloads stay raw input/output; no permission-answer actions are added.
- Bind new HTML frames to a protocol version and per-source session, reject stale-session messages, reset measurement ownership and cancel pending exports on source changes. Keep one frame/session through full screen. Report document-ready, script error and unconfirmed-readiness states without equating DOM readiness with layout-check success.
- Add non-executing native HTML source inspection/copy, request-owner isolation and retry/missing distinction. This is not an interactive page or screenshot fallback. Native-device runtime testing remains outstanding.
- Add movable pointer-preview headers and board-details width controls sharing one effective width for lane sizing. Keep Morphise English-only, the selected theme, loaders, native prompt/reply ownership and attribution intact.
- This is a partial roadmap release. Automatic/streamed title generation, provider-native children, host Mark as read, native table selection, cross-platform editors, optional reply rendering/action parity and remaining HTML resource/performance work are not declared complete.

## 0.97.0 - 2026-12-03

- Make Morphise English-only: remove Chinese product dictionaries, locale-following subscriptions and translated CSS labels. User content and provider output are unchanged. Translation services and whole-product localization are excluded.
- Add the active-layout conversation detail menu above composers, preserving Custom values.
- Add manual title proposals with explicit Apply/Undo, current-title checks, duplicate-request protection, bounded retention and a thinking-option setting. External concurrent renames remain a non-atomic host limitation; automatic and streamed titles are not included.
- Name new HTML tool configurations morphise_pages; keep historical calls and stored legacy registrations/tokens working without duplicate tools. Add explicit report/mockup appearance with a versioned source marker and unchanged sandbox/network policy.
- Add expanded web Details, raw/Markdown content view and opt-in Follow tail. Add pointer-preview resizing and a long-press preview sheet; native-device gestures remain unverified.
- Add archived-agent restoration and captured-list Stop review for loaded host descendants. Add manual Claude/Codex stable-channel checks without installs and macOS editor selection with reveal-only executable/script handling. Launcher acknowledgment does not establish that an editor displayed the file.
- Add bounded wheel/button image zoom and Reset. Native pinch, pointer anchoring, provider-native child adapters, optional full reply rendering and other tracker entries remain unfinished. This is not a full-parity release.

## 0.96.0 - 2026-12-03

- Use Morphise product wording in the conversation message dictionaries, appearance help and theme display names, preserving upstream Credits and licence notices and existing setting IDs.
- Keep one interactive HTML frame through inline/full-screen presentation, retaining its controls and the inline footprint. Add focus entry/return/containment, compact toolbar wrapping, read-error retry and request-bound page/image results. Reject invalid reported widths and settle pending SVG exports during cleanup. Confirmed missing files remain distinct from filesystem failures.
- Add local loaded-text conversation find on Ctrl/Cmd+Shift+F without taking native Ctrl/Cmd+F. Search is scoped to the chosen split pane and does not fetch history.
- Add Simple/Standard/Detailed/Custom conversation detail presets without overwriting granular choices. Editing a preset-owned control returns to Custom. Add bounded visited-block Previous/Next and Wrap in Details, scoped to the plugin installation/workspace.
- Correct Center dot ring to use a filled center, complete dim outer track and brighter rotating arc. White remains selectable, independent of app restyling.
- This release is the local conversation foundation, not completion of the broader capability roadmap. Translation, automatic-title expansion, provider adapters, native interactive HTML, adaptive/resizable inspectors and other roadmap entries remain pending.

## 0.95.0 - 2026-12-03

- Make live chat loaders work independently of Restyle Paseo. Give loader tagging, styles, preferences and cleanup an independent installer without applying theme/layout changes.
- Add Center dot ring, matching a center dot inside a rotating ring, with the existing White/custom colors, speed, size, direction and stroke controls.
- Integrate Branch Plus: host-scoped remembered remote bases for New workspace, reset management and explicit local-branch cleanup with frozen review, per-branch fresh eligibility/commit checks, native Git worktree protection, visible failures and no automatic fetch/retry/deletion.
- Add searchable Remembered bases and Branch cleanup pages and Command Center actions. Retain upstream MIT notice. Include the source-backed Better Paseo feature-gap comparison; those gaps are not implemented by this release.

## 0.94.0 - 2026-12-03

- Add grouped settings discovery, including Auto-fix and loader/spinner search. Browse all settings stays collapsed on feature pages to keep the page focused.
- Add current switch/select summaries without hiding controls, inputs or validation. Add local sidebar, custom-control, command, prompt, Quick Chat and status-bar examples; nonvisual operations use labelled behavior explanations without performing actions.
- Move all loader choices into a labelled gallery near the top of Look, visible even with Restyle off. Preserve every color, size, speed, direction, ring stroke, custom color and reset control. Preview CSS targets preview nodes only and respects reduced motion.
- Preserve existing storage, autosave, conflict, reset and permission behavior. Profile samples use the existing draft; immediate-save screens show confirmed settings. No dependency or minimum-version changes.

## 0.93.0 - 2026-12-02

- Add Run controls to raw unlabeled/plain-text command blocks and extend named shell fences to dash, ksh, fish and PowerShell. Keep explicit activation, exact-text confirmation and daemon-owned interpreter resolution; streamed language/empty changes reconcile controls.
- Add Ring, Dual ring, Bars, Pulse and Bounce working indicators, speed/direction/stroke/custom color controls, White tint and reset. Preview choices are isolated from saved values and reduced motion stops animations. Starting/Working sidebar dot-and-ring marks also offer White.
- Integrate opt-in Auto-fix PR watching, adapted from RoryDotGG's MIT-licensed plugin: CI/review/conflict detection, idle follow-ups, per-problem loop guards, status panel/pill/slash/settings/timeline and notifications. Persistence failures stop polling; corrupt states are quarantined; off remains available; queued events follow current trigger policy.
- Require Paseo 0.18.2 for host queue admission when an agent turn starts during Auto-fix delivery. Watcher reads GitHub only; prompts preserve existing permissions and approvals. Development SDK updated to 0.18.2.

## 0.92.2 - 2026-12-02

- Move attachments to the end of Overview as a compact wrapping gallery with quiet filename captions.
- Click a thumbnail to view the original image in a larger viewport-bounded detail body; Back restores the gallery. Original reads take priority over queued thumbnails.
- Jira originals use the authenticated attachment-content endpoint, not an enlarged thumbnail, with unchanged membership/redirect checks and a 10 MiB streamed limit. Gallery thumbnails retain the 2 MiB limit.

## 0.92.1 - 2026-12-02

- Render attachment images directly with quiet filename captions. Remove image Preview/Open button rows and MIME/size chrome; nonimage files are compact filename links.
- Bound automatic attachment reads to three simultaneous requests, cancel queued loads on dismissal and retain Retry image only for errors.
- Broaden Jira thumbnail response negotiation to Accept */* while retaining raster-byte validation, redirects refused, membership checks, byte limits and deadlines. Live resolution of the reported HTTP 406 remains unverified until network access is available.

## 0.92.0 - 2026-12-02

- Show named attachments in GitHub and Jira detail modals, with explicit image-preview and file-opening controls.
- Jira previews use the connected daemon account, recheck attachment membership, refuse redirects/default icons and enforce a 2 MiB streamed raster-image limit. Credentials stay on the daemon.
- GitHub lists recognized uploads linked in the description; private uploads retain an explicit browser link when an in-app preview requires sign-in. Lists show up to 100 files with the total; comment-only files are not enumerated.

## 0.91.1 - 2026-12-02

- Render graphical GitHub/Jira marks in remote modal headers instead of literal icon identifiers.
- Widen desktop item details to 960px within the viewport while retaining the native host sheet and unrelated dialog sizes.
- Render GitHub descriptions with Paseo Markdown. Preserve Jira paragraph, heading, list, emphasis, link, code and table structure through an additive formatted description field; older responses remain literal text. Attachments remain explicit Jira placeholders.

## 0.91.0 - 2026-12-02

- GitHub pull request, issue, linked Project item and Jira rows open in-app detail modals with Overview, Context and Actions. Ellipsis opens Actions directly; original links remain explicit.
- Add source-linked local reminders for GitHub and Jira with presets, custom time, notes, snooze and clear. Reminder operations reuse the newest matching task across concurrent saves, reopen Done holders and preserve archived cards.
- Add read-only GitHub descriptions, literal-text previews, identity checks at detail/action entry and Back to details from guarded forms. Existing remote submission protections remain.

## 0.90.7 - 2026-12-02

- The app rail finds a marked navigation block's leading icon through nested wrappers. Botwise's quiet attention entry (Botwise / Nothing needs you) now converts to an icon instead of leaving full-width text clipped inside the rail. Expanded blocks keep the labelled action rather than a bare header arrow.
- Browser regression coverage checks the quiet entry's icon and text geometry, deeper icon wrappers, and full restoration when the rail turns off. Botwise remains optional.

## 0.90.6 - 2026-12-02

- Botwise's empty chat-section anchor no longer disables split or tile navigation after its chats move above the workspace list. Both the existing Botwise registration and its explicit anchor marker are recognized; populated unknown slots still retain the existing safe layout behavior.
- Navigation and app rail behavior without Botwise is unchanged. Browser regressions cover old and new empty-anchor shapes and reject populated unknown slots.

## 0.90.5 - 2026-12-02

- Remove the hidden workspace action container from the resting layout. Rows use full available width until hover, keyboard focus or an open menu needs the compact control; touch controls remain visible.

## 0.90.4 - 2026-12-02

- Reveal the compact workspace action menu only on hover, keyboard focus or while open; touch layouts keep it visible. Preserve the compact slot so text does not shift.
- Group existing popover actions with separators, widen the menu slightly for readability and move two-step Archive to the end. No workspace features removed.

## 0.90.3 - 2026-12-02

- Remove the permanently reserved two-button workspace action column. Multi-line rows now use one visible compact menu, reclaiming text/time space without hover reflow or content overlap.
- Keep Workspace details, Pin and two-step Archive accessible inside the menu.

## 0.90.2 - 2026-12-02

- Keep branch and explicit to-push/to-pull counts together; shrink the branch first instead of leaving unexplained arrow counts on separate lines.
- Add wrapping metadata tooltips and include full branch/sync/labels/services in accessible row descriptions. Preserve full metadata in details.
- Reserve stable multi-line row action space, preventing hover/focus from covering information or changing row heights. Remove empty preview/runtime lines and keep label values on one line.

## 0.90.1 - 2026-11-30

- Make workspace row text/time spacing adaptive per line. Title age, preview runtime and Git-line reminder each reserve only their own content width, separated from text by 8 px.
- Remove the shared minimum-width trailing column that unnecessarily shortened titles and Git metadata. Preserve all enabled information and reminder alignment.

## 0.90.0 - 2026-11-30

- Replace GitHub/Jira page replacement with explicit on-demand Load more, retaining earlier rows and updating overlapping items in place.
- Keep loaded rows on continuation failure, offer retry, reset accumulation on refresh/filter changes and isolate query caches by host/account/connection.
- Report inconsistent continuation metadata instead of silently declaring completion; reject repeated cursors.

## 0.89.6 - 2026-11-30

- Replace fixed tab-strip centring with measured title-to-tab and tab-to-divider gap balancing. Preserve the title and tab drag transforms; restore owned offsets on cleanup and recalculate on resize.

## 0.89.5 - 2026-11-30

- Align workspace hover-card runtime with its surrounding summary facts. Use the same text size and left alignment with an explicit Agent runtime label; retain the compact trailing runtime presentation in sidebar rows.
- Centre workspace tab chips vertically in the secondary header with balanced upper/lower padding, without shifting the workspace title.

## 0.89.4 - 2026-11-30

- Fix the remaining Copy/Run overlap in the shipped Paseo app: position Copy's markdown-ignored wrapper, not only direct button elements.
- Update the browser regression to the installed app's nested Copy wrapper and 32 px toolbar button. Copied/translated labels and Run confirmation remain covered.

## 0.89.3 - 2026-11-30

- Restore Dispatch and Next needed beside the All/Active/Asking dropdown, removing their duplicate menu entries.

- Keep code-block Copy and Run controls in separate hit regions using stable host markup, including copied and translated labels. Put expanded Run confirmation below the icon row instead of covering Copy.
- Place workspace reminders at the trailing edge of the Git metadata line, beneath recorded agent runtime. Preserve the reminder while hover actions appear and reserve its alignment when runtime is unavailable.

## 0.89.2 - 2026-11-30

- Separate workspace message previews from supporting metadata instead of squeezing both onto one line. Preserve every enabled detail, wrapping metadata groups as needed.
- Keep commit/divergence and changed-line counters on a single baseline, prevent pull-request badges from shrinking, and give timestamps/runtime a consistent trailing column.
- Use consistent vertical rhythm between title, preview and metadata. Rows with additional information grow rather than compressing or dropping it.

## 0.89.1 - 2026-11-30

- Refine the bottom bar with edge-anchored groups, quieter icons/labels, stronger numeric values, compact hover targets and a semantic connection indicator.
- Avoid duplicate usage summaries: retain the native sidebar summary unless a visible global quota reading is actually available. Restore it on offline/unavailable/disable transitions.
- Simplify the sidebar's lower header to its status filter and one action menu. Keep Dispatch, New group and Next inside that menu.

## 0.89.0 - 2026-11-30

- Add an opt-in, device-local bottom status bar with provider quota, running/waiting agent counts, workspace count and host connection state. Desktop/web reserves full-width bottom space; compact/native clients use the sidebar footer.
- Add item visibility/order/groups/click actions, dimensions, display mode, spacing, separators, theme surfaces, border, precision, unavailable-data policy and bounded refresh settings. No fabricated application-memory or CLI-update counts.
- Pause usage polling offline/hidden, reject malformed/stale usage, isolate readings by host and restore owned layout changes on disable/reload.
- Verified with the full suite and isolated desktop/web renders. Native rendering, real split/terminal workspaces and macOS traffic-light layouts remain unverified.

## 0.88.0 - 2026-11-30

- Refine GitHub/Jira/Projects into shared compact work-list rows. Replace separate full-width action strips with a trailing ellipsis beside each item; keep existing remote workflows and confirmations.
- Align checks, review and merge readiness or Jira priority/assignee into columns on wide lists. Fold supporting details below titles on narrow lists, with wrapping titles and dates moved out of their way.
- Add GitHub/Jira marks to row metadata while retaining semantic issue/status icons. Group service controls, counts and refresh consistently; Projects no longer shows unrelated PR state/count controls.
- Make the search/source/New header respond to available screen width, and retain quiet pointer focus with visible accent keyboard focus.
- Fix explicit sidebar theme colour being incorrectly gated by Restyle Paseo. It now follows the selected Morphise theme independently, paints immediately, and restores host colour on theme change/cleanup.
- Add opt-in Show recent activity first under Settings, Sidebar, Look on this device. Choose 6/12/24/48/72 hours or 7 days (24 hours by default); older workspaces/chats fold under each group's Show more instead of being archived/deleted. Running, waiting, failed, pinned workspace rows and the current row remain visible; existing row limits still apply to other recent rows.
- Add a separate feasibility-first plan for the requested configurable bottom status bar; the global bar is not part of this release.

## 0.87.2 - 2026-11-30

- Remove Saved views & favourites from Tasks, including saved-filter controls and remote-item favourite actions. Search, source tabs, Projects, workspace creation, merging and Jira actions remain available. Existing device records are not deleted and the Tasks screen no longer reads or writes them.
- Verified with a browser regression that rejects the removed toolbar and favourite action.

## 0.87.1 - 2026-11-30

- Add Bordered to Settings, Look, Sidebar navigation, App rail buttons. It shares Filled's border, spacing, minimum width and divider removal, but has a transparent resting background. Hover, selection and keyboard-focus feedback remain available. Filled container continues to force unfilled individual buttons.
- Verified with failing-then-passing preference and browser geometry/style regressions.

## 0.87.0 - 2026-11-30

- Add GitHub Projects browsing by owner with status-labelled project items and explicit permission/limit messages. Existing gh login needs read:project; authentication is never changed automatically.
- Add device-local saved filters and favourites, scoped by daemon and service account, with explicit removal and bounded storage.
- Add remote-item workspace creation: destination review, isolated worktrees, verified matching GitHub repository for PR checkout, and a local source-link task. No agent starts automatically; link-save recovery never repeats workspace creation.
- Add reviewed PR merging with allowed methods and exact head-SHA matching, no admin bypass/branch deletion/automatic retries, and a current-result check after errors.
- Add Jira summary/optional description editing and currently available status transitions, with explicit review, stale-state checks, connection-identity binding and rich-description preservation. Required-field transitions stay blocked instead of guessing values.
- Use real GitHub and Jira marks in the source switcher. Remove the bright border from pointer-selected rail buttons; retain an accent keyboard-focus indicator.
- Verified with synthetic remote writes, browser workflows, real read-only GitHub merge previews and compact rendering. Live Projects permission and live Jira credentials remain user-provided prerequisites; no live PR merge or Jira edit was performed during development.

## 0.86.0 - 2026-11-30

- Move Tasks into its own screen and sidebar item. Add search, a Tasks/GitHub/Jira switcher and a New popup for tasks, GitHub issues and Jira tickets. Keep Filter, Display and Customise; workspace task panels keep quick-add.
- Add GitHub PR/issue views through the daemon's existing gh login, with Open/Closed tabs, checks, mergeability, reviews, requested reviewers and pagination.
- Add Jira Cloud Assigned/Reported/All open/Done views, status grouping, current-sprint filtering and pagination. Add a Connections settings page with masked write-only token entry and private daemon-side storage.
- Preserve old Tasks/Workbench routes, Today/Archived links and reminder editor links. Workbench retains Activity, Calendar, Agents and Bookmarks, reminder toasts, Dispatch navigation and the image viewer. Tasks owns the due count.
- Remote forms submit only on Create, retain drafts on errors, and do not automatically retry writes. Jira errors redact credentials; saved tokens are reused only for the same site/account.
- Checked on Paseo 0.18.1 with live read-only GitHub data, synthetic remote creation, real isolated local task creation/search, legacy redirects and compact layout. Live Jira verification requires credentials entered in Connections.

## 0.85.2 - 2026-11-30

- Align the first filled rail button with Morphise's workspace toolbar. Use consistent 8 px top/bottom padding and icon gaps instead of independent offsets for navigation and footer.
- Reserve at least 52 px in filled-button and container modes so 36 px controls cannot run into the workspace list when 44 px was selected. Wider rail choices remain unchanged.
- Remove Paseo's empty horizontal-footer spacer from the rail grid, eliminating the extra gap before Help.
- Verified with browser geometry assertions for top alignment, side padding, centre lines and matching footer gaps.

## 0.85.1 - 2026-11-30

- Filled container mode always uses unfilled individual buttons. Hide the incompatible Filled buttons setting while the container is selected; older saved combinations are resolved consistently without changing the saved preference.
- Filled buttons remove the rail divider and use more left inset, top/bottom padding and 8 px gaps between icons. Navigation and footer buttons stay aligned.
- Add 14 px to the app rail icon-size choices.
- Verified with failing-then-passing preference and browser regressions.

## 0.85.0 - 2026-11-30

- Keep the app rail visible when another plugin adds a multi-row sidebar block, including Botwise. One existing icon button represents the block in the rail; switching the rail off restores the full block.
- In Filled container mode, inset the rail 8 px from the left edge and match the workspace dropdown's 6 px corner radius. Keep the icons centred.
- Add app rail icon size (16, 18, 20, 22 px) and weight (Light, Regular, Bold, Heavy) controls in Settings, Look, Sidebar navigation. Defaults remain 18 px and Bold.
- Add individual header-button visibility controls in Settings, Look, Screen header. Built-in actions and plugin buttons can be hidden separately; the all-buttons switch remains available. Correctly handle the extra wrapper around Paseo's workspace actions so hiding one never hides the group.
- Add 2 px of space above header buttons by default, with None, 2, 4 and 6 px choices.
- Rework Mute inactive workspaces: active and open workspace text uses the full text colour, including previews, age and runtime. Inactive rows fade their text and icons to 50% opacity without losing icon colours. Hover or keyboard focus restores full opacity.
- Verified with browser regressions, a real Paseo 0.18.1 workspace with the installed plugin set, and compact-layout fallback. Regression probes caught the old rail-disable rule, the title-only muting gap and the extra header wrapper.

## 0.84.0 - 2026-11-30

- Add **App rail style** (Settings, Look, Sidebar navigation): Divider line (default) or Filled container, which draws the rail as a rounded, filled panel. Verified with the rail browser test and on Paseo 0.18.1's web UI.
- Add **Screen header** options (Settings, Look): turn off the line under the header, and hide the header's buttons on the right (plugin buttons, scripts, Open in editor, workspace actions, Explorer toggle). Both are on by default. Verified with a new browser test and on Paseo 0.18.1's web UI.
- Add **Mute inactive workspaces** (Settings, Sidebar, Look on this device; off by default): done workspaces that are not open show their title in the muted colour, so running, waiting and unread ones stand out.

## 0.83.2 - 2026-11-30

- App rail icons are muted when inactive; only the active view's icon is drawn in the full text colour (white in dark themes). Hovered icons keep the hover background. Verified with the rail browser test (seen failing first).

## 0.83.1 - 2026-11-30

- Fix the app rail tooltip drawing in a serif font. It sits on the page body, which Paseo leaves on the browser default (Times); it now uses the icon's own font. Verified with the rail browser test (seen failing first) and on Paseo 0.18.1's web UI.

## 0.83.0 - 2026-11-30

- Fix Search and New workspace shifting in the app rail on hover: Paseo's shortcut hint (⌘K, ⌘N) is now hidden in the rail at once, instead of after the next layout pass.
- Move the footer's buttons (Add project, Usage, Hosts, Help, Settings) into the bottom of the app rail; the usage summary stays under the list.
- Show a tooltip with each rail icon's name immediately on hover.
- Add App rail width (44, 52, 60, 68 px) and App rail buttons (Empty or Filled, footer included). Rail icons draw bolder.
- Verified with the rail browser test (seen failing on the hover chip before the fix) and on Paseo 0.18.1's real web UI: icons stay put on hover, all five footer buttons in the rail with no overflow menu, Settings opens from the rail, width and Filled apply.

## 0.82.0 - 2026-11-30

- Add an opt-in App rail (Settings, Look, Sidebar navigation; off by default): Paseo's upper navigation becomes a 52px icon column on the left and the workspace list uses the full height. Buttons keep Paseo's behavior, focus and selection; labels stay available to screen readers and as tooltips; counts show as badges. Desktop and web docked sidebars only; it steps aside while a plugin block such as Botwise's Bots list is shown.
- Round the corners of folder icons and GitHub avatars to match the letter tiles.
- Verified with browser tests and on Paseo 0.18.1's real web UI (all six icons in one column, list taller, off restores the layout).

## 0.81.2 - 2026-11-30

- Fix Split and Tiles falling back to stacked rows when a plugin's sidebar item renders nothing. Paseo leaves an empty wrapper for it (Botwise's Bots block with no bot waiting), which takes no space but made the layout think an unknown item was present. Empty wrappers are now ignored.
- Verified with the navigation browser test (seen failing without the fix) and on Paseo 0.18.1 with Botwise and a copy of the real profile.

## 0.81.1 - 2026-11-29

- Let another plugin place a block of several rows, such as a heading and a list, in the sidebar's upper navigation without turning off Split or Tiles. A block marked `data-morphise-nav-block` takes one full-width slot; its buttons keep their own look and are not restyled as navigation buttons. Botwise 1.1.0 uses this for its "Bots" list.
- Unmarked multi-row items still fall back to the stacked layout, as before. Verified with the navigation browser test and a live check with Tiles on.

## 0.81.0 - 2026-11-29

- Add an opt-in GitHub avatars setting (off by default, under Look on this device while Folder icons is on). Projects without a folder icon show the public avatar of their `origin` remote's GitHub owner; the order is custom icon, folder icon, GitHub avatar, initial.
- The daemon contacts only `github.com` and `avatars.githubusercontent.com`, sends only the owner name, uses no token, checks redirects by host, caps size and time, caches each avatar for seven days and remembers failures for an hour. Avatar fetching runs outside the folder-icon slots, so it never delays folder lookups.
- Switching the setting refreshes icons without a reload. Verified with unit, browser and live GitHub checks.

## 0.80.0 - 2026-11-29

- Show project-folder icons in sidebar project headings. Morphise checks conventional favicon, icon and logo files inside the registered project folder, including bounded `packages/*` and `apps/*` folders, and displays them in the existing 16px slot.
- Keep custom Morphise icons first. Missing, unsupported, unsafe or remote-host icons show the project's initial. Turning off Folder icons now shows initials instead of an empty slot.
- Read icons only inside registered project roots, reject linked escapes and active SVG content, cap input size and decoding, and send rasterized PNG data only. Verified with filesystem, browser and full regression tests.

## 0.79.0 - 2026-11-26

- Use consistent8px upper-navigation gaps and workspace-toolbar control gaps. Remove duplicate navigation bottom padding so the toolbar owns the boundary spacing. Preserve selected tile/row heights, appearance and actions.
- Navigation spacing checked on shipped client with isolated temporary daemon; full regression suite passed.

## 0.78.0 - 2026-11-26

- Simplify Quick Chat handoff into separate Existing workspace/New workspace choices, one searchable bounded list of compact destination rows, one configuration area and one Review context action. Remove oversized per-project cards and repeated nested buttons/headings.
- Clear selected destinations on search, refresh and destination-type changes; reset project mode/base defaults on project selection and prevent selection changes during preparation. Server creation/readiness/recovery behavior unchanged.
- Verify compact row height, hidden-selection clearing, zero preparation on selection, both destination modes and existing handoff regressions. Rendered browser fixture inspected; installed-client visual verification not performed.

## 0.77.0 - 2026-11-26

- Create a new project workspace from Quick Chat, including registered projects without open workspaces. Choose an isolated Git worktree (default for Git, editable base ref) or the same project folder (clearly shared files). Existing destinations remain available.
- Preparation creates nothing. Review context and planned project/mode/branch, then confirm one combined workspace-and-agent creation. Keep the original Quick Chat/files; recheck source readiness and project root/kind.
- Journal allocated workspace/agent identities before creation; uncertain results recover read-only, without blind replay or deletion. Check operation metadata and project identity; report partial workspace creation explicitly.
- Verified both modes and working directories on an isolated packaged daemon with synthetic provider; browser covers worktree, Git shared-folder and non-Git flows. No normal installation writes.

## 0.76.0 - 2026-11-26

- Fix Quick Chat handoff search by carrying project name/root with each destination and matching normalized words across project identity and workspace title/path. Show the project name in results; preserve pagination and existing eligibility exclusions.
- Explain source readiness before preparation. Disable destination preparation while the source is active, starting, archived or awaiting permission; provide Open source Quick Chat and Refresh destinations and readiness. Preserve server ownership, activity, permission and race-time rechecks.
- Verify project search, pagination, blocker reasons and refresh recovery with unit/service/browser tests. Real-client temporary-daemon acceptance for these handoff changes remains unperformed.

## 0.75.0 - 2026-11-26

- Align Quick Chat/Workbench tile counts beside the icon as minimal10px numbers, keeping the main label centered. Limit positioning to recognized Morphise count slots in Tiles; other layouts/actions stay unchanged.
- Add browser geometry regression for icon/count alignment and label centering. Fixture verified; real-client preview for this count change remains unperformed.

## 0.74.0 - 2026-11-26

- Revise tile height options to38,42,48(default),56,64,72px. Replace36px with38px, add42px, remove88px. Read saved36px choices as38px and88px choices as72px;48px default and36px first/last full rows unchanged.

## 0.73.0 - 2026-11-26

- Add36px extra-small tile height, retaining48px as default. Use compact icon/padding/line-height only at36px; long labels may grow to fit. Includes the merged0.72.0 row-fill, hidden-hover-hint and toolbar appearance changes below.

## 0.72.0 - 2026-11-25

- Stretch incomplete tile rows across the navigation width: one full width, two equal halves, three equal thirds, including wrapped final rows. Preserve tile height and8px gaps.
- Hide hover-only shortcut hints on Search/New workspace while navigation styling is enabled. Avoid main-button resizing without uneven reserved padding; actual shortcuts and plugin counts/actions remain unchanged. Temporary-daemon probe confirms301px before/after hover.
- Add independent Look > Workspace toolbar > Workspace toolbar appearance: Empty(default)/Filled for the lower status dropdown and adjacent buttons. Preserve status counts, actions, sizing and disabled states.

## 0.71.0 - 2026-11-25

- Default navigation tiles to the approved compact 48px minimum height, 2px icon-label gap and 11px labels. Add Look > Sidebar navigation > Tile height with 48 (default), 56, 64, 72 and 88px options; long labels can grow to fit.
- Increase Tiles layout first/last full-width rows to 36px without changing other layouts. Previewed and measured on the shipped client connected to an isolated temporary daemon; spacing approved by M.

## 0.70.0 - 2026-11-25

- Fix plugin navigation grid slots using the actual shipped client structure: plugin boundary wrappers use display: contents, which discarded their assigned grid spans. Owned layout slots now establish a flex box while preserving the host flex direction.
- Tested on a temporary isolated Paseo 0.17.4 daemon with the shipped client and Morphise directory plugin. Before: plugin frame 44px, boxless slot 0px; after: full plugin row 304px and tile 96px, matching assigned cells. Normal daemon/install unchanged.
- Update the regression fixture to include display: contents plugin boundaries, not only intrinsic-width boxed wrappers.

## 0.69.0 - 2026-11-25

- Fix narrow plugin navigation buttons in Split rows and Tiles. Stretch the recognized wrapper chain between each grid slot and bordered row, removing duplicate horizontal wrapper inset while preserving the main button contents and trailing controls.
- Add a nested intrinsic-width plugin fixture and assert bordered button-frame width equals its assigned full row or tile column. Earlier tests measured only outer slots and missed inner collapse.
- Stretch attributes reconcile with layout changes, treatment off and unload. Installed-host visual acceptance remains unverified.

## 0.68.0 - 2026-11-25

- Add dynamic Stacked, Split rows and Tiles navigation layouts. Split pairs the first two visible entries; Tiles keeps first/last full width and wraps middle entries in up to three columns. Global Empty/Filled appearance and adaptive interactions remain shared across all entries.
- Preserve existing navigation elements, native actions and counts. Handle small groups and nested wrappers; conservatively retain ordinary rows when unmanaged displayed children or multirow plugin slots make grid ownership ambiguous. Check computed visibility and reconcile every owned attribute on layout changes/off/unload.
- Replace the lower sidebar Search field and focus tab strip with a transparent All / Active / Asking dropdown. Preserve configurable labels, enabled choices, counts and adjacent toolbar actions; remove the obsolete text filter.
- Verify geometry, hidden-inner-wrapper fallback/recovery, main/trailing actions, status filtering and lifecycle. Installed-host visual acceptance remains unverified.

## 0.67.0 - 2026-11-25

- Add upper navigation icon-and-text alignment (Left / Center / Right) and button appearance (Empty / Filled) in Look > Sidebar navigation. Trailing counts/actions stay fixed; disabling the treatment restores original styling while retaining saved choices.
- Adapt hover and focus automatically: Empty gains theme fill; Filled uses a stronger theme mix. Add visible keyboard focus and selected-state treatment.
- Handle the named `sidebar-nav-separator` rendered beside the navigation scroll in the shipped Paseo build. Earlier source-based detection skipped this named separator. Scope removal to a recognized navigation area and restore it on disable/unload.
- Verify alignment, fill, adaptive interaction states, fixed trailing geometry, named-divider removal/restoration, and profile parsing. Installed-host visual acceptance remains unverified.

## 0.66.0 - 2026-11-25

- Fix the remaining line below upper navigation: Morphise window styling no longer paints its divider on an outlined navigation group. Footer dividers remain unchanged.
- Add Look > Sidebar navigation > Outline navigation and remove divider. This profile setting controls borders and divider removal together, defaults on, and restores existing styling when off.
- Test against the real window stylesheet, including painted-divider removal, footer preservation, live off/on restoration and persisted preference parsing.

## 0.65.0 - 2026-11-25

- **Outlined upper navigation:** desktop/web built-in and plugin sidebar navigation rows use rounded theme borders, transparent resting backgrounds and hover/focus/selected fill, matching Morphise toolbar controls. Remove the navigation group's bottom divider without changing button actions, trailing counts, footer, window or workspace-list controls.
- **Scoped, reversible styling:** require at least two built-in navigation anchors; unsupported/reduced layouts remain untouched. Reconcile dynamic rows and stale tags; unloading restores original styling. Morphise-only, no Paseo source changes; native iOS/Android unchanged.

## 0.64.0 - 2026-11-25

- **Quick Chat sidebar count:** show a live positive count of owned top-level chats in any non-Idle/Done state on the entry's host. Starting, running, permission requests, unseen failures and unread completions count once each; zero, archived chats and subagents are excluded.
- **Quick Chat row states:** show each chat's live state with the shared status indicator beneath its title, independently of optional descriptions. Archived and unavailable states are explicit. Existing navigation, titles, handoff and archive behavior remain unchanged; no new polling or transcript reads.

## 0.63.0 - 2026-11-25

- **Short hover, full Info:** hover shows only workspace title/state, sourced age and compact activity. Full agents/models, tokens, workspace/checkpoint facts and calculation help appear only after explicitly opening Info. Hover never reads token logs.
- **Readable full details:** agents and models are always visible without a Show/Hide toggle. Counts, provider/model/state, token counters, activity scope/coverage/window and workspace facts use consistent wrapping label/value rows; information and token-read gates are preserved.
- **Compact runtime restored:** sidebar rows show minutes/hours with a leading ~ for partial coverage, no seconds or trailing asterisk. Detailed activity retains its existing precision.

## 0.62.0 - 2026-11-25

- **Agents & usage in workspace Info:** show chats/subagents/working counts, same-host project workspace count and expandable agent/provider/model details. Read latest-chat session-lifetime token usage only when Info opens and Stats is enabled on the installation host; distinguish partial/unavailable readings and avoid adding cache twice.
- **Recorded runtime precision:** preserve seconds below one hour instead of dropping them from compact totals. Use a trailing * for partial coverage and explain that recorded runtime is not a complete estimate of unobserved work. Aggregation and stored intervals unchanged.
- **Tighter stable rows:** reduce desktop action-grid reservation from 60px to 52px without shrinking controls or reintroducing hover/focus height shifts. Retain archive confirmation and following-row stability.

## 0.61.1 - 2026-11-25

- **Stable workspace row height:** reserve the two-by-two action-grid height before hover/focus, with matching vertical insets, so revealing actions does not move following rows.
- **Clear workspace details:** fixed title/checkpoint-refresh/close header; separate current state, explicitly sourced age, recorded activity, workspace facts and checkpoint. Remove duplicate branch/review lines and replace empty checkpoint fields with one helpful state.
- **Explain activity:** distinguish recorded runtime from elapsed age, expand ~ as incomplete recording rather than estimated duration, show the rolling window/cutoff and explain parallel counting, excluded uncertainty and coverage gaps behind How this is counted. Runtime calculations unchanged.

## 0.61.0 - 2026-11-25

- **Compact activity:** replace workspace runtime charts with recorded-duration labels such as 18m / 24h. Hide zero/unavailable values and mark partial coverage with ~; retain source/freshness/coverage tooltips.
- **Two-by-two workspace actions:** Pin/Archive above Info/Menu on two-line rows. Hover/focus actions replace trailing time/activity rather than competing for title width. Archive still requires two presses and preserves the local-work warning.
- **Toolbar and tabs:** equal-height Search/buttons, spacing above and below the toolbar, aligned outer edges, borderless transparent tab container and selected-only fill.
- **Responsive Quick Chat titles:** display at most 60 characters below 640px content width, otherwise 120, with trailing ellipses when shortened. Full titles remain in accessibility and Chat info. Morphise-only; previously shortened upstream titles and saved titles are not rewritten.

## 0.60.0 - 2026-11-25

- **Workspace context:** show the latest chat's provider beneath the state indicator and a rolling 24-hour recorded-agent-runtime line beneath the time. One shared Calendar read refreshes the sidebar; uncertain observations are excluded, partial coverage disclosed and remote history unavailable rather than confused with a local same-ID workspace.
- **Unified sidebar settings:** move filters into the grouping/sorting Settings menu and remove the separate Filter button. Search and toolbar controls use rounded borders, transparent resting backgrounds and fill on hover, focus or open state.
- **Segmented focus tabs:** full-width enclosing surface with equal segments, inset filled selection and positive-only dot-separated counts.
- **Consistent center dots:** remove Done's extra fading so all 6px center dots have full opacity; Done remains ringless with a muted theme color.
- **Quick Chat title ellipsis:** long list titles truncate at the end with an ellipsis; saved titles, accessible Open labels and Chat info remain complete.

## 0.59.0 - 2026-11-25

- **Native-sized sidebar indicators:** consistent 6px dot, 12px ring and 1.5px band across states and main/nested rows. Loading/working use Paseo's theme blue; amber/red/green remain for input/failure/unread. Done is always dot-only. Legacy size/color overrides are inert and their controls removed; rotation controls remain. Native working rotation defaults to 900ms and reduced motion stops it.
- **Quieter counts and toolbar:** hide zero counts, use smaller muted nonzero counts, remove Search-toolbar vertical dividers, retain filled equal-width focus tabs.
- **Agent-only coherent previews:** ignore user messages, assemble live assistant chunks instead of showing the latest fragment, preserve the response beginning, clean formatting and truncate at word boundaries. Original chat messages and titles remain unchanged.
- **Deterministic Calendar fixture:** pin the browser fixture clock so sample afternoon events remain in the observed snapshot regardless of when tests run.

## 0.58.1 - 2026-11-24

- **Plain-text sidebar previews:** clean heading, emphasis, code-fence, link/image, list/quote and basic HTML formatting before whitespace normalization and truncation. Preserve message words, code content and ordinary underscores/arithmetic. Shared extraction covers history and live updates; original messages remain untouched.

## 0.58.0 - 2026-11-24

- **Latest-message sidebar previews:** workspace second lines show the newest user or assistant message from the most recently active top-level chat, not its title. A bounded recent tail and live timeline updates keep previews current; tools/reasoning are excluded. Host-specific routing, readiness, sequence ordering and disposal prevent wrong-host or stale updates. Loading, unavailable and no-recent-message states are explicit. Previews are memory-only and do not rewrite titles.
- **Compact timestamps:** show only elapsed time, such as 34m, 7h or 2d, without Idle/Active/Working prefixes. Existing valid-source selection and fallback remain.

## 0.57.1 - 2026-11-24

- **Restore sidebar second-line context:** return to v0.55.0's latest-chat context, configured metadata and branch/project fallback, with pull-request badges on the title row. Current tabs, Calendar grid, indicator positioning and timestamp fixes remain.
- **Resolve Calendar placeholder titles:** existing Untitled agent entries use the matching current chat name, then workspace name, then a provider session label. A title available at turn completion fills a stored placeholder without changing runtime. Meaningful recorded titles and actual chat titles remain unchanged.

## 0.57.0 - 2026-11-24

- **Calendar time grid:** Day/Week views position observed work by time, with side-by-side overlapping events, selectable details, project/workspace/provider context and Open chat. Compact navigation, collapsible filters/coverage, human-readable durations, narrow-screen Day defaults and Show all hours replace oversized agenda cards. Local day boundaries support daylight-saving changes; uncertain markers remain selectable without entering runtime totals.
- **Quieter sidebar:** remove Working/No active work filler sentences and empty lines. Preserve useful reasons/checkpoint context, including in one-line workspace details. Filled selected pills and equal-width tabs remain, with tighter spacing.
- **Native indicator placement:** remove vertical-alignment controls and ignore saved alignment while retaining size, colors, speeds and exact 80% nested size/opacity. Indicators use the native title-line slot rather than stretching over row content.
- **Timestamp fallback:** missing, invalid or future state timestamps use a valid ordinary activity age, checking enriched activity then prompt and eligible creation time. No valid source means no row timestamp; fallback age is never labelled state duration.
- **Keyboard event details:** opening details transfers focus into them; closing restores the originating event segment. Calendar recording, retention, uncertainty rules and runtime totals remain unchanged.

## 0.56.0 - 2026-11-24

- **Sidebar focus tabs:** All, Active and Asking replace the status-filter checklist and Hide done. Device settings control visibility, labels, counts and Active/Asking state membership. Counts respect other filters before row limits; hidden tabs cannot leave an invisible status filter active.
- **More useful rows:** prioritize permission/error reasons and labelled checkpoint context instead of repeated chat titles or URLs; unread rows use stronger text and a New marker. Project headings show running, asking and unread summaries even when collapsed. Times explicitly distinguish state duration from activity age; missing timestamps are unavailable.
- **Accessible workspace details:** Info and Actions → Workspace details open the existing card with full context, checkpoint attribution, refresh and close actions. Remote same-ID workspaces never fall through to local checkpoint reads. Technical metadata has a separate bounded line.
- **Device setting stability:** compare structured preference values by content so schema-cloned tab settings do not trigger repeated unchanged saves. Older plugin versions may discard new tab preferences when saving device settings; workspace/checkpoint data is unchanged.

## 0.55.0 - 2026-11-24

- **Workspace checkpoints:** explicit Goal, Last verified result, Blocked by and Next step cards, revision/author/time, own-workspace agent tool and stale-write rejection. Session drafts survive panel navigation; conflict comparison supports explicit rebase/discard, and older saves cannot erase newer drafts.
- **Workbench Calendar:** Day/Week agenda grouped by local day, provider/workspace/project filters, chat links, freshness and coverage details, summed agent runtime versus overlapping elapsed coverage. Forward observation only, no historical backfill; uncertain/interrupted intervals are excluded from totals. Records are bounded and stored on the daemon without transcripts or credentials.
- **Quota-aware Dispatch:** provider-reported quota appears before Start and is checked again for each launch/retry. Fresh usage at 80% or more requires confirmation tied to exact model/source/mode/prompts. Changed/canceled/unmounted attempts do not launch. Missing quota is explicitly unavailable; no automatic model/account switching.
- **Settings and status clarity:** indexed plugin-settings topic search and scope descriptions preserve editing context. Morphise status tooltips explain state, reason and genuine state-entry duration where available; missing timestamps are not replaced by last activity.

## 0.54.0 - 2026-11-24

- **Sidebar indicator layout:** plugin Look settings now offer main indicator size (10–24px, default 14px) and Top/Center/Bottom alignment against the full row content. Nested chats/subagents derive exactly 80% of the main size and opacity. Main/nested previews and a layout-only reset are included; colors and speeds remain shared. Layout is stored separately to preserve existing state settings in older readers.
- **Matching dot and ring:** every state's center dot now uses the same color and opacity as its circular track, including custom colors, both sidebar renderers, nested rows and settings previews. The rotating arc stays brighter. The stopped-Done fix remains intact.

## 0.53.2 - 2026-11-24

- **Clean stopped Done indicator:** hide the bright stationary quarter-arc for Idle/done when its rotation is Stopped, leaving the muted ring and center dot. Choosing a rotation speed still shows the rotating arc. Shared behavior covers native and Morphise sidebars, nested rows and the settings preview; other states are unchanged.

## 0.53.1 - 2026-11-24

- **Fix sidebar indicators reverting to dots:** Morphise's replacement sidebar now consumes the same profile-backed dot-and-ring settings as native-sidebar styling. Preferences stay effective after profile hydration and closing Settings. Main row marks are 14px/full opacity; nested chats and subagents use the same state colors and rotation speeds at 12px/80% opacity. Removed the separate Chat row marks selector and its dashed-circle renderer, while retaining old device data compatibility. No pulsing in ring mode; reduced motion covers both sidebar renderers. Native phones keep a static-dot fallback.

## 0.53.0 - 2026-11-24

- **Configurable sidebar status indicators:** Plugins → Morphise → Settings → Look now offers Dot and ring (default) or Paseo default. Starting, Working, Needs input, Failed, Attention/unread and Idle/done each have color and rotation-speed choices, a preview and scoped reset. Rotation only, no provider logos or pulsing. Reduced motion stops plugin rotation. Choices are saved per profile, independent of Restyle Paseo, on desktop/web. Original host indicators remain intact for restoration; hidden host-owned animation clocks may continue. No agent state or sidebar ordering changes.

## 0.52.0 - 2026-11-23

- **Leaner helpers:** the Claude title helper starts without the user's CLAUDE.md and MCP servers, in `plugin-data/morphise/workers` so Memorise and Computerise leave it bare too; it writes one line from its prompt. Other plugins' helper workers (`plugin-data/<plugin>/workers`) no longer get the HTML page tools and their rules; Quick Chats keep them.

## 0.51.3 - 2026-11-22

- **Complete stored titles:** Quick Chat titles wrap without a two-line cutoff. Compact layouts put row actions below the title so long names have usable width. Existing titles are preserved, including names shortened by older hosts.
- **Richer Chat info:** the inline Info disclosure now shows full stored title, provider, known active/archive state, UTC created/updated/archive timestamps, chat/workspace IDs and existing storage locations. Missing or ambiguous metadata is marked Unavailable. No transcript reads or new list requests are introduced.
- Future automatic title word-boundary naming is a separate Paseo source fix, not included in or activated by this plugin release.

## 0.51.2 - 2026-11-22

- **Fix native provider icons in Quick Chat:** built-in providers such as Claude, Codex and OpenCode do not need to supply snapshot SVGs. Quick Chat now resolves all nine built-in provider marks using the same pinned artwork as Paseo's native picker, rather than showing generic CPU icons. Custom provider SVGs remain unchanged; unknown providers without artwork retain the fallback. The bundled artwork includes upstream attribution and license. No selected model IDs, settings or chat data change.

## 0.51.1 - 2026-11-22

- **Lean Quick Chat toolbar:** removed the separate Your chats heading and Start with label. Active/Archived counts remain in the tabs, and manual Refresh is right-aligned with the wrapping provider/filter/sort toolbar.
- **Provider icons beside model names:** Quick Chat's picker uses host-supplied provider icons instead of a provider-name prefix and separator. Full provider/model identity stays in accessible names and hover/focus help; duplicate model names show a small provider-identity badge to avoid ambiguous choices. Missing icon metadata uses a neutral CPU icon. Keyboard selection, focus return and outside dismissal are covered without changing other pickers or selected model identifiers.

## 0.51.0 - 2026-11-21

- **Quick Chat archive:** Active and Archived views with native archive and unarchive for owned chats. Archive requires confirmation explaining that agent work/commands stop and saved command-output logs are removed; conversation and scratch files remain. Unarchive restores the same native agent and may initialize the provider, but cannot restore removed logs. No extra prompt or chat copy is created by Morphise.
- **Compact chat rows:** click the title to open; the redundant Open button is removed. File locations use an Info icon, Continue in project uses an icon, and Archive/Unarchive have named icons with hover help. Removed the redundant last-model-ready sentence without changing model memory.
- **Find chats faster:** title search, provider filtering, Updated/Created/Title sorting with deterministic missing-date handling, clear filters and distinct empty states. Older hosts omit unsupported archive actions instead of presenting nonfunctional controls.

## 0.50.2 - 2026-11-21

- **Native Quick Chat titles:** new chats no longer receive an explicit generic agent title, allowing Paseo's normal first-message naming. No extra model call or title writer is introduced; existing and manually chosen titles are not rewritten. The workspace's organizational label can still say Quick Chat.
- **Know where files go:** Files location on each chat row shows its verified daemon-host working folder and where relative `docs/` resolves. New chats receive exact absolute-path instructions and distinguish planned saves from completed writes. Locations are disclosed only after owned-root validation; unavailable folders are reported honestly. A path is not proof that a report exists. Existing chat instructions and files remain unchanged.

## 0.50.1 - 2026-11-21

- **Tidier Quick Chat header:** manual Refresh is right-aligned with the Your chats heading, including when the list is empty. Removed the redundant top-right Settings shortcut; all preferences remain under Plugins → Morphise → Settings → Quick Chat. Refresh, recovery, settings setup access and model memory are unchanged.

## 0.50.0 - 2026-11-21

- **Quick Chat preferences in Settings:** the chat screen's Settings shortcut opens Morphise Settings → Quick Chat. Host availability and storage/privacy details live there alongside device-specific model memory, content width, row density and description visibility. No settings form remains on the chat screen.
- **Ready with your last model:** the exact provider/model from the last successful Quick Chat preloads on this device by default. Manual choices win over delayed settings, unavailable models never silently switch, and failed creation never changes model history. Forget and Remember off are explicit controls; resetting appearance does not erase history. Optional memory saving cannot delay opening a created chat or repeat creation.
- **Cleaner start screen:** a compact model/start toolbar replaces the large start panel; empty lists no longer show an unnecessary search field. All conversation, handoff and recovery features remain available.

## 0.49.0 - 2026-11-21

- **Task-first Quick Chat:** grouped model selection and New Quick Chat, searchable conversation rows, and a focused destination/review/result handoff replace the long settings-heavy page. Settings, storage/privacy details and recovery remain one labelled action away; all existing operations and safeguards are retained.
- **Safer handoff state:** incoming links cannot discard an active draft, standalone recovery cannot overwrite another handoff's result, and unavailable selected models block creation without silent substitution. Responsive home, destination, review and recovery layouts are verified across 360/700/1440px in light and dark themes, including long paths and uncertain creation without resending.

## 0.48.0 - 2026-11-21

- **Quick Chat:** an independently implemented, opt-in place to chat and capture ideas without choosing a project. Select a provider/model, then continue in Paseo's native chat UI. Each workspace has separate scratch storage; tabs inside it share the folder.
- **Reviewed project handoff:** Continue in project previews editable, bounded visible-message context before creating a new project agent with ordinary permission defaults. Originals and files stay put. Partial history is disclosed; reasoning, tool output and attachments are excluded. Interrupted creation offers a recovery-ID lookup without replaying the request. Handoffs are snapshots, not live session moves; recovery covers process restarts, not guaranteed power-loss durability.
- **Owned chat visibility:** Quick Chats appear in Morphise's Agents and attention handling without admitting unrelated background helpers. Includes feature-inspiration credit to Shuvadipta Das (@5h0ov); no reference-plugin code, tests, assets or prompt templates are included. Existing third-party notices are explicitly included in package files.

## 0.47.0 - 2026-11-20

- **Consistent Agents controls:** Filter and Display panels follow Tasks' layout. All filter categories, nine sort options, List/Board and the settings shortcut remain available. Search conversations is a labelled option in Filter, with progress, unavailable-provider, search-limit and error feedback. Failed toggle saves are visible, and old searches cannot populate a new query. Conversation logs remain limited to Claude Code and Codex.
- **Less task-editor clutter:** quick-add syntax appears in the placeholder instead of a help row. Removed the reminder/checklist immediate-save help lines without changing their save behavior or the unsaved-edits warning.

## 0.46.0 - 2026-11-19

- **Consistent report spacing:** generated charts and tables can use shared report layouts with 8px between a heading and its takeaway, 12px before data, 16px before supporting content and 24px between sections. Report legends have more breathing room, and table filters stay grouped with their tables. Chart/table guidance includes the reusable pattern instead of adding a card around every chart. Existing saved pages and custom layouts are not rewritten; typography, colors, table styling and interactions remain unchanged.

## 0.45.1 - 2026-11-19

- **Task pickers close predictably:** clicking outside an open reminder, due date or label picker closes that panel without changing its value or closing the task editor. Opening another property picker closes the previous one. The existing-task reminder keeps its toggle visible and offers an explicit close button; due dates and new reminders also have close controls. Invalid date/time input no longer forces a dismissed panel to remain open; its draft and validation error are preserved.

## 0.45.0 - 2026-11-19

- **Visual color editing on desktop and web:** theme roles, sidebar theme color, chat accent and bold text, task columns and labels, and sidebar decorations have inline color previews and graphical RGB controls with precise hex entry, opacity where supported, Apply and Cancel. Existing presets and the system color picker remain. iOS and Android retain their previous color controls.
- **Clearer task editing:** Properties, Schedule and Connections stay visible; labels open a searchable list, and due dates and new reminders open focused controls. The action footer stays outside the scrolling fields. Invalid links and overlong text have field errors; pending saves prevent duplicate submission, and closing asks before discarding staged changes. Immediate reminder, checklist and label creation behavior is explained.
- **Local layout controls:** switch Agents between List and Board at its toolbar, and Tasks under Display, using the same device preferences as General settings.
- **Save feedback and safer bookmark removal:** settings show save and validation feedback above and below their content; bookmark removal asks for explicit confirmation. Normal-size secondary theme text uses the same contrast warning threshold as primary text.
- **Field-level color saves:** changing a label's color keeps a concurrent rename, and resetting a column color removes only its override.

## 0.44.2 - 2026-11-19

- **Move to group only where it applies:** a project's menu offers "Move to group" only while the sidebar is grouped by Your groups, the one grouping groups arrange; in every other grouping the menu keeps Colour and icon, New workspace, Copy path and Remove project.

## 0.44.1 - 2026-11-19

- **No priority is an outlined bar:** a task with no priority shows the same short bar as the other priorities, outlined in grey instead of filled, so every priority mark has the same height.
- **Activity columns end level:** on wide screens the two columns under the rankings stretch to the taller one, and the shorter column's last card (Insights or Most used) spreads its tiles or rows over the extra height instead of leaving empty space below it.

## 0.44.0 - 2026-11-19

- **Priority marks are short bars:** Urgent, High, Medium and Low show a short bar in their colour (red, amber, yellow, grey) on cards, list rows and the priority picker; a task with no priority keeps its dashed ring.
- **More insights on the Activity tab:** ten more tiles from the logs already counted: peak hour, current streak, prompts per active day, longest session, commands run, files edited, files read, MCP failure rate, tools tried and models used. On wide screens Providers and Insights stack in one column and Projects and Most used in the other, so no card is stretched into an empty box.
- **A project's menu in every grouping:** the ⋯ at the end of a project heading (Move to group, Colour and icon, New workspace, Copy path, Remove project) now shows whatever the sidebar is grouped by, not only with Your groups, and a right-click or long press on the heading opens it too.

## 0.43.1 - 2026-11-19

- **Fix: mermaid diagrams shown as source when a label starts with an @.** A flowchart label such as `[@mention in any workspace]`, `[ops@example.com]` or `-->|@user approves|` made the whole diagram fail, because mermaid 11 (which Paseo ships) reads "word@" as an edge id even inside a label; Pele failed the same way. Morphise now quotes such labels before either renderer draws them, which mermaid draws the same. This is temporary: it comes out once Paseo moves to mermaid 12, which reads them.

## 0.43.0 - 2026-11-18

- **Dashed marks on chat rows:** chat and sub-agent rows under a workspace show a dashed circle in the parent's colour, at the same size; workspace rows keep their filled dot. Settings, Sidebar, Look on this device, "Chat row marks" picks the dashed circle or the dot, per device.
- **All look settings in one place:** bold group names, folder icons and background workspaces moved from the Display menu to Settings, Sidebar, Look on this device; the Display menu now holds only Group by and Sort by.
- **Reachable by keyboard:** buttons that showed only on hover (a sidebar row's Pin, Archive and Actions, group and project heading buttons, a page's Full screen, Save and Copy) also show while you Tab through them. Screen readers now hear what a row or card shows (status line, pull request and checks, due reminder, priority, labels, checklist), which row is open or selected, and whether a group or fold is open.
- **Safer deletes:** deleting an automation rule, a column or a label asks for a second press within four seconds; the task editor's Delete disarms after four seconds; deleting a group with projects asks in a small panel, as removing a project does; removing a layout, prompt, button or command from a settings list is in the opened item, not one tap away.
- **Clearer settings:** loading, unreadable and failed-save states look the same in every section, with Reset or Retry; a broken profile no longer blocks the Agents tab; settings unrelated to chat rows (Let agents open things in Paseo, Session stats) no longer hide when chat rows are off; Move up and down use arrows, and a list item shows whether it is open; the title prompt is a multi-line box; the Agents preview has the Desktop and Phone switch; every Icon field explains what to type.
- **Consistent controls:** the reminder picker under a row has a Close button; "Clear reminder" replaces an ambiguous "Done"; the Activity tab steps through hours with Earlier and Later buttons (the bars are too narrow to tap on a phone); checks show icons, not coloured dots; loading Tasks no longer shows a warning triangle; the Terminals box, the Split chip and the error Copy button use the standard card and buttons; replies in the side chat render as Markdown; Windows and Linux see Ctrl+Enter, not ⌘↵.
- **Fixes:** a row no longer says "Other host" while this host's id is still loading; small text in chat rows, project-tile letters and the commits-ahead arrow are readable on every theme; touch targets on phones are at least 32px (rows and headings 40px); the Activity heatmap no longer splits "Wed" over two lines; Workbench text says "task" throughout.

## 0.42.2 - 2026-11-18

- **A tidier Display menu:** the sidebar's Display menu lists Group by and Sort by as one-line choices (as the Filter menu does), then Show (background workspaces, bold group names, folder icons), with All sidebar settings pinned at the top so it never scrolls away.
- **Look settings moved to Settings:** Text size, Space between groups, Indent, Branch lines and Line corners are in Settings, Sidebar, under "Look on this device"; Rows, Row height and Chats under workspaces were already there. Each is still kept per device.
- **Fix: a sidebar change could undo a setting saved elsewhere.** The sidebar now saves only what it changed, merged into the newest saved values, so a look setting changed in Settings (or another window) is kept.

## 0.42.1 - 2026-11-18

- **Branch lines option:** the sidebar's Display menu has "Branch lines" to turn off the lines that hang chats and sub-agents off their workspace (rows keep their indent), and "Line corners" to make the last line's corner rounded or square. Both default to today's look and are kept per device.
- **Fix: chats larger than their workspace.** Chat and sub-agent rows, and Show more / Show less rows, follow the sidebar's Text size like workspace rows; since 0.42.0 they were fixed at 14px, larger than a compact workspace row.
- **Fix: a chat's title shown twice.** A workspace whose latest chat is listed under it no longer repeats that chat's title on its second line ("Working" stays while it runs).

## 0.42.0 - 2026-11-18

One look everywhere: HTML pages and Morphise's own screens use Paseo's own sizes and styles, so everything in a chat looks like one app.

- **Pages look like Paseo's replies:** tables are drawn as Paseo draws a markdown table (full width, a line round every cell, a bold shaded header, alternating rows), and text, headings, links, lists, quotes, code, cards, stats, chips, buttons, tabs, inputs, charts, tooltips, galleries and the explainer player use Paseo's type and corner scale. Text follows Paseo's compact layout (15px, 14px compact). Pages already in your chats change on their next render.
- **A page's own CSS can arrange, not restyle:** an agent's styles go in a lower CSS layer, so they can still set layout (grids, widths, hiding) but no longer change how the kit's elements look. Status words in tables are plain text; a cell's own background (a heatmap) is kept. New `.chip.good`, `.warn`, `.bad` and `.info` add a coloured dot, and a selected tab or toggle (`aria-selected`, `aria-pressed`) is drawn selected.
- **Checked before it shows:** `html_render` rejects a page that uses `!important`, sets an inline colour, font, border or padding on a table, heading, chip, card, stat, control or anything inside a table cell, or has a style block with unbalanced braces; `force: true` still publishes it, and `html_preview` lists these too. The tool text and `html_guide` tell agents the new rules.
- **Morphise's screens on Paseo's scale:** the Workbench, boards, sidebar rows, settings, stats strip and Morphise's restyle of Paseo's chat use Paseo's text sizes (12, 14 and 15px instead of 11, 11.5, 12.5 and 13) and corner radii, from one shared token file.

## 0.41.1 - 2026-11-18

- **Fix: rows showing "Plugin timeline item unavailable."** Turn recaps (and any of Morphise's chat rows) could show this for good when a chat drew before Morphise's settings arrived, or during a Chat setting change. Paseo remembers that a row had no renderer and does not look again, so Morphise now registers all of its row renderers once, the moment it starts, whatever the settings; settings only decide which rows exist.
- **Fix: raw markdown in folded replies.** A reply folded into merged steps (with Paseo's Collapse turns), a tool row's text and a plan were drawn by Morphise's own partial markdown, so headings showed as "##" and lists as "•". They now use Paseo's own markdown renderer, the same as a reply.
- **Fix: stretched tables in pages.** Tables in HTML pages size to their content instead of always filling the chat's width, so columns stay close to their headings in a wide chat; a table wider than the chat still scrolls in its own box.

## 0.41.0 - 2026-11-18

Animated explainers: when an agent explains how something works over time, it can show a page you play, pause and step through.

- **Morphise.player:** a page kit helper that plays scenes with captions under one row of controls: play and pause, previous and next scene, a scrubber over the whole animation, the scene count and speed (1×, 2×, 0.5×), each with a tooltip, and Space and the arrow keys on the focused player. Scenes can draw on plain elements, an SVG or a canvas.
- **Behaves in a chat:** the page height never changes while it plays; it pauses when scrolled out of view or when the window is hidden and resumes only if it was playing; it starts paused, and never starts on its own for readers who prefer less motion; Cmd/Ctrl+K and Escape still reach the chat. Stepping back, scrubbing and resizing always show the right picture.
- **Agents are told to use it:** "how something works step by step or over time" is now one of the cases where agents draw a page, and `html_guide` has an `explainers` topic with rules and a worked example. The interactive topic points simulations to the player instead of hand-built play buttons.
- **Checked before it shows:** the layout check steps through every scene at 700 and 360px and reports a player whose page height changes between scenes.

## 0.40.0 - 2026-11-18

HTML pages in chats are readable, interactive and fit any width, on pages already in your chats too.

- **Charts you can read:** hover, tap or arrow-key a bar, point or slice for a tooltip with every series' value; the rest dims, and line charts show a guide line. Legend items hide and show a series (each keeps its colour). Labels wrap to two lines instead of being cut at a fixed length, bars stop at 48px wide (28px tall), single-series bars show their values, and charts use a palette checked for colour-blind readers and contrast.
- **The whole page, not just charts:** KPI tiles (`.stat`) are padded tiles with the value under its label; `.num` right-aligns only in table cells. Wide tables scroll sideways in their own box, rows highlight on hover and sortable headers work from the keyboard. Long words and links wrap, lines stay under about 75 characters, pictures and a page's own SVGs shrink to fit, links and collapsible `details` are styled, gallery pictures open larger on click, and any element with `data-tip` gets the same themed hint.
- **The page's buttons:** full screen, save, download, open and copy sit in a strip above the page with its title, so they never cover it, and each has a tooltip, in full screen and Bookmarks too.
- **Agents are told:** `html_guide` and the tool text describe what is now built in; the layout check also reports text crammed against the side of its card or tile.
- **Sidebar:** workspace rows under "Your groups" no longer repeat their project's name (a pinned row listed under Pinned keeps it).

## 0.39.0 - 2026-11-18

- **Most recently used project first in each group:** a new switch in Settings, Sidebar, Your groups (off unless you turn it on). Inside each of your groups, the project whose workspace you used last goes to the top, ranked the same way as "Most recently used group first". Ungrouped keeps following Display. While it is on, dragging a project inside its own group does nothing (no drop line), and dragging it into another group still moves it there. An older Morphise ignores the switch.

## 0.38.9 - 2026-11-17

- **Slimmer chat rows in the sidebar:** chats and sub-agents under a workspace are 8 px shorter than the workspace row (28 px at Compact, 32 at Comfortable, 36 at Spacious; 40 on touch screens), so the open chat's highlight hugs its line. They were meant to be shorter already, but their clickable area kept a full row's height. The tree lines still meet each dot.

## 0.38.8 - 2026-11-17

- **Typed icons take the colour:** text typed as a group's or project's icon (such as "BP") is drawn in the chosen colour, like the built-in icons. Emoji keep their own colours.
- **Taking an icon off:** press the chosen icon again to remove it, or empty the typed text. "No icon" still works too.
- **Search stays minimal when focused:** the sidebar header's search no longer draws a box while you type; its magnifier brightens instead.

## 0.38.7 - 2026-11-17

- **Pages more often:** agents now draw a page without being asked whenever it is clearer than text, like Claude Code's own visuals: options to choose between side by side, numbers as a chart or table, plans and architecture as a diagram, UI changes as a mock-up (before and after), and reviews, reports and test runs as a page with the key facts first. Short answers, facts, code and commands stay text. The guidance is in the page tool's description, which existing chats read too, and in new chats' instructions. Pages cost more tokens than text; turn them off in Settings, Chat, HTML pages.

## 0.38.6 - 2026-11-17

- **Minimal search:** the sidebar header's search has no box until you use it: just the magnifier and "Search", with a light box while you type. The header is back to its 36 px height.
- **Lighter project tag:** the project tag on workspace rows drops its filled background; its folder icon and name take the project's colour instead (the chosen one, or the automatic one).

## 0.38.5 - 2026-11-17

- **Any colour:** "Colour and icon" (and a workspace's "Set colour") has a "+" swatch after the presets: type a hex code such as #2BB3C0 and press Enter, or, on desktop and web, pick from the colour wheel (it saves when the wheel closes). Anything that isn't a six-digit hex code is refused with a note.
- **Project tag follows the project's colour:** the small folder tag on workspace rows is now filled with the project's chosen colour (or its automatic colour when none is chosen), with its text in the normal colour.
- **Colour as background, not text:** project and group names keep the normal text colour; the colour shows on the letter tile, the tag, the icon, or, for a group with a colour but no icon, a small swatch.

## 0.38.4 - 2026-11-17

- **Search-first sidebar header:** the Morphise sidebar view's header now starts with a search box that fills the row (no more Search button to open it), with a clear button while you type. The tools follow in groups split by thin dividers: Dispatch and New group, then Filter and Display, then Next. Every button from before is still there, one click away.

## 0.38.3 - 2026-11-17

- **Lighter branch dots:** in the Morphise sidebar view, the status dots of rows that hang off a tree line (chats under a workspace, sub-agents under a chat) are drawn at 70% of their usual opacity, so they read as lighter than the parent's dot. Colours, the running pulse and the done dimming are unchanged on top of that.

## 0.38.2 - 2026-11-17

- **Sidebar header:** the Morphise sidebar view's header drops its "Workspaces" (or "Chats") title, and its icon buttons (Dispatch, Search, Filter, New group, Display, Next) are spread evenly across the full width, on desktop and on phones. Tooltips, labels and keyboard use are unchanged.

## 0.38.1 - 2026-11-17

- **Tree lines start at the parent:** the line the chats or sub-agents hang on now starts just under the parent row's dot (a workspace's or a chat's), so it reads as coming out of the parent instead of starting at the first child.

## 0.38.0 - 2026-11-17

- **Tree lines reach every dot:** in the sidebar view, every chat under a workspace and every sub-agent under a chat now has a short line into its status dot, not only the last one; the last keeps its rounded corner and the line stays unbroken.
- **Calmer Stats popover:** total tokens and cache hit, one bar of where the tokens went with its two biggest parts named, the pace in two lines (turns, steps, first token, speed; model and tool time), and the three most used skills and MCP tools. The tool-count chips, the time bar and the longer list moved to the Stats panel, one click away with Open panel.
- **Stats panel, Turns:** a bar per turn (its tokens, coloured like the token bar) and a table of the turns, most recent first: when each started, how long it took, steps, tokens, cache hit, model and tool time. Press a bar or a row to see that turn's numbers. The last 200 turns are kept.
- **Stats panel, Sub-agents:** when a chat has sub-agents, each is listed with its tokens, cache hit and turns (they have their own logs, so they are not in the chat's numbers), read every 10 s.
- **Going back to 0.37:** nothing to undo; the panel loses the two new cards.

## 0.37.2 - 2026-11-17

- **One spacing everywhere:** the Activity, Agents, Tasks and Bookmarks tabs, the Stats panel, the Checks and Notes panels and agent details all keep the same gap from their edges (16 px, 12 px on phones), so their content lines up when you switch between them.
- **Stats panel:** a row of number tiles, then where the tokens went and where the time went side by side, then a full-width Tools card with its list in two columns; no more empty space on wide windows.
- **Activity tab:** the number tiles match the Stats panel's; the provider and workspace filters size to their text and line up; "All workspaces" reads as a choice like "All providers".
- **Settings:** the Pages tab's browser row and the Credits rows are padded like every other settings row; the sample table's numbers are right-aligned.

## 0.37.1 - 2026-11-17

- **Fix:** Settings, Pages failed with "Plugin state hooks must run inside a plugin host". The page preview there drew the chat's page row, which since 0.37.0 looked up the chat's workspace with a hook Settings can't run; only the chat's own row looks it up now.
- **Fix:** Settings, Sidebar said "Paseo is still showing its own sidebar" after a Morphise update even with Morphise picked as the sidebar view. The view now remembers on each device that it has been shown, so a plugin reload no longer brings the note back.

## 0.37.0 - 2026-11-17

Claude-style visuals in chats: Morphise's HTML pages are on by default and much more capable.

- **Pages on by default:** agents draw a page when a visual clearly helps, or when you ask. New chats get the tools, and existing Claude, Codex and OpenCode chats when their session reopens (a daemon restart). Turn it off in Settings, Chat, HTML pages. Anyone who never turned pages on gets them now.
- **Built-in helpers in every page:** `Morphise.chart` draws bar, line, area, donut and sparkline charts in your theme's colours, sized to the chat and with labels that never overlap; tables with class "sortable" sort by any column (numbers with $, %, k and M too) and `data-filter` adds a filter box; `.gallery` lays out pictures with captions.
- **`html_guide`:** the detailed rules for charts, tables, diagrams, images, interactive pages and mock-ups, read by the agent only when it draws one, so every chat's instructions stay short.
- **Update in place:** an agent can replace an earlier page; the earlier one shows "Updated below" with full screen.
- **Ask from a page:** a click on a page's button can put a follow-up into your message box (`Morphise.ask`). It never sends; only a click or keypress in that page counts, at most once every 6 seconds, and the same text isn't added twice within a minute.
- **Save and download:** Save puts a page in the Workbench's Bookmarks and keeps it on the daemon while the bookmark lasts (Open shows it full window); Download HTML and Download SVG on each page.
- **Stats popover redesign:** total tokens and cache hit first, a bar of where the tokens went (cache read, cache write, output, new input), turns, steps, first token and speed, model time against tool time, tool counts as chips (failures in red), and skills and MCP tools ranked with bars; 420 wide. The Stats panel puts it in two cards side by side when there is room.
- **Activity tab redesign:** KPI tiles with a 14-day trend and a change pill, a heatmap that fills the width with weekday labels and a Less to More legend, rankings and "Most used" with one colour and each row's share, insights as tiles with icons.
- **Activity workspace filter:** searchable, wider, with each workspace's project, and archived workspaces too.
- **Priority colours:** High is a slightly darker yellow, Medium a light yellow (deeper shades on light themes, so both stay visible).
- **Going back to 0.36:** pages turn off again for profiles that never set them; pages that use the new helpers show blank there; saved-page bookmarks keep only their title.

## 0.36.3 - 2026-11-17

- **Skills and MCP list** in the Stats popover and panel: its rows sit in a card like the tiles above, so names, times and counts line up with the tile text instead of the section's edges.

## 0.36.2 - 2026-11-17

- **Cache-hit bar:** in the Stats popover and panel it is now a short bar at the end of the Usage title, in line with the tiles below, instead of a full-width line under it. Still green from 80%, amber from 50%, red below.

## 0.36.1 - 2026-11-17

- **Most recently used group first** (Settings, Sidebar, Your groups; on by default): under Your groups, the group whose workspace you used last goes to the top, ranked by each workspace's last prompt (else its creation), with Ungrouped last. While it is on, Move up, Move down and dragging groups are off; turn it off to order groups yourself (your saved order is kept). Its own setting, so 0.36.0 ignores it.
- **Background projects stay hidden:** under Your groups, a project whose workspaces are all background ones (such as a workers project) is no longer listed as an empty project, unless Show background is on.
- **Activity is the first Workbench tab.**
- **Stats popover:** the "Session stats" title row and the chat's name are gone; it starts with the chat picker (when the workspace has several chats) and the tiles.

## 0.36.0 - 2026-11-17

The features of the Paseo plugin Activity (koinzhang), rebuilt in Morphise (credit and licence in NOTICE.md). Activity reads Paseo's timelines; Morphise reads each chat's own Claude Code or Codex log instead, so no finished agent is woken.

- **Activity tab** in the Workbench (Settings, General, Activity; on by default): KPI tiles (sessions, prompts, top provider, top model) with the change on the week before, a 52-week heatmap, agents created over 30 days by provider, the last 168 hours, provider and project rankings, eight insights, and the most used skills, MCP tools and models. Filters for provider and workspace. Local days and hours follow your time zone, including half-hour offsets.
- **Terminals** on the Activity tab when a workspace is picked: its open terminals, the last lines of each, and Close, which asks first because it kills the terminal's process.
- **Tools in Session stats:** the Stats popover, the Stats panel and the Agents details pane count the chat's prompts, skill calls, MCP calls (and failures), shell calls, file reads and writes, and tools explored, with a Skills and MCP list. Prompts the user did not type (task notifications, history summaries, Paseo's system notes, interruptions) are not counted.
- **Priority dots:** priorities are now filled dots (Urgent red, High amber, Medium blue), a hollow ring for Low and a dashed ring for none, on cards, list rows and the task editor.
- **Cache-hit bar** in Stats is thinner and coloured by value: green from 80%, amber from 50%, red below.
- **Open buttons** for a workspace use a square arrow instead of the tilted one (task editor, Agents cards and rows, Dispatch).
- **Credits** in Settings, General now list Project Groups, Harness Stats and Activity too.
- **Going back to 0.35:** a Workbench last left on Activity opens on Agents; the Activity setting and its index file are ignored.

## 0.35.1 - 2026-11-17

- **Session stats move to the top bar:** the two pills by the message box become one Stats button in each workspace's top bar, beside Remind me. It shows the open chat's total tokens and cache hit, and its popover holds everything: the chat's name, a picker when the workspace has several chats, the activity and usage readings as tiles, a cache-hit bar, and Open panel. The Stats panel uses the same tiles. The button follows the chat open in Morphise's sidebar view, else the workspace's first open chat.

## 0.35.0 - 2026-11-17

Every feature of the Paseo plugins Project Groups (topar12) and Harness Stats (kogekiplay), and Better Paseo's search inside conversations, rebuilt in Morphise (credits and licences in NOTICE.md).

- **Your groups** (sidebar view, Group by): sort projects into groups you name, shared by every app on the daemon. New group in the header; drag projects into, between and within groups and groups up and down (long press on a phone); a group's menu renames, moves or deletes it (its projects go to Ungrouped); a project's menu moves it, starts a workspace, copies its path or removes it. Projects with no workspace are listed too. In the chat list, each workspace's chats sit under its project's group.
- **Colours and icons:** 11 colours and 36 icons, or any emoji, for groups and projects, and a colour for workspaces, in Morphise's view.
- **Look on this device** (Display menu): text size, space between groups, indent, bold group names, folder icons; and a Spacious row height.
- **Remove project:** runs `paseo project delete` on the daemon after checking that daemon lists the project and after a confirm. It deletes the project and archives its workspaces; worktrees Paseo made go with their ignored files; the folder stays. It cannot be undone.
- **Session stats** for Claude Code and Codex chats, from their own logs: turns, steps, model and tool time, time to first token, speed, tokens and cache hit. Two pills by the message box, a Stats panel, Session in the Agents details pane, and an optional strip under the message box (off by default). On by default; Settings, Chat, Session stats.
- **Search conversations** on the Agents view (off by default, per device): words not in a card's fields are looked for in its chat's log, one message holding them all; matching cards show the excerpt. It never reads Paseo's timeline, so finished agents are not woken.
- **Fix:** in the chat list grouped by Last used, group headings showed a workspace name instead of Today, Yesterday and so on.
- **Going back to 0.34:** set Group by back to something other than Your groups and Row height to Compact or Comfortable first; 0.34 cannot read those two values and would treat the whole profile as invalid. The new groups and stats documents are left untouched and ignored.

## 0.34.3 - 2026-11-17

- **Priority flags:** every priority is now the same flag, told apart by its colour (Urgent red, High amber, Medium blue, Low gray), and a task with no priority shows a struck-out gray flag. They replace the signal bars of 0.34.2, on cards, in list rows and in the task editor, whose Priority label is a flag too.
- **A softer highlight on the open row:** in the sidebar view, the open chat's or workspace's highlight is 70% of the theme's second surface, so it no longer weighs more than the rows around it.

## 0.34.2 - 2026-11-17

- **Priority icons from one family:** every priority is now a set of signal bars, from empty bars for no priority through Low, Medium and High to full red bars for Urgent (which was a circle with "!"; no priority was a dash). Cards, list rows and the task editor all use them.

## 0.34.1 - 2026-11-17

- **A mark for "no priority":** tasks without a priority show a muted dash where the priority icon goes, on cards and in list rows, and "None" in the task editor has the same dash, so every row lines up.
- **Fix: long workspace names in Edit task.** A long name pushed the Workspace field and its open arrow past the dialog's edge; the name is now cut short with "…" and the arrow stays inside.
- Segmented controls are 1 px tighter on each side, so the five priority choices still fit on one line.

## 0.34.0 - 2026-11-17

- **Open a task's workspace from its editor:** an arrow beside the Workspace field in Edit task saves your edits, then opens that workspace. If the save fails (a due date it cannot read, say), the editor stays open with the error. It is hidden in a workspace's own Tasks panel, where that workspace is already open.
- **Cleaner chat lines in the sidebar view:** the line chats and sub-agents hang from now shows through the open chat's highlight instead of being hidden by it, and turns into the last row (or Show more) with a rounded corner.

## 0.33.2 - 2026-11-16

- **Fix: picture thumbnails in Paseo's macOS app.** The app loads only code signed by its own developer, so it refused sharp's native image library and every picture tile was sent as the full image ("sharp unavailable" in the daemon log). Morphise now also installs sharp's WebAssembly build (about 9 MB), which sharp loads on its own when the native one is refused; tiles get small WebP thumbnails again. Other daemons keep the native library.

## 0.33.1 - 2026-11-16

- **Remind me popover: even spacing.** Paseo's popover already pads its content; each part of the reminder popover added its own padding on top, so the header, note box, times and footer started at different edges. They now share one edge and sit evenly apart. The reminder picker in sidebar rows and the card editor looks the same as before.

## 0.33.0 - 2026-11-16

- **Tap a reminder in the sidebar view to open its task.** A row under Reminders opens Workbench, Tasks with that card's editor (on a phone the drawer closes first). A reminder on a chat this app lists also gets a chat button beside snooze and done. A reload, a host switch or going back does not open the editor again, and a card deleted meanwhile says "That task no longer exists". Opening a task this way leaves Tasks as Workbench's last view.
- **Fix: opening the Agents view made finished agents blink into Running.** Reading a card's plan made Paseo start each finished agent on screen again, so it showed as Running for a moment and its session was loaded for nothing. The plan is now read while an agent runs or asks a permission, and once more right after it stops; a finished card shows its plan only if it was seen working since the app loaded. Opening a finished agent's details pane still reads its history, so that agent can still blink once, until a Paseo update stops a history read from starting a closed agent.
- **Remind me popover, tidier:** the note box sits above the times, so a note typed first is saved with the reminder (a note typed after picking a time was lost); "Remind me" shows once; "Custom time…" opens with a chevron instead of a checkbox; the header lines up with the rows.

## 0.32.1 - 2026-11-15

- **Picture tiles show the whole picture.** Thumbnails and image-stack cards used to fill their frame and crop the rest, so a wide contact sheet or a tall screenshot showed only part of itself; they now fit the whole picture, with the frame's colour around it. Click a tile for the full-size viewer, as before.

## 0.32.0 - 2026-11-15

From a review of the whole codebase. Settings move to format version 3: a custom slash command named `task`, `bookmark` or `run` is renamed with `-custom` added, as `remind` already was. An older Morphise can't read version-3 settings, so going back below 0.32.0 breaks them until you update again.

- **Fix: chat reminder rows stopped when one of two open apps closed.** With desktop and phone (or two windows) open, closing one stopped due reminder rows from being written into chats until an app reconnected. They now keep coming while any app is open. A reminder set from a device whose clock runs far ahead no longer spins a timer on the daemon.
- **Pages: pictures only from the agent's own folder.** A page, its preview and its publish check now read local images only inside the working folder of the agent that made it, and refuse pipes and hard-linked files with one message that never says whether an outside path exists. Each agent created while Pages is on gets its own key for the page tools (the daemon keeps only a hash of it). Chats created before 0.32.0 keep working, but their previews skip local images and say so. Going back to 0.31.1 leaves agents created since without the page tools until you update again.
- **Fix: moving an item in a settings list could write another item's text into it.** The open editor now follows its item when you move one past it.
- **Run buttons: the confirm covers exactly what it showed**, ignores a second press within 0.4 s and expires after 5 s. It also asks first for a block with a line over 200 characters, a long run of any kind of space, or more than 40 lines. Paste and multi-character typing into a running command go through one filter with an 8,000-character limit, and a huge paste no longer fails. The run card and panel say "Can't reach the daemon, retrying" after three failed tries. A command run without a terminal now stops the background jobs it left when it exits. Command output sent to an agent can no longer close its own wrapper.
- **Agents board: one-press Allow sends the allow the agent marks as its main choice**, or Paseo's default when it marks none, instead of the first one listed; cards show what the agent waits on, and the buttons name the request.
- **Auto-archive checks each workspace again just before archiving it**, with one fresh read per sweep. Archiving a Paseo worktree deletes files git ignores there (a local `.env`); OVERVIEW now says so.
- **Merged steps:** a group with pictures now says so ("Thought 9 times and showed 2 images").
- **Messages: a reply queued while the agent works is sent only if the turn ends normally.** If it stops for permission, fails or runs too long, you see why it wasn't sent, without losing a reply you are typing.
- **Smaller fixes:** Update installs exactly the version the check showed; Show in Paseo matches terminals and workspaces by host as well as id; deleting a board column or label takes two presses; single-row Archive says when a workspace has local work; picture tiles load a thumbnail instead of the full file (up to 12 MB; BMP is no longer shown); Title settings save your last edit when you leave the tab; page frame sizes are cached within a limit; one owner for "which chat is this element in".

## 0.31.1 - 2026-11-15

- **Fix: pictures inside a merged steps row open again.** With Paseo's Collapse turns on, an image an agent made mid-turn showed inside the "N steps" row only as "Image", which could not be clicked, and the pictures appeared nowhere else. That row now opens like a Thought row to the thumbnails; click one for the full-size viewer.

## 0.31.0 - 2026-11-15

- **Show in Paseo: leave the id out to mean "your own".** An agent can now call `show_in_paseo` without `agentId` to open or draft into its own chat, and without `workspaceId` to open or pin its own workspace, so it no longer has to guess its ids from titles. Every answer after such a call ends with the id used, for example "(your own chat: 6f255b1e…)", and the daemon log shows it. Agents without a workspace (including older ones whose workspace was never recorded) are asked to give a `workspaceId`. Calls that name ids work exactly as before.

## 0.30.0 - 2026-11-15

- **Show in Paseo: agents can open things for you.** A new `show_in_paseo` agent tool brings a chat, terminal, workspace, the Workbench or Dispatch to the front of the Paseo window you used last; puts text in a chat's empty message box for you to read and send (never sent, never a slash command, never text with hidden characters); and pins or unpins a workspace. Only your own chats can use it, not sub-agents or background helpers, at most ten times a minute each, and every call is logged on the daemon. While you are typing in a window (on a phone, while its keyboard is up) it changes nothing there, so your keys never land in another chat, and a draft goes in only once its chat is on screen. On by default; Settings, Chat, "Show in Paseo" turns it off at once. Terminals and workspaces need Morphise's sidebar view selected in Paseo.
- **Commands: the Run button's hidden-character check is wider.** Run now also asks first for invisible tag characters, variation selectors, other format and C1 control characters, blank-looking letters and line separators, using the same rule as agent drafts.

## 0.29.1 - 2026-11-14

- **Run and Copy swap places on shell code blocks:** Run sits in the top-right corner and Paseo's Copy code just left of it. A risky command's "Run anyway?" covers Copy while it asks.

## 0.29.0 - 2026-11-14

- **Theme presets: JetBrains Dark and Cursor Dark**, from JetBrains' New UI Dark theme file and Cursor 3.24's bundled Cursor Dark.
- **Fix: VS Code Dark 2026 now matches VS Code.** Paseo paints its whole window with the theme's background, and the preset used VS Code's near-black editor colour there. It now uses the colour of VS Code's sidebar, chat view and title bar (#191a1b), as do the new presets with their IDE's panel colour. A theme already started from the old preset keeps its colours; pick the preset again to update it.

## 0.28.0 - 2026-11-14

- **Theme preset: VS Code Dark 2026.** Settings, Theme, Start from now offers VS Code's "2026 Dark": its editor, widget, border, blue accent, text and sidebar colours, read from VS Code 1.146. For matching code colours, pick GitHub Dark under Code colours (2026 Dark uses that set).
- **Fix: picking a theme preset updates the colour fields at once.** They kept showing the old colours until the page reloaded, so editing one could overwrite the preset with a stale value.

## 0.27.1 - 2026-11-13

- **Selection bar:** the greyed "Copy" label is gone; Text and Markdown each show the copy icon instead. With icons only, the two keep their own icons.

## 0.27.0 - 2026-11-13

- **Type into a command under its code block:** when a command asks for input (`read -p`, a password, a confirm prompt), click its output in the panel under the block, or the keyboard button, and type; Enter sends Return, Ctrl+C interrupts, Esc stops typing. Typed keys no longer have to go through the chat card, and they never reach the message box. A password the command hides stays hidden. The panel offers typing only while the command runs in a terminal; the daemon's live view now says whether it does. Tab now goes to the command (in the card too) instead of moving the page's focus, words from an input method or a dead key arrive whole, and typing carries on when Paseo redraws the block. Paseo's own shortcuts still come first, so on Windows and Linux keys such as Ctrl+W reach Paseo.

## 0.26.0 - 2026-11-13

- **A code block runs in the shell it names:** Run on a ```bash block uses bash, ```sh uses sh and ```zsh uses zsh, whatever your login shell is, so bash-only commands such as `read -p` no longer fail in zsh. Other blocks and `/run` keep your login shell, and Rerun uses the first run's shell. The daemon looks for the shell only in /opt/homebrew/bin, /usr/local/bin, /bin and /usr/bin (a newer Homebrew bash first), never on PATH, so a tool that ships its own `bash` into a user folder can't receive your commands; when it isn't installed, the card says so. Settings, Messages, Commands, "Shell for code blocks" can switch back to the login shell. Windows keeps PowerShell.

## 0.25.0 - 2026-11-13

- **A minimal output panel under the code block:** a status dot and time, then icon buttons for Stop, Copy, In chat and Close, each naming itself on hover. The chat's one-line card is quieter: a dot, the command, its status and one expand button.
- **New settings (Settings, Messages, Commands):** where Run shows output (under the code block, or only in the chat card), output lines under the block (10, 15, 25 or 40), panel buttons (icons, or icons and labels), and the chat card while the output is under the block (one line, or hidden in that window). Changes apply to panels already open.
- **Overview:** commands run in your login shell, so on most Macs a ```bash block with bash-only syntax (such as `read -p`) fails in zsh.

## 0.24.1 - 2026-11-13

- **A plainer run card:** a small status dot instead of the round badge, the output straight on the card instead of in a second box, a thin border instead of a shadow, and Copy, Rerun and Send as bare icons (their names show on hover). A button that is the next step keeps its words: Stop while running, Send to agent after a failure. The "can't see this" line is gone; "Sent to … at …" still shows once you send.

## 0.24.0 - 2026-11-13

- **Run output under the code block, as in Claude Desktop:** on desktop and web, pressing Run opens the command's live output under that code block, with its status and time, Stop, Copy, In chat (the card, to type into the command, rerun or send it) and Close. Text selected in it copies with its line breaks. The Run button is always shown, not only on hover. The run's card in the chat stays its record (Rerun, Send to agent, typing into it, and phones and other windows), shrunk to one line while the output shows under the block; Show here brings it back.
- **`/run` in a new chat:** Paseo hands a plugin's command no chat until the chat exists, so `/run` as a new chat's first message reaches the agent as a normal message. This is now said in Settings and the overview; use `/run` once the chat has replied, or a Run button.

## 0.23.0 - 2026-11-13

- **Run commands from a chat:** `/run` followed by a command runs it as you, in that chat's folder, on every platform. On desktop and web, a Run button beside Paseo's Copy code does the same for a reply's shell code blocks (on by default; Settings, Messages, Commands). Each run is a card in the chat with live output, Stop and typing into it (2FA codes, passwords), then the exit code, Copy, Rerun and Send to agent. Commands that need administrator rights, delete files, discard changes, force-push, run a script from the internet or contain hidden characters ask first, and the confirm covers only the text it showed. Commands run only when you press Run or send `/run`, always in the chat's own folder; archiving a chat stops its commands and deletes their output (kept a week, at most 100 MB). The runner is ported from Shell Yeah by Steve Castaneda (MIT); Shell Yeah can be installed beside Morphise.
- **Reminders in the sidebar fold and stay short:** the Reminders group lists its first 5 due reminders, then Show more (Settings, Sidebar, Reminders: 3, 5, 10 or 20). Every group heading now shows its fold chevron while open too.
- **Credits:** README, OVERVIEW and a new Credits section in Settings, General name the four MIT-licensed plugins Morphise ports code from (Chat Polish, Shell Yeah, Quote, Better Paseo); NOTICE.md also lists the licences of the packages Morphise installs or uses (pele, sharp with libvips, node-pty, the icon sets).

## 0.22.0 - 2026-11-13

- **Sidebar with several hosts:** another host's workspace rows now show their pull request, checks, services, uncommitted and unpushed work, and Morphise's Done and Unread marks. Filters, sorting and Next see those marks; opening an Unread workspace clears it on its own host. The bulk bar reads each workspace's own host: pinned, labels, Mark done skipping workspaces that need you, and the archive warning, which also counts workspaces whose details have not loaded yet. The label list covers every host. Chats grouped by workspace keep two hosts' workspaces apart, and chat rows name the right workspace. Another host's chat waiting for your permission shows as needing permission, and its parent chat counts its waiting sub-agents. (The Workbench's count and Agents view still cover the host Morphise runs on.)
- **Tasks stay on their host:** a task links a workspace or chat by its id alone, which names one on the host Morphise runs on. So Add task and Remind me are off on other hosts' rows (marked "Other host"), and their reminders are never matched to another host's workspace or chat. Task links now keep keys they do not know, so a later version can add the host to a link without this one refusing the task list. Versions up to 0.21.6 still refuse such links, so this version writes none.

## 0.21.6 - 2026-11-13

- **Row buttons line up with the title:** in two-line sidebar rows, the buttons (a reminder's snooze and done, a workspace's pin, archive and menu on hover) sit on the title line, where the time shows, instead of between the two lines.

## 0.21.5 - 2026-11-13

- **Clearer reminders in the sidebar:** each due reminder takes two lines, as workspace rows do: its title gets the row's width, and when it was due (with the reminder's note, if any) goes under it in amber. The alarm sits in the column of the status dots. Before, the title, the due time and both buttons shared one line, so titles were cut short and the time wrapped.

## 0.21.4 - 2026-11-13

- **Remind me works for chats whose agent stopped:** a workspace's header Remind me button said "no open chat" when the workspace's chat was closed (its agent process stopped, its tab still open). Closed chats now stay in Morphise's chat list, so that button, task titles, a task's linked chat and path shortening find them. Closing a chat still does not count as finishing it for automation rules.
- **Sidebar hover no longer sticks:** when the sidebar re-sorted under a resting pointer (a workspace starting work moves up), the row under it could keep its buttons and its hover card open after the pointer left. The sidebar now works out which row the pointer is over on every pointer move, so a moved row cannot stay hovered.

From a review of the whole codebase:

- **HTML pages:** pages agents draw with `html_render` can no longer fetch or post data, or load remote images, in the chat, in the daemon's page check or in a browser tab (a Content-Security-Policy that comes before anything of the page). Scripts, styles and fonts still load over https, as the tool promises. Morphise's title helper gets neither the HTML tools nor the task-list tools, and runs in its provider's strictest mode. The pages server's token file is readable only by you.
- **Settings:** the Advanced (JSON) tab no longer reverts a newer save made elsewhere; an edit made while a save is on its way no longer overwrites another app's save (it shows a conflict instead). Quick taps on sidebar filters and folds are no longer refused. "Code and diffs" can be set to 30 lines while terminal output shows all, and changing terminal output no longer changes the code limit. A failing Dispatch save no longer retries forever.
- **Sidebar:** with several hosts, row and bulk actions go to the workspace's own host.
- **Tasks:**
  - A double Enter or Enter then Add no longer adds a task twice; a different task typed while the first saves is no longer lost.
  - Cards that reach Done another way (a deleted column, a new Done column, added straight into Done) get the Done rules; changing the Done column keeps completion dates and leaves archived cards alone.
  - Ticking a checklist item, moving a column and snoozing a reminder give the same result when replayed after a save conflict.
  - On phones, a long press without a drag no longer stops the board scrolling. With rows by label, drag and drop lands cards where they are dropped.
  - "mon 5pm" on a Monday morning sets today's 5pm.
- **Workbench and Agents:** with "What needs you", Tasks opens for due reminders, overdue and due-today cards, not reminders later today. The phone lane falls back to a listed one when Archived is hidden. A reconnect no longer brings back an agent removed meanwhile.
- **Chat rows:** steps whose text repeats in another turn or agent are drawn unmerged instead of hiding a run; finished tool calls are no longer held back while another agent works; merged rows no longer go blank when their agent is no longer followed, and on phones a follow loop with four or more chats is gone; overlapping timeline loads no longer drop live steps; long outputs no longer slow each redraw. Turn recaps count every line of large edits and keep long paths apart.
- **Chat rows (web):** diagrams no longer go blank when the plugin unloads; Paseo's Copy code button stays after Redraw; the selection bar no longer fires a copy event on every scroll; quoted inline code with backticks keeps its text; several listeners and styles are released when the plugin stops.
- **Other:** auto-archive no longer treats a workspace of unknown kind as safe to archive; two clicks on Update no longer start two updates; a title job gives up after three minutes.

## 0.21.3 - 2026-11-13

- **The Workbench reopens on the view you used last:** Agents, Tasks or Bookmarks, per device, whether you picked it or a link opened it. Jumping to what needs you (Agents while an agent waits, Tasks when something is due) is now a choice, off by default: Settings, General, Workbench, "Open the Workbench on" (The view used last, or What needs you). "When something is due, open Tasks on" shows with What needs you. Links that ask for a view still open it.
- **No counts on the Workbench's tabs:** Agents, Tasks and Bookmarks show their names only, in tabs and in the side list (folded icons lose their dot too). The sidebar's Workbench item still says what is due and how many agents wait.

## 0.21.2 - 2026-11-13

- **No filter on by default:** Tasks opens on its open cards. When something is due, the Workbench still opens on Tasks, and no longer switches Filter to Today unless you choose so: Settings, General, Workbench, "When something is due, open Tasks on" (Open cards by default, or Today), per device. Links that ask for Today or Archived still show them.

## 0.21.1 - 2026-11-13

- **Full width:** the Workbench's lists use the whole width of the window: Agents and Tasks in list layout, Tasks' Today and Archived, and Bookmarks (they stopped at 820 to 1180 pt before).

## 0.21.0 - 2026-11-13

- **No saved views in Tasks:** the "All tasks" button (save, pick, update and delete named views) and the Command Center "Tasks view" items are gone. Filter and Display choices apply to the screen you are on. Views saved before stay in the task document, unused here, so older versions on other devices still read them.
- **Today and Archived are picked in Filter:** Filter opens with Show: Open cards, Today (with its count) or Archived. The other filters apply to open cards. While Today or Archived shows, a "Showing Today" or "Showing Archived" chip under the toolbar takes you back to the open cards, and the Filter button counts it. This replaces the Today and Archived buttons in the Workbench and the Board / Today / Archived tabs in a workspace's Tasks panel.
- **Display, Cards works in the list:** Compact shows each card as its title alone in a shorter row; Detailed adds its workspace, dates, checklist and labels, as before.

## 0.20.2 - 2026-11-12

- **Today and Archived live in Tasks:** they are no longer Workbench views of their own; Tasks has a Today toggle (reminders due, overdue cards and cards due today, with its count) and an Archived toggle in its toolbar, and pressing the one that is on goes back to the columns. The Workbench lists Agents, Tasks and Bookmarks; Tasks carries the count of what is due (amber while a reminder is due). The Workbench opens on Tasks with Today on when something is due and nothing waits on you, and links to the old Today and Archived views open Tasks with that toggle on.

## 0.20.1 - 2026-11-12

- **Workbench tabs:** the Workbench lists its views (Agents, Tasks, Today, Archived, Bookmarks) as tabs along the top, drawn like Paseo's chat tabs: a filled chip for the chosen one, a lighter fill on hover, the waiting count beside Agents. Settings, General, Workbench, Views switches this device to the list at the side instead; phones and narrow windows always use tabs.
- **Roomier list rows:** rows in the Agents and Tasks lists are a little taller, with more space between their title and details lines.

## 0.20.0 - 2026-11-12

- **Agents and Tasks are views of their own:** the Workbench lists Agents, Tasks, Today, Archived and Bookmarks; Launchpad and its two tabs are gone. The Workbench opens on Agents while something waits on you, else on Today when something is due, else on whichever of Agents and Tasks you opened last. Links to Launchpad, its tabs, the old Waiting view and the Inbox still land on the right view.
- **Waiting is part of Agents:** the Waiting view is gone; Agents lists what waits on you first and now does everything Waiting did:
  - a **Status** filter (Waiting, Running, Failed, To review, Done, with counts), in the list and on the board;
  - **Clear** a finished agent you have read (on its row while you hover, or in its details), or **Clear all** from the To review header: it moves to Done on this device until it finishes again. Agents you cleared in Waiting stay cleared;
  - **Bookmark answer** and a **Reply** box in an agent's details, besides answering a permission, the error and the last reply it already showed.
- **Agents carries the count:** its entry shows how many agents wait on you (amber while a permission waits). "Open Workbench: agents waiting on you" in the Command Center opens it. With "Show the Agents view" off, Agents is still listed while something waits on you, since it is where you answer it.
- **One rule for what waits on you:** the Workbench count and Agents agree. An agent waits on you when it asks permission, failed, or finished and you have not cleared it, in a workspace that is listed; one in a workspace being archived, in the background or internal reads as Done in Agents, as the count leaves it out. With sub-agents hidden, a sub-agent that waits on you still gets its own row, so it can be answered or cleared there (running and done ones fold into their parent as before). A parent that finished unread stays in To review while a sub-agent still works.
- **Clear all** sits on the To review header in both the list and the board, and above the To review lane on phones. A cleared agent reads as Done everywhere (icon, details), and clearing never forgets agents you cleared earlier.
- An agent's details show a plan request as formatted text, "1 of N requests" when several wait, and say so when a failed agent gave no error.
- The Waiting view's Display menu (workspace and request lines) is gone; the card fields in Agents' settings choose what a row shows.
- **List or board, set in Settings:** Settings, General, Workbench picks how Agents and Tasks show their items on this device (list or board); the switches are gone from their toolbars.
- **Agent rows show what cards show:** under each agent's title, the list shows its project (with its tile), workspace, branch and Git status, folder, labels and sub-agents, and the thinking level beside the model, by the same card fields as the board.
- **Drag and drop in the Tasks list:** drag a card's row to another place or another column's section, as on the board (a long press first on phones). A gap shows where it lands; dropping on a folded section adds it at the end.
- **Reminders for new tasks:** the New task editor has a Reminder field: In 1 hour, Tomorrow 9:00, Monday 9:00, or a time you type (45m, 3pm, tomorrow 9am). Existing cards keep their reminder picker.
- **A shorter sidebar Display menu:** Group by, Sort by, Rows and Chats under workspaces as choices you see at once, Show background workspaces, and "All sidebar settings" for the rest (it opens on the layout in use, as an "Edit layout" action now does too) (row height, how many per group, sub-agents, the details rows show, auto-archive), which live in Settings, Sidebar.

## 0.19.10 - 2026-11-12

- **Launchpad:** the Workbench view holding Tasks and Agents is now called Launchpad, with a rocket icon. Links that opened it before still do.
- **Column colours in the list:** an empty column or status keeps its own colour dot or icon in the list; only its name is muted. Before, empty ones turned grey, so the colours set under Customise board seemed lost.

## 0.19.9 - 2026-11-12

- **Lists that read at a glance:** the Agents and Tasks lists share one design. Each status or column is a box with a tinted header (its icon or colour dot, name and a count chip, and + for task columns), rows have hairline dividers, and the list stops at 1180 pt wide and centres, so a row's facts stay near its title on wide windows.
- **One line per row:** the title and its detail sit on one line: what the agent asks, works on or failed on, or a card's workspace, due date, reminder and checklist. The facts at the right are quiet text: plan, context, PR, model and time for agents, labels for cards. Phones keep two lines.
- **Status icons:** waiting on you is a hand (amber), to review a dot in a circle (green), running a spinner circle (Paseo's blue), failed a crossed circle (red), done a check circle (grey); section headers use the same icons.
- **Actions on hover:** Stop, Archive, Open and More float over a row's facts while you hover or move to it with the keyboard, instead of repeating on every row; Allow and Deny always show beside them, and phones show the actions in the row. Right-click and long press still open the menu. A clicked card or row no longer keeps its buttons showing after the pointer leaves.
- **Overview icon:** binoculars.

## 0.19.8 - 2026-11-12

- **Overview, not Board:** the Workbench view that holds Tasks and Agents is now called Overview, with its own icon, since each of its tabs has a List / Board switch of its own. Links that opened Board still open it.
- **Tasks as a list:** the Tasks tab has the same List / Board switch as Agents, remembered on each device (Board until you pick List). The list shows each column as a section with its dot, name, count and an add button, then one row per card: priority, title, labels, workspace, due date, reminder and checklist. A press opens the card; the check moves it to the done column. Filters, order, rows and saved views apply as on the board; empty columns start folded.
- **Every status in the agents list:** Waiting, To review and Running show even when no agent is in them, as folded headers at 0, so the list always reads the same. The setting is now "Show groups with no agents" (on by default); off, empty sections are left out as before.
- **Last updated filter:** the Agents tab can show only agents updated in the last hour, 6, 12 or 24 hours, in the list and on the board. Agents that run or wait now always show, including a parent whose sub-agent is working. When nothing matches, the list says so above its empty sections.
- The Agents settings section for lanes and the list is now called "List and lanes".

## 0.19.7 - 2026-11-12

- **Agents as a list, grouped by status:** the Agents tab now opens as a list, the way agent overviews such as Claude Code's and GitHub's show many agents. Sections run Waiting, To review, Running, Done and Archived, so what needs you is on top; sections with no agents are left out, Archived starts folded, and Done and Archived show 8 rows with "Show more". Each row has a status dot, the title, one line saying what the agent asks, why it failed or the step it is on, then its context, plan, PR, model and time, and its buttons (Allow, Deny, Stop, Archive, Open, More) always visible; on phones the row keeps Allow, Deny and More, so the title has room. J and K scroll the row they move to into view. A List / Board switch at the top keeps the lanes one press away; each device remembers its pick.
- **Readable titles:** when a workspace's title reads as a phrase and the workspace holds only that agent (not a sub-agent), it leads, with the agent's first prompt as a muted line under it; agents that share a workspace keep their own titles, so no two rows read the same. Links in titles show short, as their host and last path part: `acme.slack.com/…/p1794`, with any login in the link left out.
- **Lanes:** Done no longer starts folded, so finished agents show beside Running. A folded lane is a short header with its name and count, not a tall strip; press any lane's header to fold or open it.
- **Cards:** the context share is a "30% context" pill instead of a small ring that could be cut off. Buttons float at the card's top-right corner on hover or keyboard focus (not while its details are open, so they do not cover the title), so cards have no empty band at the bottom; Allow and Deny always show, and phones keep the buttons in a row.
- **Running is blue:** a running agent's dot is Paseo's own running blue (lighter on dark themes, deeper on light ones) everywhere Morphise draws a status, instead of white or grey. Light themes given as `rgb()` get the deeper blue too.
- **A failed agent's reason** skips blank lines at the start of its error, in the list and in Waiting.
- **Workbench choices on this device** (the list of views folded to icons, the Board tab, List or Board) are saved once per change and then follow the stored value, so two open Workbench screens no longer save over each other, and a save that fails is not retried in a loop.

## 0.19.6 - 2026-11-12

- **Plan updates sit where the work happened:** with the steps card in the chat, every plan update gathered in one stack under the turn's merged "Thought 66 times…" row, because the merge passed over them and ran on across the whole turn. Each update now ends the merged run, so the chat reads in order: the work, "Planned · 3 steps", the next work, "Working on · Building alert", and so on, each where it happened. Hidden rows are still passed over as before.

## 0.19.5 - 2026-11-12

- **Plan updates read as progress:** each time the agent updates its plan, the chat shows one row saying what that update did, instead of another identical "Plan 0/4": "Planned · 4 steps", "Working on · Diagnosing the missed store", "Finished · Writing the plan", then "Plan done", each with its count. Every row opens to the plan as it stood then; the newest follows "Start folded".
- **No progress line in the chat:** the long line under the plan row is gone; the count says the same. The sidebar's card keeps its progress bar.

## 0.19.4 - 2026-11-12

- **The plan in the chat looks like the steps around it:** instead of a bordered card, it is one row like "Thought 11 times": a list icon, "Plan" (or "Plan done" with a green check), its count ("1/4"), and a chevron that folds and opens it. The steps hang under a thin rule. Finished steps are quiet with a small check, not struck through; the step in progress is bold with an accent dot; open steps have a hollow circle. A thin progress line shows while the plan runs, when Progress is on. The plan keeps this shape when it finishes, and earlier plan updates are the same row, folded, opening to the plan as it stood then. The sidebar's card is unchanged.

## 0.19.3 - 2026-11-12

- **The steps card in the chat shows the whole plan:** it spans the reply's full width (it stopped at 720 pt), lists every step, finished ones too, without a scroll limit, and keeps its list when all steps are done ("All 4 done" now opens to the four steps). Its header folds and unfolds the list, with a chevron that shows which. The sidebar's card keeps its step limit and "hide finished" choice.

## 0.19.2 - 2026-11-12

- **Board holds tasks and agents:** the Workbench's Board has two small tabs at its top, Tasks and Agents, in place of a separate Agents view. It remembers the last tab on each device. Board is listed first, and the Workbench list has no group headings: Board, Waiting, Today, Archived, Bookmarks.
- **Agent lanes fit the window:** open lanes share the width (240 pt up to the Lane width setting, now a maximum of 300, 420 or 520 pt), so the board scrolls sideways only when they cannot fit. An empty lane, and Done and Archived until you open them, fold to a narrow strip with the lane's name and count; when nothing else is open, Done opens by itself.
- **Quieter agent cards:** the title comes first, with one line under it for the project, workspace, model and time. The model is said once and short ("Opus 5.5 high", not "claude · claude-opus-5-5 · high"). The folder shows only when it differs from the project and workspace (and is off in the Standard preset). The context ring shows only while the agent works, as "44%", with a tooltip. A dot marks only a waiting permission or a failure. A card's buttons show on hover on desktop, and always on phones and tablets.
- **No green ring after a click in the Workbench:** its buttons show a quiet outline for the keyboard instead of Paseo's focus ring; text fields keep Paseo's.

## 0.19.1 - 2026-11-12

- **Switch hints no longer read like the switch's state:** "Show the Agents view" said "Off, the Workbench lists no Agents view…" even while on. Seven settings hints now say what the switch does, with "When this is off, …" for the other case (Agents view, sub-agents, minimal phone cards, Morphise's chat rows, wrapping in rows and previews, failed calls).

## 0.19.0 - 2026-11-12

Better Paseo's options and board, rebuilt in Morphise (credit in NOTICE.md). Everything Morphise already drew looks the same until you change a setting, and Paseo still draws prompts and replies with their Fork and Copy.

- **Agents view in the Workbench:** every agent on this host in lanes (Waiting, Running, To review, Done, Archived).
  - Cards show the fields you pick: provider, model, thinking, project, workspace, branch, Git status, folder, path, labels, PR, timer, context ring, plan and sub-agents, with Minimal, Standard and Full presets and a label limit.
  - Actions: Open, Archive, Allow and Deny, and Stop and Rename through Paseo's command line (Paseo's plugin SDK has neither). Unarchive and Mark as read are not offered: Paseo gives plugins no way to do them.
  - Filters by agent, label, project and workspace, search, nine sort orders, keys (J/K, H/L, Enter, /, Esc), a details pane, a done window, lane width, sub-agents, the Archived lane and minimal phone cards. Settings: Settings → Agents.
- **Generate a title:** in an agent's details, a short background agent reads the chat's start and writes a title, then the agent is renamed. Choose its provider, model and instructions under Settings → Agents. It uses tokens and runs only when you ask.
- **Turn details:** an opened recap shows the model, thinking level, time, tokens in (and cached), tokens out and cost, as Paseo reported them when the turn ended.
- **More look options:** exact text sizes (9–20 px) and code sizes (10–22 px) for Morphise's rows; accent presets Zinc, Midnight, Claude, Ghostty and Black; the system font for prompts and replies; a reading style for replies (Document, Compact, Terminal), made with CSS only.
- **Hover previews** (desktop and web, off by default): rest on a folded tool or thought row to read its content in a floating preview; delay, wrap, line numbers and shading are yours to set. Escape, scrolling or moving away closes it.
- **Tables** (desktop and web, off by default): a copy button copies a table as Markdown; double-click a cell or drag across cells (Cmd or Ctrl adds more), then Copy or Add to chat.
- **Phone-width previews:** a Desktop / Phone switch above every settings preview.
- **Safer settings:** a chat option this version cannot read (from a newer or older Morphise, or a hand edit) now falls back to its default on its own, and options it does not know are kept, so the rest of your settings still apply.
- **Not possible:** inline code colour on phones. Paseo draws replies there and plugins cannot restyle them.

## 0.18.2 - 2026-11-12

- **The steps card gets a plan to show:** Claude Code lists its task-list tools only by name (the model has to load them first), and agents never loaded them unasked, so no chat ever had a plan. While the steps card is on, each new Claude chat is now asked to keep a task list with them; Paseo adds this to Claude Code's own instructions, it does not replace them. It applies to chats started after the update; turn the steps card off to start chats without it.

## 0.18.1 - 2026-11-12

- **The turn recap says what happened:** "Changed 7 files +466 −24 · 1 command failed", opening to an Edited row per file and a Ran row per failed command, drawn like the merged steps above it. It no longer repeats the turn's duration (Paseo's footer shows "Worked for …") or counts calls. A turn that changed no file and had no failed command gets no recap, and recaps like that already in a chat draw nothing, so there is no row left that cannot open.
- **No green box around a clicked row:** Paseo's desktop app rings a focused button after a click, which boxed in the whole recap or step row. Morphise's rows show their soft hover fill when focused instead.

## 0.18.0 - 2026-11-12

- **Drag and drop on the board:** drag a card to another column, or to a new place in its own column. A lifted copy follows the pointer, a gap opens where the card will land, and the board (or a long column) scrolls when the card is held near its edge. On a phone, a long press picks the card up. The arrow buttons on cards are gone; screen readers still move a card a column at a time. With an order other than Manual, a drop changes only the card's column.
- **One toolbar row on the board:** the add field and the All tasks, Filter, Display and Customise buttons share one row in one bordered style. Enter (Return on a phone) adds the card, so there is no greyed-out Add button; the line under the field says what Enter will add. Cards with no details no longer keep an empty line at the bottom.
- **The turn recap lines up with the rows around it:** it is drawn with the same row as merged steps (icon column, text size, hover, chevron, spacing), so "Worked 38m 34s" sits in line with "Thought 2 times" and Paseo's own rows instead of smaller and offset.

## 0.17.2 - 2026-11-12

- **Turn recap in the new style:** one quiet line like the rows around it ("Worked 38m 34s · 1 file +40 · 25 calls"), without a filled bar, that opens to the files changed and any failed commands. The Chat tab's preview shows it when the recap is on.
- **"Plugin timeline item unavailable" after a turn:** the recap's renderer was registered with the chat rows, which re-register whenever the Chat settings change, so for a moment (or after a failure there) a recap had nothing to draw it. It is now registered once and follows the settings by itself.
- **Tooltips no longer stay on screen:** a tooltip closes as soon as the pointer is off its button or the button is gone (a card's hover-only Move button left its tooltip behind), and on scroll.

## 0.17.1 - 2026-11-12

- **Settings previews look right:** every preview sits inside its card with the same padding as the Chat tab's, so no note or sample touches the card's edge. The steps card preview has its own Preview section on the General tab and is drawn on a sample chat line, not as a card inside the settings card.

## 0.17.0 - 2026-11-12

- **Previews on every tab that changes a look:** Messages (a sample chat with a long prompt, a reply using every rich-text element and a diagram, an image-only reply and the selection bar), Look (a sample window in your theme with its window style, reply width, working indicator, icons and code colours), Pages (a sample page at your height limit) and General (the steps card with sample steps). Chat's preview now follows "Merge only runs of at least". Each is drawn by the same parts the real feature uses, and changes as you pick.
- **More options:**
  - Chat: merge only runs of at least 2, 3 or 5 steps; line numbers in diffs; a folded thought shows its first line.
  - Messages: selection bar buttons as icons and labels or icons only; the bar above or below the selection; a side chat model of your own (or the chat's); square or rounded thumbnails.
  - Look (with Restyle Paseo on): reply width (Paseo's, narrow, wide, full; overrides Paseo's own content width while chosen); the floating window's corner radius and gap; the working indicator's colour.
  - Pages: a height limit (none by default, 800 or 500 px), past which pages scroll inside their frame.
  - Workbench: a Display menu in Waiting to show or hide each card's workspace line and request or error line.
  Every default keeps 0.16 as it was.
- **Workbench cards keep their size on hover:** Clear and Open sit over the end of the first line instead of replacing the time.
- **Filters pick several at once, visibly:** checkbox items in Morphise's menus (the sidebar's Filter, Display and label menus) show an empty or ticked box. Statuses add up: picking another status after "Needs me" keeps permission and failed and adds it.
- **Tooltips:** every icon-only button (the sidebar header, the Workbench, the board, row buttons) and the folded Workbench rail show what they do on hover, drawn like Paseo's own tooltips (above the button, at once), from the same words screen readers read; each also carries a `data-tooltip` attribute. A tooltip leaves with its button, and touch screens show none.
- **Workbench, Waiting:** no status headings and no grouping button. Cards always group by status, each card's icon says its status, and every card shows its workspace and its request or error the same way in every filter.

## 0.16.0 - 2026-11-12

Every feature of Chat Polish (lthieu96/chat-polish) and Quote (keefeere/quote), ported with their MIT notices (NOTICE.md), except Chat Polish's writes to Paseo's own settings (fonts, sizes, theme picker) and its loading of Paseo's internal image viewer. Prompts and replies stay Paseo's own, with Fork and Copy. Restyling Paseo, downloads, thumbnails, diagrams by Pele and HTML pages are off until you turn them on. On by default: the new chat rows' look once you choose Morphise's rows (Chat, Tool calls), the selection bar (turn it off under Messages), and ⌥⌘↑ / ⌥⌘↓ to jump between prompts.

- **Chat rows in Morphise's design.** Tool calls, plans, thinking, to-do updates and notices as single rows with a verb (Running, Ran, Edited), the command or file and a short detail; the steps between two replies merged into one row that opens to each step; code colours for commands, diffs and JSON (pick a palette under Look). Every 0.15 chat option still applies (folding, long output, paths, labels, accent, strength, sizes, MCP cards, Details, Show in Finder, pictures). New: merged steps, icons per row type, and whether failed calls start open (Chat, Steps).
- **Selection bar (Messages tab):** select text in a chat on desktop or web to Quote it into that chat's message box, Reply to it in place (Enter sends, Ctrl or Cmd+Enter adds to the message box, Esc cancels), ask a Side chat (a sub-agent with the same model, in a side panel, that can open as a tab), Copy it as text or Markdown, or Bookmark it to the Workbench.
- **Pictures and diagrams (Messages tab):** thumbnails for replies that are only images (made on the daemon), image stacks that spread into a row with a viewer, mermaid diagrams by Paseo's mermaid or Pele, and three or four styles each for quotes, tables, code, inline code, headings, lists, callouts and rules.
- **Restyle Paseo (Look tab, experimental):** Morphise's design for Paseo's own items, a flat or floating window, seven working indicators in three sizes, Untitled UI or Hugeicons icons, a provider rail in the model picker, a context card with a Compact button, hover cards that glide, and the theme's sidebar colour.
- **⌥⌘↑ / ⌥⌘↓** jump to the previous or next prompt in the open chat, also through prompts Paseo has not drawn yet (and the Command Center's prompt items). Not while you type in Paseo's code editor.
- **HTML pages (Pages tab, experimental):** agents created while it is on can draw interactive pages in the chat; an optional headless browser (Download and Remove there) checks each page's layout.
- **Themes:** Mariana, Ivory, Parchment and Dusk as starting points, contrast warnings, and an optional sidebar colour.
- **Update available:** Settings, General checks for a newer Morphise and installs it.
- **Workbench cards:** a status icon, a lighter title, the request or error on the second line (not "Finished" again under the "Finished" heading), the workspace with its project colour, and Clear and Open on hover.
- **Settings save when you leave too:** a change made just before leaving a settings tab is saved instead of lost.
- **The steps card now shows for Claude chats.** Claude Code gives its task-list tools (the plan the card draws) only to older models, so on Opus 5.5 and Fable agents never made a plan and the card never appeared. While the steps card is on, Morphise launches Claude agents with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`. It applies to chats opened or resumed after the update; a value you set yourself wins. The tools take some of the agent's context; turn the steps card off to launch agents without them.
- **A workspace belongs to one task.** Linking a workspace that another task already has (any task not archived, Done ones too) is refused with that task's name; the card editor's workspace list shows which task has each one, the sidebar's "Add task" says "Has a task", and the board's Attach panel names the task. A chat's own task (from `/task` or a chat reminder) keeps its chat and leaves the workspace to the task that has it, and a workspace reminder goes on the workspace's task (reopening it if it was Done, so the reminder can ring). Archiving a task frees its workspace. Tasks that already shared a workspace before this release are left as they are.
- **Board cards:** a long workspace name (or any other detail under the title) is cut to one line with "…" instead of running past the card.
- **Workspace rows:** the Pin button comes before Archive, and the ⋮ menu no longer repeats them (Pin stays in the menu when its row button is turned off in Settings, Sidebar).
- **A chat's only sub-agent** can stay unlisted under its chat (Settings, Sidebar, Chats, or the Display menu); the chat row stands for it, shows its running work, and holds the highlight while it is open. Listed when unset.

Rolling back to 0.15.0: `paseo plugin update morphise --ref v0.15.0`. With any new option set (Chat, Messages, Pages, Look, the sub-agent choice or a theme sidebar colour), 0.15.0 reports the profile as invalid and keeps the data; set them back first. Agents created while HTML pages was on keep its tool in their settings.

## 0.15.0 - 2026-11-12

Every chat feature from four published chat plugins (Beautiful Chat, Refined Chat, Chat Polish, Better Paseo) that Paseo's plugin API supports, rebuilt for Morphise. Prompts and replies are never redrawn, so Paseo's Fork and Copy always stay. The full list, with what was left out and why, is in `docs/2026-11-12-1100_chat-features-all_plan.md`.

- **A new look for chat rows:** one design for every row Morphise draws (an icon, a label, what it acted on, quiet facts on the right), close together instead of boxed and spaced. "Lines" are quiet; "Cards" sit on a soft fill.
- **Tool calls:**
  - MCP and other tools are drawn too ("Search code · acme-codebase"), with their input and result.
  - An icon per program (git, npm, docker, curl, rg and more) and coloured commands.
  - File paths from the workspace folder, or in full. Icon and label, icon only, or label only.
  - Commands say how many lines they printed, or "no output"; a failed edit says "Not applied".
  - Diffs mark the words that changed. Long lines wrap, or scroll sideways.
  - Separate limits for terminal output and for code and diffs.
  - Pictures the agent reads are shown (read on the daemon, up to 3 MB).
  - Details opens the whole output, or the file, in a Details tab; Open file reads it from disk; Show in Finder (or the folder) on desktop.
- **Folding:** a rule for rows in general, plus kinds that are always folded or always open, and short details kept open.
- **Thinking:** folded or always open, split into its steps, with its heading while it thinks and how long it took.
- **Notices:** errors, Paseo's notices and context compaction as rows.
- **Look:** code size apart from text size, strength until hovered, an accent colour (theme, jade, violet, amber, rose or your own).
- **Turn recap** (opt-in): after each turn, one row with how long it took, files changed and commands that failed. Added by the daemon, so every app sees it.
- **Master switch** to leave every row to Paseo; Command Center items to switch tool call style, thinking and the master switch, and (web) to go to the previous or next prompt.
- **Experimental (web):** reply text size and line spacing, bold colour, dashed links, long prompts cut to a few lines until hovered, chat fonts. These style Paseo's own messages through its page structure and may break with a Paseo update.
- **Theme presets** in Settings, Look: Midnight, Forest, Dusk, Paper.
- **Finished, unread** is green instead of blue (sidebar, filters, settings and the Workbench).
- **Sidebar:** a workspace with a single chat can leave it unlisted (Settings, Sidebar, Chats, or the Display menu); the workspace row stands for it.
- **Settings save on their own:** there is no Save button. A change saves a moment after you stop, once it has no problems, and applies on every connected app; a field you are typing in keeps its focus. If a save fails, the error shows with a Discard button. On the Advanced tab, valid JSON saves the same way, and "Load the starter profile" and "Clear every customisation" ask for a second press.

Rolling back to 0.14.0: `paseo plugin update morphise --ref v0.14.0`. With any new Chat option, the "always open" thinking choice, or the sidebar's single-chat choice set, 0.14.0 reports the profile as invalid and keeps the data; set them back first.

## 0.14.0 - 2026-11-12

- **Tool call cards** (Settings, Chat, Tool calls, "Cards"): each tool call as a card that says what it did and on what.
  - The header carries the facts: lines added and removed for edits, the exit code of a failed command, matches, files and time for searches, the HTTP code and time for fetches.
  - Edits open as a coloured diff with line numbers. Long output shows its first and last lines with "Show all". Every card has Copy.
  - Open while running and folded when done (or always folded, or always open). A failed call always opens; your own open or fold wins.
  - "One line each" draws the same details behind a single line.
  - Plans, sub-agent tasks and unknown tools keep Paseo's rows.
- **Thinking card:** open while the model thinks, folded to its opening line when done, with a word count.
- **Look** of Morphise's rows: text size, spacing, and the time on each card.
- **Phones:** keep the chat as Paseo draws it on iOS and Android, if you prefer.
- **A live preview** at the top of the Chat tab, drawn with your current choices. "Hide when finished" and "Hidden rows" are now one row of chips each.
- **Prompts and replies are never redrawn,** so Paseo's Fork and Copy always stay on them.
- **Copy this chat's last turn as Markdown** from the Command Center: the prompt, the replies, and one line per tool call.
- **Dispatch:** one card like Paseo's message box. The prompts sit inside it, with a toolbar at its foot for project, model, mode, worktree or folder, and Start.

Rolling back to 0.13.0: `paseo plugin update morphise --ref v0.13.0`. With "Cards", or any new Chat option (open or folded, output lines, text size, spacing, time, phones) changed, 0.13.0 reports the profile as invalid and keeps the data; set them back first.

## 0.13.0 - 2026-11-12

- **New Chat settings tab:** how chat rows are drawn, all through Paseo's timeline API, so it works on phones too and survives Paseo updates. Paseo's own rows stay the default.
  - **Tool calls:** Paseo's rows, or one line each (what ran, on what, and whether it worked) that opens to show the output, diff or error.
  - **Hide finished tool calls** by kind: commands, file reads, edits, searches, web fetches, sub-agent tasks, other tools. Running and failed calls always show.
  - **Thinking:** in full, folded to one line that opens on press, or hidden.
  - **Hidden rows** (moved here from Commands): hide whole kinds of rows in every chat.
  - Ideas from four published chat plugins (Beautiful Chat, Better Paseo, Chat Polish, Refined Chat). Morphise rebuilt only the ones Paseo's plugin API supports, not the ones that restyle Paseo's own components through internal test ids.
- **New General settings tab:** the Steps card settings moved here from Sidebar, since the card can sit in the chat or the sidebar.
- **Dispatch:**
  - A new icon (two cards with a plus) in the Workspaces bar and the Command Center.
  - Prompts come first, then one row of choices (project, model, mode, worktree or folder).
  - A bar pinned at the bottom always shows what will start, the ⌘↵ hint and Start; after a run it says how many started and failed, with "Retry N failed".
  - The first prompt has the cursor when Dispatch opens.
- **Steps card hint** in settings says whether the card is in the chat or the sidebar.
- One owner for every chat row Morphise changes, so two rules never compete for the same row.

Rolling back to 0.12.0: `paseo plugin update morphise --ref v0.12.0`. With any Chat tool-call or thinking option changed, 0.12.0 reports the profile as invalid and keeps the data; set them back to the defaults first.

## 0.12.0 - 2026-11-12

- **Steps card in the chat** (now the default): each plan update an agent posts is drawn as Morphise's card, right in the chat. The newest one is live (steps, progress, "All done"); older updates shrink to one line, so the chat is not filled with old cards. The card's other options still apply. Choose "Bottom of the sidebar" or "Top of the sidebar" under Settings, Sidebar, Steps card, Where, to keep it in the sidebar instead.
- **Workbench rail:** slightly narrower, and it folds to icons (the button at its foot); a view with something waiting shows a dot. Folding is remembered on each device.
- **"Waiting"** replaces "Waiting on you".
- **Today** has a calendar-and-clock icon instead of the sun.
- **Project tiles** are always a colour, from 16 hues instead of 8 (the slate gray is gone). Most projects get a new colour once.
- One live plan feed per chat is shared by every card that shows it, so a chat's history is read once.

Rolling back to 0.11.1: `paseo plugin update morphise --ref v0.11.1`. The steps card goes back to the sidebar. If "In the chat" was chosen explicitly, 0.11.1 reports the profile as invalid and keeps the data; choose a sidebar position first.

## 0.11.1 - 2026-11-12

- **Done is gray again**, as it was before 0.8 (the theme's muted colour, drawn faint in the sidebar). 0.11.0 brought back 0.9's faint green instead. The filter menu and the settings Status order list use the same gray.
- **Workbench icon:** a dashboard of panels instead of a hammer.

## 0.11.0 - 2026-11-12

- **Workbench** replaces the separate Tasks and Inbox rows and screens: one row in Paseo's sidebar header, one screen.
  - A list of views on the left (tabs on a phone): Waiting on you, Today, Board, Archived, Bookmarks, each with its count.
  - It opens on what needs you first: waiting chats, then due reminders, then the board.
  - The sidebar row shows how many chats wait on you (amber while one needs permission) and how many reminders are due.
  - Links and Command Center items from earlier versions open the Workbench on the view they used to show.
- **Dispatch, redesigned:**
  - Open it from the rocket in the Workspaces bar (it left Paseo's sidebar header) or the Command Center.
  - One row of choices for every new agent: project, model (every model your providers offer, not only the ones your chats use), mode, and its own worktree or the project folder. They are remembered on each device.
  - Numbered prompts. Paste a list and split it into one prompt per item. ⌘↵ starts them all.
  - Each prompt then shows Starting, Started (with Open) or Failed (with its error and Retry). A failure no longer stops the rest.
- **Steps card options** (Settings, Sidebar, Steps card): when it shows, how long "All done" stays, top or bottom of the sidebar, the open chat or every chat in the open workspace (up to 3), how many steps, hiding finished steps, starting folded, and the progress bar.
- **Settings, Sidebar** now has every sidebar option, in sections: Rows, Chats (including turning chats off), Steps card and Auto-archive. Before, options added since 0.7 were only in the sidebar's Display menu.
- **Running chats:** when a running chat is listed under its workspace, only the chat's dot pulses, not the workspace's. The same goes for a sub-agent under its chat.
- **Icons keep their size:** a long branch name squeezed the branch icon to half its width in some rows. Every icon now keeps its size.
- **Removed the "Remind me" pill** from the message box. Set reminders with the alarm button in the workspace header, /remind, or the sidebar.
- **Done** is the faint grey-green again, as in 0.9.0 (gray from 0.11.1).
- **Settings text boxes** (Extra CSS, preset metadata, prompts) line up with the other rows.

Rolling back to 0.10.0: `paseo plugin update morphise --ref v0.10.0`.
- **Settings that 0.10.0 cannot read:** the Steps card options (when, after the last step, whose plan, where, steps listed, hide finished, start folded, progress bar). With any of them changed, 0.10.0 reports the profile as invalid and keeps the data. Set them back to their defaults first.

## 0.10.0 - 2026-11-12

- **Inbox, redesigned:**
  - Wide screens show the list and the selected item side by side. On a phone, tapping an item opens it, with a back button.
  - Each row shows a one-line preview: the command or file a permission is for, the error, or that it finished.
  - Filter by status (with counts), search chats and workspaces, and group by status or by workspace. Grouping is remembered on each device.
  - **Permissions:** read the request (the command, file, diff or plan) and answer with Allow and Deny, or the agent's own buttons such as "Implement". Questions open the chat, because they need a typed answer.
  - **Failed and finished chats:** the error and the chat's last answer, a reply box that sends straight to the chat, and Bookmark answer.
  - **Clear** a finished item, or all finished items at once. It leaves the Inbox and its count until the chat finishes again. Paseo's own unread dot stays until you open the chat, since plugins cannot clear it.
  - When you answer or clear the selected item, the next one is selected.
- **Bookmarks tab:** search, Copy, and answers drawn as Markdown.
- **Done colour:** a darker green, and one colour rule for every place a status is drawn. The settings Status order list now matches the sidebar (it showed "Finished, unread" amber and "Running" in the accent colour).

Rolling back to 0.9.0: `paseo plugin update morphise --ref v0.9.0`. Nothing new is saved that 0.9.0 cannot read: the Inbox keeps its grouping and cleared items in a separate per-device document that 0.9.0 ignores.

## 0.9.0 - 2026-11-12

- **Steps card:**
  - The open chat's plan (its to-do list) sits at the foot of the sidebar: done, in progress (pulsing), to do, with a progress bar.
  - It appears while the plan has unfinished steps, says "All done" for a moment when it finishes, then hides. × hides it until the plan changes.
  - Turn it off under Display, Show.
- **Inbox** (a new row in Paseo's sidebar header, with a count):
  - Every chat and sub-agent waiting on you, across workspaces: waiting for permission, failed, or finished but not seen yet.
  - Answering or opening one clears it, as Paseo already does. It uses Paseo's own status rule, so every device agrees.
- **Sub-agents:** a parent chat shows how many of its sub-agents are waiting on you. Paseo itself already tells a parent agent when a sub-agent it started finishes, fails or needs permission, so Morphise does not send a second message.
- **Bookmarks:**
  - Type /bookmark (with an optional note), or use the Command Center, to keep a chat's last answer.
  - Find them in the Inbox's Bookmarks tab, with the excerpt, their chat, Open and Remove.
  - They are shared by every app on the host.
- **Checks panel** (a workspace tab): the pull request's state, review, merge conflicts and every check with its link. "Ask the agent to fix" puts a message naming what failed into the open chat's message box, for you to read and send.
- **Not added: batched diff comments.** Paseo already has them. Comment on lines in its Changes view, and they go to the agent as one review.
- **Status fixes (also in 0.8):**
  - A chat or sub-agent waiting for permission now shows as waiting.
  - A failure stops counting as failed once you have seen it, as in Paseo.
  - Sub-agents are recognised by Paseo's parent label, so they no longer appear as top-level chats in the task and reminder lists.
- **Bookmarks during an answer:** a chat that is still answering asks you to wait, so a half-written answer is never saved.

Rolling back to 0.8.0: `paseo plugin update morphise --ref v0.8.0`.
- **Settings that 0.8.0 cannot read:**
  - Turning the steps card off.
  - With it off, 0.8.0 reports the profile as invalid and keeps the data. Turn it back on first.
- **Bookmarks:** they stay stored, unused.

## 0.8.0 - 2026-11-12

- **Chats no longer vanish.** Chats and sub-agents whose agent process stopped ("closed") stay listed while Paseo still has them. Before, a workspace whose chats had closed showed none, even with their tabs open. Archived ones stay out, as in Paseo.
- **Sub-agents:**
  - Sub-agents always sit under their top-level chat, deeper ones too.
  - One whose parent is not listed shows on its own.
  - New choice in Display, Sub-agents per chat: Hidden, Only the open one, or 3, 5, 10, 20.
- **Status colours:** needs permission amber, failed red, running white (pulsing), finished but unread blue, done a dim grey-green.
- **Git and detail colours:**
  - The branch turns amber with uncommitted changes.
  - ↑ commits to push show in blue, ↓ commits to pull in amber.
  - Merged pull requests show in purple.
  - Labels carry their own colour dot.
- **New in the row menu:**
  - Remind me, for the workspace itself.
  - Mark as done, or Mark as unread. These are Morphise's own marks, shared by every app. A mark lasts until the workspace's status changes, and Unread clears when you open the workspace. Marks are never offered on, and never hide, a workspace waiting for permission or one that failed.
  - Add task.
  - Copy pull request link.
  - Select.
- **Bulk actions:**
  - Choose Select in a row's menu, then tick rows.
  - A bar under the list pins or unpins, marks done, labels, or archives them all.
  - Archive asks twice, and says how many of the worktrees still have uncommitted, unpushed or unknown changes. Archiving deletes a Paseo worktree's folder.
- **Auto-archive marked done** (Display menu, off by default):
  - Archives workspaces marked done 1 to 30 days ago.
  - Like Paseo's own safe archive, it skips a worktree unless its git state is known clean with nothing unpushed. It also skips workspaces that are pinned, running, waiting for permission, or failed.
  - For merged pull requests, turn on Paseo's own "Archive merged PR workspaces" in its host settings.
- **Dispatch** (a new row in Paseo's sidebar header, and in the Command Center):
  - Choose a project, an agent your chats already use, and a new worktree or the project folder. Then write several prompts; each starts its own workspace and agent.
  - If one fails, Dispatch stops, says why, and keeps the prompts not yet started.
- **Smaller fixes:**
  - An empty due date no longer reads like a date.
  - Web text fields draw one focus ring, not two.

Rolling back to 0.7.0: `paseo plugin update morphise --ref v0.7.0`.
- **Settings that 0.7.0 cannot read:**
  - Sub-agents per chat set to "Only the open one".
  - Auto-archive marked done turned on.
  - With either chosen, 0.7.0 reports the profile as invalid and keeps the data. Switch them back first.
- **Marks:** 0.7.0 ignores the Done and Unread marks.

## 0.7.0 - 2026-11-12

The Morphise sidebar view now offers everything Paseo's own sidebar does that a plugin can reach, plus its own extras.

- **Rows like a session list:**
  - Two lines: the title, then a muted line.
  - The muted line says what needs you ("Waiting for your permission" in amber, "Failed" in red), or "Working" with the latest chat. Then the details you chose.
  - "One line" is an option in Display.
- **Running work pulses;** the list shows pulsing placeholder rows while it loads.
- **Paseo's row menu:** ⋮ on hover, or right-click (long press on touch).
  - Copy path, Copy branch name, Rename, Pin to top, Labels (tick or create), Archive.
  - Also Open pull request and open a running service.
- **Hover card:** title, changed lines, host, branch (with ahead and behind), folder, pull request and checks, services, labels.
- **Pull requests, checks and services** on rows, as Paseo shows them.
- **Display menu** in Paseo's shape, one compact row per setting:
  - Grouping, Sort, Title (title or branch name), Rows, Row height, Per group, Chats, Chats per workspace.
  - Show: Branch, Project, Host, Pull request, Checks, Services, Labels, Diff stats, Last activity. Defaults follow Paseo's.
  - Show background (kept per device).
- **Project headings:** the tile turns into the fold chevron on hover; the count shows on hover.
- **Chats under a workspace:**
  - The latest 5 (change it in Display), then Show more.
  - Sub-agents are listed under their parent chat: the latest 5 (change it, or hide them, in Display), then Show more.
  - Only the open chat or sub-agent is highlighted, not its workspace too.
- **Popovers** (Status, Workspace and the sidebar menus):
  - They float over the content and scroll inside a fixed height, instead of growing a dialog.
  - They close when you press anywhere outside them.
- **Not possible for a plugin yet:** Paseo's Mark as unread, Manual (drag) order, Open project settings and Remove project have no plugin API.
- **Hover card position:** a plugin cannot draw beside the sidebar, so the hover card opens under the row.

Rolling back to 0.6.0: `paseo plugin update morphise --ref v0.6.0`.
- **Settings that 0.6.0 cannot read:**
  - Any of the new Display choices: Rows, Title, the new Show items, Chats per workspace, Sub-agents per chat.
  - With one chosen, 0.6.0 reports the profile as invalid and keeps the data.
- **Profiles where none were chosen** stay readable by 0.6.0.

## 0.6.0 - 2026-11-11

Morphise sidebar view, cleaner and with more ways to arrange it. Inspired by the "distill" and "quieter" rules of the Impeccable and Hallmark design skills: say things once, colour only what needs you, and hide complexity until asked.

- **Matches Paseo exactly:** measured against Paseo's own sidebar.
  - Tiles and status dots share one column; text starts at the same place.
  - 36px rows, the same colours, and times on every row (last prompt, or when created).
  - Paseo's newest-first order when times tie.
- **Less clutter:**
  - A row no longer repeats its project's name inside its own project group.
  - Status dots take colour only when a workspace needs you or is running.
  - Chats under workspaces show only under the open workspace, unless you choose every workspace.
  - Headings get more space above than below.
- **A fixed header:** search, Filter, View options and Next. Menus float over the list instead of pushing it down.
- **Filter:**
  - Statuses (with "Needs me").
  - Projects.
  - Hide done.
  - Only workspaces with changed lines.
  - Only pinned.
  - Active filters show as removable tags. Filters are kept per device.
- **View options** (shared with the settings screen and every app):
  - Group by: project, status, last used (Today, Yesterday, This week, This month, Earlier), label, or none.
  - Sort by: last prompt, status, name, newest, latest status change, or most changed lines.
  - Per group: 5, 10, 20 or all.
  - Chats under workspaces.
  - Row height and row details.
- **Next:** it still reaches workspaces that a filter hides.
- **Your view stays put:** the menu, search and "Show more" stay as they were when you change a view option.
- **Per-group limit:** groups show 5 workspaces by default (change it in settings or View options), then "Show more" and "Show less". Workspaces that need permission or failed always show.

Rolling back to 0.5.0: `paseo plugin update morphise --ref v0.5.0`.
- **Settings that 0.5.0 cannot read:**
  - Grouping by "last used", the new sorts, and "Chats under workspaces: Every workspace". With any of these chosen, 0.5.0 reports the profile as invalid and keeps the data. Switch them back first.
  - A profile where none of them were chosen stays readable by 0.5.0.

## 0.5.0 - 2026-11-11

- Tasks and workspaces:
  - Link a task to a workspace from the card editor's new Workspace property (searchable, most recently used first), or attach existing tasks from a workspace's Tasks panel with "Attach tasks".
  - Cards on the main board show their workspace.
  - Changing a task's workspace or web address no longer overwrites a change made to the other in another app at the same time.
- Morphise sidebar view, rebuilt to look and work like Paseo's own sidebar, keeping every Morphise feature:
  - A "Workspaces" (or "Chats") header with search, status filter and Next as icon buttons.
  - A Pinned section; project groups with letter tiles, with "+" opening Paseo's New workspace screen for that project.
  - Quiet rows whose buttons (rename, archive after a second press, pin, remind me) appear on hover. Phones show them always.
- Fixes the card editor crashing the Tasks screen in 0.5 development builds, by reading workspace names from Morphise's own list instead of Paseo hooks that do not work in dialogs.

Rolling back to 0.4.0: `paseo plugin update morphise --ref v0.4.0`. Workspace links on tasks stay saved.

## 0.4.0 - 2026-11-11

A redesign of every Morphise screen to sit naturally beside Paseo's own. No data changes: 0.3 boards, reminders and settings load as they are.

- One set of controls throughout, sized from Paseo's own sidebar and settings: 32px controls (40px on phones), 8px rows, muted section labels, hover states, colours only from the theme.
- Fixes text boxes that collapsed to 16px tall in the card editor and elsewhere.
- Board:
  - Board, Today and Archived as one segmented control with counts.
  - Views, Filter (with a count of active filters) and Display (order, rows, card size) open as panels; active filters stay visible as removable tags.
  - Quick add shows what it understood as tags under the box.
- Columns: borderless, with the count ("3 / 5" against a limit), "hidden by filters" when a filter hides cards, and inline adding (type a title, press Enter, keep going).
- Cards: priority icon, title, labels as dot tags, one line of due date, reminder, checklist and links. Move arrows appear on hover (always on phones). Swimlanes show priority and workspace names.
- Card editor:
  - Large title and description, then a property list: Status menu, Priority control, Labels, Due date with Today, Tomorrow and Next Monday, and Reminder, Link and Chat.
  - A checklist with a progress bar.
- Reminder picker: a list of choices, each with the time it lands on ("In 15 minutes, 22:01"), plus "Next week" and "Custom time…" with a live preview.
- Customise: grouped sections with clear rows for columns, labels, automations and archiving.
- Chat "Remind me" popover (pill and workspace header): a compact header with the chat's name on one line, the new picker, and "Add this chat to your tasks" as a menu row; a clear empty state when a workspace has no chat.
- Reminder row in chats: a small card with the task, its note, "Due now", "Moved to …" or "Done", and Done, +15m, +1h and Move to Done buttons.
- Notes panel: a header with the character count, a roomier text area, and a save status with an icon.
- Settings: the status order is a list with colour dots and up and down buttons.
- Morphise sidebar view:
  - Rows match Paseo's: 36px, 8px radius, 14px titles, dimmer times, Paseo's selected colour, and native-style section labels.
  - The status chip wall is now a filter menu with "Needs me", and active statuses show as removable tags.
  - Pin and alarm buttons appear on hover, when set, or always on phones.

Rolling back to 0.3.0: `paseo plugin update morphise --ref v0.3.0`.

## 0.3.0 - 2026-11-11

- Tasks: a kanban board in the sidebar's "Tasks" row, as a Tasks panel in each workspace, and in the Command Center.
  - Columns you name, colour, reorder and limit (the count turns red over the limit); one of them is Done.
  - Cards with priority, labels, due date, reminder, checklist, a link, and the chat they belong to. Move them with the arrows or in the editor.
  - Quick add: `Fix login p1 @bug #review due:fri tomorrow 9am` sets priority, label, column, due date and reminder in one line, with a preview.
  - Filters (text, priority, labels, due, has reminder), sort, rows by priority, label or workspace, compact cards, and saved views (also in the Command Center).
  - Today tab (reminders due, overdue, due today, later today) and Archived tab; Done cards can archive themselves after a number of days.
  - Automations: when a linked chat needs permission, fails or finishes, move its card; when a card enters Done, clear its reminder.
  - `/task <quick add>` and "Add this chat to your tasks" create a card linked to the chat.
- Reminders are now task reminders. A chat's "Remind me" sets the reminder on that chat's follow-up card.
  - New picker: the current reminder with Done, +15m and +1h; your presets; "This evening" and "Tomorrow morning"; any typed time (`45m`, `17:30`, `5pm`, `tomorrow 9am`, `fri 10:00`) with a preview; and a note.
  - Open it from the chat's pill (which counts down, for example "⏰ 25m"), the workspace header, `/remind`, the Command Center, or the alarm button (or a long press) on chat rows in the Morphise sidebar view.
  - The reminder row in the chat has Done, +15m, +1h and "Move to Done". +15m on a reminder that is not due yet pushes it later rather than sooner.
  - Reminders set in 0.2 move onto the board as follow-up cards the first time 0.3 runs.
- Sidebar view: a "Chats" list with status filters, beside the "Workspaces" list. Settings now say when Paseo is still showing its own sidebar, and where to pick Morphise's.
- The "Reminders" sidebar row and screen are replaced by "Tasks".

Rolling back to 0.2.1: `paseo plugin update morphise --ref v0.2.1`. 0.2.1 does not read the task board (it stays saved and returns if you update again), and reminders already moved onto the board will not show in 0.2.1.

## 0.2.1 - 2026-11-11

- Fixes installing and updating from GitHub: 0.2.0 failed to build ("Could not resolve type dependency") because two files imported types from Paseo packages that are not part of the plugin SDK. Use 0.2.1 instead of 0.2.0.
- A test now fails if plugin code imports any Paseo package other than `@getpaseo/plugin`.

## 0.2.0 - 2026-11-11

For Paseo 0.16.0-beta.1 and later (the 0.17 upper limit is removed).

- Settings forms in tabs (Layouts, Sidebar, Look, Buttons, Commands, Prompts), all editing one draft with errors shown beside each field; the JSON editor stays as the Advanced tab. "Edit layout" opens the Sidebar tab.
- Named layouts: several saved setups, switched in settings or from the Command Center. A 0.1 profile is upgraded automatically into the layout "Default".
- Sidebar view: sort by status with your own status order, then by last prompt or name; pinned first; status groups with counts; folding remembered per device; search, status chips, a "Needs me" chip and a Next button; "Show more" for long groups that never hides workspaces needing permission or failed; optional branch, diff, time in status and project on rows; pin button.
- Chat reminders: "Remind me" pill, `/remind`, and Command Center items, with editable presets (default 15 minutes, 30 minutes, 1 hour, 3 hours). Due reminders show in a Reminders sidebar row and list, at the top of the sidebar view, as a chime, toast and optional desktop notification, and as a row in the chat.
- Chat notes panel, saved on the chat.
- Prompt library shared by every layout, picked from the message box.
- Ids starting with `morphise-` and the `/remind` command are reserved.

Rolling back to 0.1.0: `paseo plugin update morphise --ref v0.1.0`. 0.1 cannot read the 0.2 settings document and shows it as invalid, keeping the data; copy your settings from the Advanced tab before updating so you can paste them back.

## 0.1.0 - 2026-11-11

First release, for Paseo 0.16.0-beta.1 up to 0.17.

- One JSON profile, edited under Settings, Plugins, Morphise, applies live on every connected app.
- Profile sections: theme, sidebar header and footer rows, sidebar view, workspace header buttons and menus, composer pills and toolbar controls, slash commands, Command Center items, New workspace presets, hidden timeline row types, and an opt-in style layer for desktop and browser.
- Parts of a profile that Paseo rejects are skipped and listed in the editor; the rest still applies.
- The last received profile stays applied while the daemon connection is down.
