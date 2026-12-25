# morphise

Requires Paseo 0.22.0 or later. Provider artwork follows the selected host; Morphise keeps its own accent colours. Tab colours follow provider changes and reconnects, with directory observations released when the last agent tab closes. Existing selected-text queue behavior is unchanged.

Morphise's interface is English-only, independent of Paseo's app language. Translation services and full localization are not included. User-written text, filenames and provider output keep their original language.

## Media inspection

Selected table cells offer **Copy image** and **Whole table image** on desktop/web when the browser exposes an image clipboard. Images contain plain cell text and selected-column headers, not embedded HTML or images. Export refuses more than 200 source rows, 20 columns, 100,000 text characters, an 8,192-pixel edge or 8 million output pixels. Unsupported/denied clipboard operations do not claim success. Existing Markdown copy and Add to chat remain available.

The web image viewer supports pointer-anchored wheel zoom, drag pan and two-pointer pinch, with bounded scale, cancellation cleanup and Reset. Native pinch/swipe behavior is not established by browser tests. Recorded question-tool payloads with supported question/option shapes use a paginated read-only transcript with recorded result and raw-input access; malformed/unknown payloads remain raw input/output. These cards never answer permissions.

Explicit `hub` tool records with supported jobs/peers/receipts and explicit `github` operation records can show read-only summary fields alongside recorded output. Raw input/result remains available; unsupported or over-limit shapes use generic text/input-output. Provider payloads never create permission, send, cancel or update controls. Ordinary user/reply text is not promoted to trusted system authority.

New HTML frames bind messages to a source-session ID and protocol version as well as checking the sending window. Source changes remount that frame and invalidate pending export requests; full-screen presentation does not change the source or session. Native clients offer original-source inspection/copy rather than pretending to run the page's scripts. Stored-source failures distinguish missing from retryable errors. This is a source fallback, not a rendered screenshot or interactive native page.

HTML document readiness is reported explicitly. Script errors stay visible without deleting source; after 15 seconds without confirmation the view says readiness is unconfirmed. Ready means the document reached DOMContentLoaded, not that every external resource loaded or that the layout checker passed. Pointer block previews have a drag header and corner resize. Agent-board details offer narrower/wider controls, bounded to leave room for the board.

Published pages separately display **Layout check: passed**, **unavailable**, or **bypassed** from tool-result metadata. Failed layout checks reject publication. Historical calls without that metadata show **unknown**, not Passed. Preview results without a working checker say that only source checks ran. Bookmarks without preserved check metadata make no successful-check claim. Document readiness, resource policy and layout-check outcome are different measurements.

New HTML tool publications and previews use a versioned **Self-contained** resource policy: inline/bundled helpers and data images/fonts, with remote scripts/styles/fonts, fetch connections and form submission blocked. The policy travels in stored source and transcript output so checks, bookmarks, inline views and HTML exports agree. Historical unmarked pages keep their **Legacy external-resource policy**, which permits HTTPS script/style/font loads; those URLs can disclose data. Existing pages are not rewritten. This is a subresource/network-API restriction, not a claim that hostile page scripts cannot attempt navigation. Explicit external links retain their existing behavior. There is no new unrestricted network opt-out argument.

## Settings previews and discovery

### Customizable sidebar design

Morphise's sidebar view uses the Status design (fixed). It always shows three section cards: **Awaiting** (permission requests, failures, and finished results you have not read yet), **Ongoing** (running) and **Completed** (finished and read). There is no summary bar. Each card has the same shape as the Bots and Quick Chats headers: a chevron on the left, the title, and the count in a small pill. The cards have no state icons or state colours; each row keeps its existing state indicator unchanged. The first card lines up with the first app rail icon.

A section with items opens by itself and an empty section folds by itself. Clicking a card's chevron overrides that until the section next empties or fills. Drag a card up or down to reorder the three sections (long-press first on a touch screen); the order is saved on this device.

Inside each section, your normal grouping, sorting and filters still apply: grouping by project shows project headings inside each section, with the same project actions. Each card's **...** button opens that section's own options: Group by, Sort by, changed-line, pinned and project filters, Clear filters, Reset section options and All sidebar settings. Status filters are not offered there, because each section is already one status. A change affects only that section and is saved on this device; Reset returns it to your normal choices. Awaiting's card also has the next-attention button.

**Section header details** under Sidebar design (on by default) adds a short muted summary after each card's count: Awaiting says why items wait (for example `2 permission · 1 failed · 1 unread`), Ongoing shows the longest run (`longest 1h 55m`) and Completed the latest finish (`latest 3m`). Times are when each item entered its state; chats use their last activity for Completed. On a narrow sidebar the summary shortens first, and the card stays 36px tall.

Section headers are sticky (fixed): the Awaiting, Ongoing and Completed cards stay stacked at the top of the list while you scroll, whether a section is open or folded, so you can always fold, open or reach a section's menu. Sticky headers work in the desktop and web app; on phones the cards scroll with the list.

**Show scrollbar** under Sidebar design controls the workspace list's scrollbar. It is off by default in Status and on in Classic; the list still scrolls either way.

The sections below the main list are in a fixed order: Reminders, Bots, Quick Chats, Steps, then declared external sections. Empty panels take no space. Auxiliary sections share a bounded height budget so the main list remains usable. Quick Chats and Bots remain omitted on compact layouts. Botwise owns its own placement and follows its existing slot integration; Morphise cannot move Paseo's own header/footer or arbitrary workspace tabs. No dependency, server permission or network access is added. Physical native-device behavior remains unverified.

How chat rows are drawn is fixed: compact tool rows, folded thinking, steps merged between replies, and notices as rows; the same on phones. Published HTML and output-image thumbnails accompany the completed final answer when page presentation is enabled; preview screenshots remain in activity. Completed standalone replies use the host Markdown component while streaming stays native. Paseo retains the original assistant source for its Copy/Fork footer. A later prompt does not remove media from earlier completed answers: visibility belongs to each source turn, not the whole agent's current running state. Historical association uses the actual chat's source turn; missing or ambiguous history keeps original media available rather than guessing ownership. Original source media also remains available when the answer is outside the rendered window. No transcript records are rewritten.

Published HTML source is retained without automatic age-based expiry. This includes direct publications and pages published from previews. Surviving legacy HTML cache files are conservatively preserved before cleanup because older publications and browser-only copies shared a directory; future browser-only copies still expire after 30 days, and unpublished previews after 24 hours. Already removed files cannot be restored. Images retain their original file/URL references: sending another message does not remove their presentation, but deleting a source file or losing access to a remote URL can still make its bytes unavailable. No general image archive is created.

Agent details offers **Preview a title** using a short background helper on the chat's own provider and model, with the built-in instructions (uses that provider's tokens). Partial assistant text is shown as a provisional title while the job runs, sampled by the existing 1.5-second status polling. It cannot be applied before completion. The helper observation is established before its prompt is sent; observation failure or interruption fails the attempt visibly. Observation is released before archiving. Archive confirmation has a 15-second cleanup limit; if unconfirmed, the job fails and the worker folder is retained for inspection rather than deleting files under a possibly live helper. The final provider result is authoritative. The proposal does not rename until Apply. Undo restores the original nonempty title only while the proposal's title still matches. Both actions check current state and reject a changed title; the host rename command has no atomic comparison, so avoid renaming elsewhere during an operation. Proposals expire after 10 minutes or a plugin restart. Generation is manual; no automatic title helper is enabled.

Turn recaps (on by default) use the completed turn's exact timeline identity. A missing turn is not replaced with a newer one. Model details come only from matching timeline metrics; thinking and structured usage are omitted when the host does not provide exact-turn values.

Details offers expanded web presentation, raw/rendered Markdown for content blocks and opt-in Follow tail. Pointer hover previews can be resized; touch clients can long-press a folded row for a preview sheet. Native-device gesture behavior has not yet been exercised. The image viewer adds bounded wheel/button zoom with Reset; native pinch and pointer-anchored zoom are not claimed.

Archived agents expose **Unarchive agent**, which reloads the saved provider session and verifies that the archive flag cleared. **Review Stop with children** captures the loaded host-agent descendants, displays that exact list and reports each result. It does not discover unloaded or provider-native children. Device-only Clear remains distinct from host Mark as read, which is not exposed through the inspected public plugin SDK.

**Choose editor** discovers supported macOS applications and fixed VS Code/Zed CLI names on Unix daemon PATH. Windows discovery currently accepts direct Zed executables only, never batch wrappers or a shell. Optional Line accepts integers from 1 to 10,000,000 and requires a discovered line-navigation CLI. Files open only on request on the daemon computer; launch acknowledgment is not confirmed display. Unix executables and script extensions are revealed instead. Existing Reveal remains available. Discovery does not run commands supplied by a page or provider. Real Linux/Windows editor delivery has not been exercised here. **Check provider CLI versions** explicitly reads Claude/Codex/OpenCode versions from daemon PATH and compares the npm stable channel. This contacts fixed npm registry endpoints without transcript text or credentials, never installs anything, and reports unknown versions/errors rather than Current. It does not identify custom provider binaries. Scheduled checks require the separate opt-in below.

**Agents settings → Provider version checks → Daily provider version checks** optionally enables scheduled checks on this daemon; off by default. The plugin evaluates due state hourly and attempts at most once every 24 hours while enabled and running. Admission time is atomically saved before networking, so a crash or failed request can consume that day's attempt without a result; corrupt/unwritable state prevents scheduled requests. No burst catch-up or automatic installs. Disabling prevents future admission but cannot recall an already-sent bounded request. **Last scheduled version check** reads the local attempt/result without a registry request. Manual checks remain separate and explicit. Cache stores only version metadata and attempt time, never transcripts or credentials.

On desktop/web, Ctrl/Cmd+Shift+F searches loaded rendered text in the focused conversation pane, including Morphise rows. Native Ctrl/Cmd+F remains untouched. The search is local, does not read unloaded history, and clears its highlights when closed. Details keeps a bounded per-workspace history of blocks explicitly opened, with Previous/Next and Wrap; it does not fetch unloaded timeline blocks merely to populate history. Each retained block remembers Wrap/Markdown choice and separate raw/rendered vertical reading positions across navigation and panel remounts in this plugin client. Follow tail pauses on block changes. Reading state is memory-only, limited to the existing 50 blocks per workspace and 20 workspace histories, and lost on eviction or plugin restart. Text selection and arbitrary live-block identity are not restored; native-device restoration remains unverified.

Morphise HTML pages keep one mounted frame through inline/full-screen changes, preserving inputs and page interaction state. Read errors offer Retry rather than claiming a stored copy is gone; confirmed absent files still show missing. Frame sizing rejects invalid dimensions and pending SVG requests settle during cleanup. Native interactive HTML remains unavailable through the inspected host document-frame contract, which disables scripts; no native-interactive support is claimed.

Pages written as plain blocks are spaced on their own: 12px between top-level blocks (and inside a lone wrapper element), 8px after a heading and 8px between the contents of a `.card`. Only block elements are spaced; inline chips, hidden elements and absolutely positioned boxes are left as they are. A body, wrapper or card the page lays out as flex or grid, and any margin the page sets itself, are left alone. Multi-series area charts draw all fills beneath all lines with lighter fills, and donut legends show each label and value apart.

New agents receive the page tools under `morphise_pages`. Stored agents created before that name keep their original registration and folder-bound token when recreated, so a resumed chat keeps the tool names in its history. Both transcript name forms render the same pages; cache paths and saved page IDs are unchanged. Configurations containing both names keep only the canonical Morphise registration.

Page tools accept `mode: "report"` (default) or `mode: "mockup"`. Reports retain theme-enforced component styling. Mockups permit authored component CSS inside the same sandbox, without extra network or file permissions. A versioned marker in the saved source carries mockup appearance through checks, inline display, bookmarks and HTML exports; existing report sources and IDs are unchanged. Force is not needed to choose mockup appearance.

Search Morphise settings by feature, including `restyle` and `autofix`. **Browse all settings** groups pages into Appearance and layout, Conversations, and Workflow and automation. Page scope labels distinguish profile, host and device preferences; existing save, reset and validation behavior is unchanged.

The chat's working indicator is the center-dot ring (fixed), independent of Restyle.

Visual settings use local samples where available. **Show summary** lists current switch/select choices without hiding controls or validation. Sidebar, custom controls, commands, prompts, Quick Chat and the status bar have additional local examples. Nonvisual features use labelled behavior explanations rather than running an operation. Profile samples follow the shared draft; immediate-save screens show confirmed settings. Previews do not execute commands or CSS, connect accounts, create chats, enable Auto-fix, send prompts, or search saved values and secrets. Illustrations are labelled where they are not exact replicas of the live layout.

## Independent projects

Press the sidebar's **Add project** button (or Cmd+O, Ctrl+O elsewhere). Morphise's Add project dialog opens on **Independent**, followed by Paseo's **Existing**, **Clone** and **New folder** tabs with the same layout and keys (Cmd+1 to Cmd+4 switch tabs, the arrows move through folders). In Existing, projects you already added are listed first (opening one just selects it). Clone and New folder show where the project will be created before you press the button. In Independent, enter a project name and its repositories (tick them in **Add from your projects**, or type a Git URL or path), each with the folder name it gets in every workspace (taken from the source unless you change it): a Git URL (Morphise keeps its own copy, so you need no checkout of your own) or the path of a repository on this host (**Browse** picks one on desktop). **Create project** adds it to Paseo's project list and opens it.

**Settings > Plugins > Morphise > General > Add project** turns Morphise's dialog off (Paseo's own opens instead), sets the default location for Clone and New folder, and lists independent projects to add or remove repositories later.

Start a workspace in the project as usual. Its folder holds one folder per repository, each on the workspace's branch, started from that repository's default branch. One agent can work across all of them, and Paseo's Files panel, chat file links and search see every file. Each repository folder is its own clone that shares the source repository's stored history (no second download), and pushes to the source's own remote. Archiving the workspace copies each branch back into its source repository first, so no commit is lost. Your own checkouts' files and branch are never changed; a repository added by path only gains the task branches. Local is refused for these projects in New workspace.

Workspaces made by earlier versions held links to worktrees stored elsewhere, which Paseo's Files panel and file links could not open. When the daemon starts, Morphise turns each into a folder inside the workspace, keeping uncommitted and ignored files (such as `.env.local`), and leaves a link at the old place so paths tools wrote down keep working.

Archiving the workspace removes the repository worktrees and keeps their branches. If any repository has uncommitted changes, nothing is removed and Paseo shows which repository. Restore brings the worktrees back. Removing a repository from the project affects new workspaces only.

Limits: Paseo's Changes panel shows the project folder, not each repository; only new branches are supported (no pull request or existing-branch checkout); every repository starts from its default branch; a URL clone must finish within 25 seconds (clone a large repository on the host and add it by path instead).

## MCP servers

Open **MCP servers** from the sidebar's plug icon or Command Center. Providers on the selected host are listed on the left with their server counts; pick one to see and manage the MCP servers in its global (user-level) configuration file. On a phone, the provider list opens each provider's page. Project files (`.mcp.json`, `.codex/config.toml`, a repository's `opencode.json`) and Claude's private per-project servers are neither listed nor edited.

| Provider | File edited | On/off |
| --- | --- | --- |
| Claude Code | `~/.claude.json` (top-level `mcpServers`) | `disabledMcpServers` in every project Claude has recorded (off only when off everywhere; projects with their own server of that name are left alone) |
| Codex | `~/.codex/config.toml` | `enabled` |
| OpenCode | `~/.config/opencode/opencode.json` or `.jsonc` | `enabled` (older layout) or `disabled` (current layout) |
| Pi | `~/.pi/agent/mcp.json` | `enabled` |
| oh-my-pi | `<agent dir>/mcp.json` (its `.mcp.json` is shown read-only) | `enabled`, plus `disabledServers` / `enabledServers` |
| Copilot CLI | `~/.copilot/mcp-config.json` | `disabledMcpServers` in `~/.copilot/settings.json` |
| Antigravity | `~/.gemini/config/mcp_config.json` | `disabled` |
| Muse Code | `~/.config/muse/settings.json` | `enabled` |

Each server's live status leads its summary line as a small icon and one word: Connected, Sign in needed or Failed. It comes from the provider's own tooling on the daemon's computer: `claude mcp list` (run outside any project, so local servers Claude only starts in a trusted folder show none), `opencode mcp list` (run from the home folder, where OpenCode loads its global configuration), and `codex app-server`'s `mcpServerStatus/list` (a server that returns its tool list is connected; a discovery error is failed). Copilot CLI, Pi, oh-my-pi, Antigravity and Muse Code have no status command, so their servers show none. Status loads after the list, is reused for a minute, and Refresh checks again.

A remote server that needs sign-in or failed shows **Sign in** (or **Reconnect**). It runs the provider's own login command (`claude mcp login <name> --no-browser`, `codex mcp login <name> --no-browser`, `opencode mcp auth <name>`) on the daemon's computer and opens the authorization page it offers in your browser. Only an https page that returns to this computer is opened. The command waits up to five minutes for the browser to finish; then press Refresh. Because the browser calls back to the daemon's computer, finish signing in on that computer. If OpenCode already holds valid credentials, the screen says so.

Configuration directory overrides (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `XDG_CONFIG_HOME`, `OPENCODE_CONFIG_DIR`, `OPENCODE_CONFIG`, `PI_CODING_AGENT_DIR`, `PI_CONFIG_DIR`, OMP profiles, `COPILOT_HOME`) and custom providers that `extends` a known provider are followed. Providers with a custom launch command, launch arguments or no known file show "Managing MCP servers is not supported for this provider." Renaming or deleting a Claude server also updates the per-project `disabledMcpServers` lists that name it, except in a project with its own private server of that name.

Each change edits only that server's entry: comments, formatting and every other setting in the file stay as they were, and fields the editor does not show (timeouts, tool lists, OAuth) are kept and named in the editor. Values such as `${TOKEN}` are written as typed, never expanded. Environment and header values are never sent to the app; keep a saved value, replace it, or remove the row. Changing the command, arguments, transport or URL requires replacing or removing kept values. The editor offers only the transports the provider supports (Codex, OpenCode, Pi, Antigravity and Muse have no SSE).

Before every write Morphise saves a copy of the file in `PASEO_HOME/plugin-data/morphise/mcp-backups/<id>/` (owner-only permissions, newest 20 per file, the original path in `original-path.txt`). To undo a change, copy a backup back over the file. A save is refused if the file changed since the screen loaded it, checked again just before the file is replaced; refresh and try again. Running providers can rewrite their own file (Claude rewrites `~/.claude.json`), which then shows as such a refusal. Unparsable files, files over 8 MiB and files owned by another user are shown as not editable. Symlinked files are written through to their target. Discovery and editing never run commands or contact servers.

Servers created in Morphise 0.137 to 0.138 appear under **Servers saved by an earlier Morphise version** until moved. **Move into provider files** writes each one into each assigned provider's user file. A provider that cannot take it (unsupported transport, existing server with that name, no on/off for a switched-off server, unsupported provider) is listed with the reason and keeps receiving it from Morphise when its chats open; the entry is deleted once every provider has it. A saved server with no providers can be deleted from that list. Moved credentials are stored in the provider file as plain text, like the provider's own servers.

Feature inspiration: [MCP Switchboard](https://github.com/john-lo7798/paseo-mcp-switchboard), inspected at commit `1f6c57c73c9189a379e2f5bb05c5cc52aadf937f`. This manager is independently implemented; no source, assets or tests from that plugin are included.

## Open or create a file

A workspace's **+** menu has a **File** item (and the Command Center has **Open or create a file**). In the desktop app, the folder button beside the path box opens the system file browser, starting in the workspace's folder; the file you pick opens. Or type the path of any file on the computer and press Enter or **Open**: a full path (`/Users/you/notes.md`), a path starting with `~`, or a path inside the workspace (`src/app.ts`). An existing file opens; a path that doesn't exist yet is created as an empty file, with any missing folders, then opens. Either way the file opens in Paseo's own file tab, which edits it (autosave, and a prompt when the file changed on disk; editing is on desktop and web, for files up to 1 MiB), and the File tab steps aside. An existing file is never overwritten.

**Shortcuts** (desktop app; change them in Settings → Shortcuts):

- **Cmd+Shift+O** (Ctrl+Shift+O elsewhere): opens the system file browser in the workspace's folder, and the file you pick opens straight in Paseo's editor. Where there is no file browser (the web app), it opens the File tab.
- **Option+Cmd+N** (Ctrl+Alt+N elsewhere): makes a new empty `untitled.md` in the workspace's folder (`untitled-2.md` and so on if taken) and opens it in Paseo's editor. Rename it from the Files panel.

Both are also in the Command Center.

### File and folder icons

Paseo's Files panel and its file tabs show the [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) icons, the set VS Code users know: about 1,200 file types and 4,500 folder names (`src`, `tests`, `.github`, `node_modules` and so on), with an open and a closed icon for each folder. Icons are picked as VS Code picks them: the exact file name (`package.json`, `Dockerfile`), then the longest extension (`app.test.ts` before `ts`), then the language. The daemon reads each icon once from the package and the app keeps it for the session. Paseo's own icons stay underneath and come back if Morphise is turned off.

## Auto-fix pull requests

Auto-fix is opt-in per agent. In a Git workspace, each chat has an **Auto-fix** pill under its message box; it shows the chat's Auto-fix status and opens an agent panel with status, the bound GitHub pull request, recent activity, an enable switch and Check now. `/autofix` enables the branch's PR, `/autofix <GitHub PR URL>` selects one, `/autofix now` checks, and `/autofix off` disables and revokes consent. The Command Center also has Toggle Auto-fix. Requires Paseo 0.22.0 or later on the daemon and app, plus an authenticated GitHub CLI on the daemon.

The watcher reads settled CI failures, requested changes, unresolved review threads, optional PR conversation comments and merge conflicts. It batches actionable facts while the agent works and submits a follow-up after observing idle. If a new turn starts during delivery, host queue admission waits rather than interrupting or steering that turn. Each problem has a bounded attempt budget (three by default), then pauses. Merged/closed PRs stop polling. Settings control polling (15-3600 seconds, default 60), triggers, attempts (1-10), review-handling requests, notifications, bot filtering and extra prompt text. Automatic PR detection is off by default and cannot opt in a never-consented agent.

GitHub reads use `gh` argument arrays. Retrieved PR text and failed logs are sent only to the opted-in agent's provider as untrusted task data. The watcher never posts, pushes, commits or merges on GitHub; generated prompts retain the agent's existing permission and approval rules. Agent tools operate on their own caller and cannot grant initial consent or reset an active budget. State, queued facts and attempts are stored in that agent's Morphise metadata; no other auto-fix plugin's state is adopted. Failed persistence stops polling. Attempts are reserved before sending, so a crash can consume an attempt without delivering it.

Watching resumes on first plugin contact after restart/reload, not before the daemon exposes an API context. GitHub.com only. Reads are bounded to 100 checks/reviews/threads/comments and 50 comments per thread; incomplete snapshots report an error instead of acting on a partial PR. Native-device and live auto-fix prompting/notification behavior require a supervised opt-in check; automated tests use synthetic data only. Adapted from RoryDotGG's MIT-licensed Auto-fix; see NOTICE.md.

## Run controls and working indicators

Run controls appear on nonempty unlabeled and plain-text code blocks as well as supported shell fences. Named interpreters are Bash, sh, zsh, dash, ksh, fish and PowerShell (`pwsh` or `powershell`); generic shell/session labels use the daemon's login shell. Explicit programming/data fences are excluded. An unlabeled block receiving Run is not a claim that its contents are valid shell: inspect the exact text before activating it. Rendering never starts a command. Existing risk confirmation and chat-folder targeting remain.

## Tasks, GitHub and Jira

**Tasks** is the Workbench's first tab, beside Activity and Bookmarks; open it from the Workbench row in the sidebar or the Command Center. The Workbench row shows how many tasks are due. Drag a tab to reorder the tabs; the order is kept on each device. Older Tasks, Today and Archived links open the Workbench on that list, and reminder links keep their one-use editor behaviour. Workspace Tasks panels are unchanged. The Workbench's Agents view and the sidebar's separate Tasks row were removed in v0.196.0; links to Agents open the view used last.

The header contains search, a Tasks/GitHub/Jira switcher and **New**. Remote lists use compact rows with an inline trailing action menu, service marks and aligned status columns on wide screens. Narrow screens wrap titles and supporting metadata instead of creating a second action strip. The header stacks search above source/New when available content width is narrow. Local search filters task titles and descriptions. Filter, Display and Customise remain beneath the header; New → Task opens the existing full task form. Workspace panels retain quick-add.

### Connected-item reminders

Image attachments appear at the end of Overview, after Reminder, in a compact wrapping gallery with small filename captions. Click a thumbnail for a larger original-image view; Back to details restores the gallery. There are no Preview/Open image button rows or MIME/size labels. Nonimage files use a compact clickable filename. Only failed image loads show Retry image. Jira image previews are read through the connected daemon account only after checking that the attachment still belongs to the selected issue. Gallery images use Jira thumbnails without redirect or generic-icon fallback and stop at 2 MiB. Clicking a tile reads the original through the fixed attachment-content endpoint, with a 10 MiB streamed limit and the same membership and redirect checks. Supported formats are PNG/JPEG/GIF/WebP. Original reads have priority over queued thumbnail reads; the shared concurrency limit remains three. Preview failures keep the file link available. Preview bytes are not written to disk and credentials are not sent to the app.

GitHub lists uploads linked in the item description on GitHub's upload hosts, up to 100 unique files; Jira lists up to 100 issue attachments. A larger total is disclosed. Files present only in comments are not enumerated. GitHub attachment images load directly from the validated source URL; private files may require browser sign-in. Jira image reads are limited to three simultaneous requests and queued reads are cancelled when the view closes. Existing inline images in GitHub Markdown retain Paseo's normal loading behavior and can load when the description opens. No attachments are uploaded, removed or synchronized into local project files.

GitHub pull requests, issues, linked Project items and Jira tickets have **Remind me** in Overview. Presets, custom time, notes, snooze and Clear use the existing Morphise reminder system. Setting a reminder creates or reuses a local task with the exact source URL; clearing keeps the task and its links. A Done task reopens when a reminder is set; archived tasks stay archived. A board with only Done must gain an open column before setting a reminder. Concurrent saves resolve the source link against the newest task document rather than creating a task per click.

These reminders do not change GitHub or Jira, and do not follow remote status automatically. Keep a Paseo app connected for the existing chime, toast and permitted desktop notification. The task appears in Today and the sidebar reminder list when due; Open reminder task gives access to its source link. Description reads can fail without disabling local reminders. GitHub descriptions use Paseo Markdown. Jira descriptions preserve supported paragraphs, headings, emphasis, lists, links, code and tables; attachments remain labelled links to the original service. Older Jira responses without formatted content remain literal text. Desktop details expand to 960px within the viewport; native sheets retain host sizing. Host switching closes the old installation's screen. GitHub identity is checked before description reads and both services are checked before entering an action; failures leave local reminders available. GitHub submission still uses the daemon's current `gh` login, so do not switch accounts during a merge flow.

### GitHub

GitHub uses `gh` on the selected daemon's machine and its existing login. Install GitHub CLI and run `gh auth login` there first. Morphise does not store a GitHub token. The view lists pull requests or issues involving that account, Open or Closed, 25 at a time. PR rows show checks, mergeability, review decision, requested reviewers and updated date. Click a row for in-app details: Overview contains the formatted description and reminders, Context contains labelled metadata, and Actions contains workspace and remote controls. Open on GitHub is an explicit action. Search is plain text, not an unrestricted GitHub query; the account and item/state scope remain fixed. Results are cached in the app and refreshed explicitly, not live-subscribed.

New → GitHub issue accepts a repository (`owner/name`), title and description; recent repositories are offered from the account's repositories and involved PRs. Creation happens only when Create is pressed. GitHub Enterprise and bulk actions are not included.

**Projects** lists up to 100 accessible projects for a user/organisation and up to 100 items from the chosen project, including status and original links. Enter `@me` for your account or an organisation login. This requires the existing GitHub login to have `read:project`; Morphise shows permission errors without changing authentication. On the daemon's machine you can grant the scope yourself with `gh auth refresh -s read:project`. Project field editing and project administration are not included.

Use the ellipsis beside a remote row to open its **Actions** section directly. **Review merge** loads the current head commit, base branch and allowed methods. The final merge requires a confirmation toggle and submits the exact reviewed head SHA; GitHub rejects a changed head and retains branch protections. No admin bypass, branch deletion, automatic retries or automatic merge-queue enrolment. Merge queues/stacked PRs unsupported by the direct endpoint must be handled on GitHub. A timeout may leave the outcome unknown: use Check current PR before trying another merge. A merged PR cannot be undone by rolling back Morphise.

### Workspaces from remote items

Saved views and favourites were removed in v0.87.2. Existing device records are left untouched, but are no longer read or written by the Tasks screen.

**Create workspace** reviews an existing Git project and the remote source, then creates an isolated worktree without starting an agent. The project picker uses projects represented in Morphise's workspace store; open a workspace in a project first if it is absent. GitHub PR checkout requires that project's `origin` to match the PR repository exactly after normalising GitHub SSH/HTTPS forms, and checks again at submission. Issues and Jira tickets start from the selected project's default base. A local Morphise task stores the source URL and workspace link. If workspace creation succeeds but link saving fails, Open workspace remains available and Save source link only never creates a second workspace. After a creation timeout with no confirmed ID, inspect Paseo before creating another workspace. Repository checks are not an atomic lock on local Git configuration; do not change remotes concurrently with creation.

### Jira Cloud connection

Open Settings → Morphise → **Connections** and enter `https://yourcompany.atlassian.net`, your Atlassian email and an API token. Save and test checks `/rest/api/3/myself` before saving. Credentials live only on the daemon at `PASEO_HOME/plugin-data/morphise/connections/jira.json` in a mode-600 file (owner read/write) inside a mode-700 directory. They are not part of the shared profile or Advanced JSON. The masked API-token field is write-only; status returns the site, email and whether a token exists. Blank keeps an existing token only for the same site and email. Changing either requires a new token. Disconnect removes the file. Credentials are not encrypted at rest; the daemon account can read them.

The Jira view offers Assigned, Reported, All open and Done, a current-sprint filter and 50-item token-based pagination, grouped by status. Assigned/Reported show unresolved issues for that account. All open is limited to issues assigned to, reported by or watched by that account, not every issue on the site. Done shows resolved issues assigned to the account. Search is escaped JQL text. Current sprint requires Jira Software sprint support; unsupported fields or permissions appear as errors. No Jira search runs until connected. Click a ticket for the same Overview, Context and Actions modal; Open on Jira remains available explicitly.

New → Jira ticket offers the first 100 visible projects and up to 100 creatable non-subtask issue types. It submits project, type, summary and a plain-text description converted to Atlassian Document Format. Projects requiring additional custom fields may reject creation; the error is shown and the draft remains. Subtasks, arbitrary custom-field editing and Jira Data Center are not included. Remote creation has no automatic retry; if a response is lost or times out, check the service before submitting again to avoid duplicates.

**Actions → Edit ticket / change status** loads the current summary, update timestamp and available transitions. Summary edits preserve the description unless **Replace the description with plain text** is explicitly selected; replacement overwrites the whole rich description, and blank clears it. Saves recheck the update timestamp. Status changes recheck the original status and transition availability; transitions requiring additional fields are blocked with a link-to-Jira explanation rather than guessed. Both actions require an explicit review toggle. Review and submission are bound to the same Jira site/account; a connection change rejects the action without a write. Jira offers no atomic compare-and-swap here, so another edit in the final request window can still race; patches include only the selected fields. After errors/timeouts, check Jira before reloading and submitting again. There are no automatic write retries.

Jira requests use HTTPS to the configured single-label `*.atlassian.net` site with redirects refused. GitHub commands run with argument arrays, not a shell. No Jira token is returned in a response or included in plugin error logs. Search text is sent to the selected service. Row data is returned to the connected app; creation sends the entered content only on explicit submit.

This token form is intended for personal/self-managed use. Atlassian recommends OAuth for distributed cloud integrations and says apps collecting API tokens do not meet its Marketplace cloud-app security requirements. This is not an Atlassian Marketplace/OAuth integration. See [Atlassian basic authentication guidance](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/).

## Quick Chat

When Morphise's sidebar view is selected, **Quick Chats** appears in a collapsible bottom section below the workspace list and lists marked top-level Quick Chats across connected hosts. Its Bots-style heading has a positive count badge, Plus to open the model/start screen and Arrow up-right to open all Quick Chats. Rows look like workspace rows: a source tile (Slack, Jira, a plain chat and so on) with the status spinner on its corner and the provider icon under it, plus the same hover/focus actions, latest reply preview and available recorded workspace runtime. The action menu provides Open chat, Open workspace, Copy chat title and same-host Continue in project. No chat is automatically created. The existing rail shortcut remains. Open **Settings > Plugins > Morphise > Quick Chat > Sidebar** to show/hide the section, sort by most recent activity, oldest activity or title, and filter last activity to All time (default), 24 hours, 48 hours, 7 days or 30 days. Save sidebar preferences applies these device-only choices independently of remembered models and other appearance settings. On a phone-sized (compact) layout the sidebar leaves out the Quick Chats and Bots sections, so the chat list has the screen; both stay on their own pages, and the wide layout shows them as before. Its **+** starts a new Quick Chat with your saved model and opens it; the arrow opens the Quick Chat page.

All matching chats are available immediately in the same vertically scrollable viewport, without Show more/Show less. The viewport shows five rows before scrolling; it is not configurable. Shared bottom sections allow five standard rows, with outer scrolling when several are open. The entire section is capped at 50% of the sidebar height and shrinks on short windows. If that budget cannot fit the controls and one usable row, a compact height notice replaces the list; extremely short sidebars omit the section. The existing Quick Chat shortcut remains available; the heading folds the section. The list is most recent first and covers all time (fixed). Nothing is archived or deleted. The list uses live host snapshots and native host-qualified navigation, without new polling or prompts. Requested reply previews read at most 100 tail entries per visible row, with at most 12 nearby row subscriptions and cleanup on scroll/filter/collapse/unmount; off-screen rows do not read transcripts. Internal-agent visibility follows the host's public snapshot filtering; Morphise additionally requires its exact ownership marker and a top-level parent. Browser scrolling/layout is tested; physical native-device behavior is not yet verified.

Quick Chat is a Morphise feature (on by default) for chatting and capturing ideas without choosing a project. Open it from the sidebar or Command Center and choose a model beside New Quick Chat. The picker shows Paseo's native artwork for built-in providers, or host-supplied artwork for custom providers, directly beside the model name, with full provider identity in accessibility and hover/focus help. Duplicate model names receive a small provider-identity badge; missing icons use a neutral CPU icon. The new chat opens in Paseo's native UI. Search your existing chats by title, open one, or choose Continue in project. Stored titles wrap fully; compact rows place actions below the title. Chat info shows the full stored title, provider, archive state, UTC creation/update/archive timestamps, chat/workspace identifiers and storage locations. Missing metadata is marked Unavailable; no transcript is read for these details. Existing titles are never bulk-rewritten. Open Plugins → Morphise → Settings → Quick Chat for enable/disable, start-up, appearance and storage/privacy controls. The Quick Chat header has no redundant Settings shortcut. Active/Archived counts replace a separate chat-list heading. Refresh is right-aligned on the list filter/sort toolbar; it manually reloads the list, which is not live-subscribed. Recover handoff remains a separate chat-screen action. The last successfully used provider/model is remembered on this device by default and preloaded next time, without substituting unavailable models. Device preferences let you turn memory off, forget the saved model, choose Comfortable/Wide content, Compact/Comfortable rows and row descriptions. Reset appearance leaves model history and host availability unchanged. Each Quick Chat workspace has separate scratch storage; native tabs inside that workspace share the folder. Scratch storage is not a security sandbox.

Continue in project prepares an editable preview of visible messages for an already-open project workspace. It shows destination/provider, partial-history warnings and top-level scratch filenames. Confirming creates a new agent with ordinary project permission defaults. It does not move the original session, copy files, include reasoning/tool output/attachments, archive the source or silently switch providers. The handoff is a reviewed snapshot, not an atomic freeze: concurrent changes after the final source check are not included. Context is bounded to 40,000 UTF-16 code units including the envelope, with truncation disclosed; history reading is bounded and may be partial. Reading native history may initialize a stopped provider for history access.

Recovery records cover a completed disk write followed by a plugin/process restart; power-loss durability is not guaranteed. An interrupted creation is never automatically resent. Keep the displayed recovery ID and use Check recovery ID to look up the recorded destination. If the destination cannot be confirmed, inspect Paseo before preparing a new handoff. Disabling Quick Chat preserves chats, scratch files and minimal handoff records. Scratch and recovery data live under `PASEO_HOME/plugin-data/morphise/quick-chat` (default `~/.paseo`). No transcript bodies are stored in recovery records. There is no automatic cleanup or retention expiry; remove data manually only after preserving anything needed.

### Feature inspiration

Quick Chat lists Active and Archived conversations separately. Search titles, filter by provider, and sort by recently updated, newest created or title. Click a chat title to open it. Row icons provide file-location information, Continue in project for active chats, and Archive or Unarchive; each has an accessible name and hover tooltip.

Archive requires confirmation: it closes the agent, stops its work and Morphise commands, and removes saved command-output logs through Morphise's existing archive policy. The conversation and scratch files remain. Unarchive restores the same native agent and may initialize its provider, but does not restore removed logs or send a new prompt from Morphise. It does not archive/delete the workspace. Restore stays available for owned chats when new Quick Chats are disabled. List updates remain manual through Refresh.

An archived chat can be **deleted permanently** (the trash button beside Unarchive, then Delete permanently). Paseo removes the chat and its whole history with `paseo agent delete`, which cannot be undone; the chat's scratch folder then goes to the Trash, so files it saved can still be recovered there. Only an archived chat in Morphise's own Quick Chat folder can be deleted, so an active chat is always archived first. A folder another chat still uses is kept. The chat's background workspace and its registered folder stay in Paseo.

New Quick Chats leave their agent title unset so Paseo applies the same first-message automatic title as normal chats. Morphise does not run a separate title model or rename existing chats. Previously created chats explicitly titled Quick Chat are not rewritten; rename those normally if needed. The workspace may retain its Quick Chat organizational label even when its agent tab has a descriptive title.

Use **Files location** on a chat row to see its exact working folder and where a relative `docs/` path resolves on the daemon host. A displayed path is not confirmation that the directory/report exists. New-chat instructions include these absolute paths and ask the agent to distinguish planned saves from completed writes; an agent response is still not a filesystem guarantee. Existing chat instructions are not retroactively changed. Scratch files remain in that folder when you continue in a project.

Morphise's Quick Chat was independently implemented. The project-free chat and later project-handoff workflow was inspired by [Quick Chat by Shuvadipta Das (@5h0ov)](https://github.com/5h0ov/paseo-quick-chat), whose source is MIT-licensed. No code, assets, tests or prompt templates from that plugin are included. Existing Morphise third-party notices remain in `NOTICE.md`.

<img src="morphise.png" alt="Morphise logo" width="96">

A [Paseo](https://paseo.sh) plugin that reshapes the app: a status-sorted and filterable sidebar view, a kanban task board with reminders, chat notes, a prompt library, a built-in Morphise theme, sidebar rows, workspace header buttons, composer pills and controls, slash commands, Command Center items and New workspace presets. Change it under Settings, Plugins, Morphise; every connected app updates live.

![Morphise in a workspace](assets/workspace.jpg)

What each section does and its limits: [OVERVIEW.md](OVERVIEW.md).

Botwise is optional. With Botwise installed, split and tile navigation ignore the empty anchor left when Botwise moves its chat section above workspaces. This works with the existing Botwise registration and the explicit anchor in Botwise 2.7.1; Morphise does not move or render the bot chats itself.

## Theme and Extras

**Theme** (Settings → General → Theme) picks the app's look: Morphise (the current look) or Morphise Glass. Glass follows Apple's Liquid Glass as [Liquid Glass Design](https://liquidglassdesign.com) describes it for the web: the window behind is near-black with two faint white glows; the sidebar floats on it as one rounded pane of clear, colourless glass (a light tint, a small blur, a lit top rim and a sheen), and the message box and menus are glass too. The chat itself stays a solid dark page, so text always reads on one colour. In Paseo desktop (Chromium) the glass bends what is behind it at the rim, like a lens, through a map drawn for each pane's size; other browsers show the glass without the bend. Reduced transparency or increased contrast in the system settings turns the panes solid. Phones keep the plain Morphise look. A saved Clawd Glass choice from v0.193 opens as Morphise Glass.

**Extras** (Settings → General → Extras) are switches for features ported from other plugins:

- **Project artifacts** (on by default): agents save files they make for a project with `artifacts_save`, and a panel lists them.
- **Folder** (on by default): a file browser with compare and copy between folders.
- **Agent UI cards** (on by default): agents can show interactive cards with `a2ui_render`. Cards already in a chat keep rendering when it is off.
- **Notes pill** (on by default): a **Notes** pill above each chat's message box opens a large dialog with three notes, **Project**, **Workspace** and **Chat**, picked from a dropdown in the dialog's header. Each note is edited in place: the whole note shows rendered, and the line you are on shows its Markdown text. Enter continues a list, tasks have checkboxes that tick with one click, and the note saves every second while you type. The chat's note is the same one the Notes panel shows; the workspace's is stored on the workspace; project notes are one document on the host, keyed by project. The pill shows how many of the three have text ("Notes · 2"). The tabbed pill follows the attach pill of [Contextualise](https://github.com/monarchmaisuriya/contextualise) (the idea only).
- **Phone notifications** (off by default): sends a push to the Paseo phone app when an agent finishes, fails or needs permission. It uses the phones already paired with Paseo and Expo's push service. Two options, both off: **Include subagents** and **Canceled turns**. A Test button sends one now.

The Workbench Calendar was removed in v0.193.0.

## Install

Requires Paseo 0.22.0 or later.

```bash
paseo plugin install github:monarchmaisuriya/morphise-paseo-plugin --ref v0.191.0
```

To update from an earlier version, keeping your settings:

```bash
paseo plugin update morphise --ref v0.191.0
```

## Credits and licences

Morphise includes code ported from fourteen MIT-licensed Paseo plugins and one Apache-2.0 plugin. Each ported file names its source in its first comment, and [NOTICE.md](NOTICE.md) holds each licence in full.

Quick Chat is separately credited above as feature inspiration, not an incorporated code port. Its independent implementation, UI refinements and device preferences add no third-party dependency. See [NOTICE.md](NOTICE.md#feature-inspiration-not-incorporated-code) for that distinction.

| Plugin | Author | What Morphise uses | Licence |
| --- | --- | --- | --- |
| [Chat Polish](https://github.com/lthieu96/paseo-chat-polish) | Hieu Le | Chat rows, merged steps, pictures, HTML pages, diagrams, the optional restyle of Paseo's own items | MIT |
| [Shell Yeah](https://github.com/stevecastaneda/paseo-plugins/tree/main/shell-yeah) | Steve Castaneda | The command runner behind `/run` and the Run buttons, and its output cards | MIT |
| [Quote](https://github.com/keefeere/paseo-quote) | Chechulin Serhii | The bar over selected text in a chat | MIT |
| [Better Paseo](https://github.com/RoundRedDot/better-paseo) | ABorakati | Generated titles (the approach) and the matching rules of conversation search; the Agents view until v0.196.0 | MIT |
| [Project Groups](https://github.com/topar12/paseo-project-groups) | topar12 | "Your groups": the groups model, colours and icons, Remove project | MIT |
| [Harness Stats](https://github.com/kogekiplay/paseo-harness-stats) | kogekiplay | Session stats: the log reader and fold, the pills and the strip (with CC Switch's time-to-first-token approach) | MIT |
| [Activity](https://github.com/koinzhang/paseo-plugins/tree/main/activity) | koinzhang | The Activity tab (metrics, rankings, insights, terminals) and the Tools counts in Stats: the counting rules, read from logs instead of timelines | MIT |
| [Auto-fix](https://github.com/RoryDotGG/paseo-auto-fix) | RoryDotGG | Opt-in PR watcher, event detection, agent follow-ups and status surfaces | MIT |
| [Workspace defaults](https://github.com/seeARMS/paseo-workspace-defaults) | Colin Armstrong | New workspace defaults for New workspace | MIT |
| [Knock](https://github.com/PengDeng-Cyber/paseo-knock) | Peng Deng | Agent tree notifications: the notifier and its tests | MIT |
| [Project artifacts](https://github.com/wlecki/paseo-project-artifacts) | Wojciech Lecki | Project artifacts: the store, the agent tools, the panel and its settings | MIT |
| [Folder](https://github.com/jjayjackie/Folder) | jjayjackie | Folder: the file browser, compare view and transfers, kept whole under `client/folder/`, `server/folder/` and `shared/folder/` | MIT |
| [A2UI for Paseo](https://github.com/joehutchinson/paseo-a2ui) | Joe Hutchinson | Agent UI cards: the `a2ui_render` tool and the card renderer (modified; see `third-party/a2ui/`) | Apache-2.0 |

Workspace splits were inspired by [Panel Split](https://github.com/donghakang/paseo-panel-split) by donghakang. That repository publishes no licence, so no code from it is used.

Phone notifications, and their Include subagents and Canceled turns options, were inspired by [Phone notify](https://paseo.sh/plugins/opennavo/phone-notify) by opennavo. It publishes no licence, so no code from it is used.

Packages Morphise installs on the daemon when their option is used: [pele](https://www.npmjs.com/package/pele) (diagrams, MIT) and [sharp](https://sharp.pixelplumbing.com) (thumbnails, Apache-2.0; its prebuilt libvips is LGPL-3.0-or-later). The optional icon sets are downloaded from npm when picked: Hugeicons (MIT) and Untitled UI (its own licence). Commands that run in a terminal use the `node-pty` that Paseo itself ships (MIT); Morphise does not include a copy.

## Develop

```bash
npm install
npm run typecheck
npm test
```

Versions follow [semantic versioning](https://semver.org): `package.json` holds the version, each release is tagged `vX.Y.Z`, and [CHANGELOG.md](CHANGELOG.md) lists the changes.

### Project-folder icons

Morphise's project headings look for an icon inside each registered project folder. A custom Morphise icon takes priority; otherwise the folder image replaces the letter tile. Hovering or folding a project still shows its chevron.

Discovery checks conventional favicon, icon and logo filenames in `public`, `static`, `priv/static`, `assets`, `images`, `img` and the project root, then bounded `packages/*` and `apps/*` folders. Supported inputs are self-contained SVG, PNG, WebP, JPEG and GIF; ICO-only projects keep their letter tile. SVGs with external resources, styles, scripts or references are rejected. Files must remain inside the registered project root and have a single filesystem link. Discovery is limited to 64 folders, 512 entries per folder, 32 candidates and 256 KiB per input. Accepted images are rasterized to PNG at up to 64px with a four-million-pixel input limit. No remote resources are fetched.

**GitHub avatars** (on, fixed) fill the gap for projects with no folder icon. The daemon reads the project's `origin` remote with `git remote get-url origin`, takes the GitHub owner (for example `pushowl` from `github.com/pushowl/js-client`), and fetches that owner's public avatar from `github.com/<owner>.png`, following only a redirect to `avatars.githubusercontent.com`. Only the owner name and the daemon's address reach GitHub; no token is used, so private organizations may show GitHub's default picture. Avatars are kept under `PASEO_HOME/plugin-cache/morphise/github-avatars` for seven days, a failed owner is not asked again for an hour, and each request has a five-second timeout and a 256 KiB limit. Non-GitHub remotes show the initial. The order is custom Morphise icon, folder icon, GitHub avatar, initial.

**Choose a GitHub avatar as the icon.** A project's **Colour and icon** menu also offers the GitHub avatars of its repositories' owners: its folder's `origin`, each repository directly inside it, and for an independent project each repository it lists (wherever it lives), each owner once, at most 12. GitHub has an avatar per owner (a user or organisation), not per repository, so repositories of one organisation share one choice. Choosing one keeps that owner's avatar as the project's icon, whatever its folder holds; pressing it again takes it off. Avatars are fetched and cached the same way as above.

**Mute inactive rows** (Settings → Sidebar → On this device; on by default) emphasizes only the workspace/chat selected on screen. Chats listed under a workspace follow the same rule: only the open chat (and the chat holding an open sub-agent) keeps full colour, and the others are muted, provider icons included. Background running, waiting, failed and unread rows are muted too; execution/attention state does not imply screen selection. Muted rows are drawn at 60% opacity (fixed), for workspace and Quick Chat rows alike. Inactive web row content is also monochrome unless **Monochrome muted rows** (on by default, just below) is turned off, which keeps muted rows in colour and only fades them; state indicators and New unread tags retain full semantic color and opacity. Hover or keyboard focus temporarily restores full opacity/color. Workspace selection mode keeps every row at full opacity.

Icons are read on the daemon hosting this Morphise installation; projects belonging to another host retain their letter tile. Paseo-uploaded custom icons are not mirrored. Images refresh when the project identity, root or icon revision changes, or the heading remounts; there is no filesystem watcher. Missing, unsupported or unreadable icons retain the letter fallback. Unexpected failures are reported in the plugin/client logs. At most four icon requests run simultaneously, with up to 128 waiting requests, a three-second discovery budget checked between filesystem operations and a one-second decoder processing timeout. A stalled filesystem operation is not forcibly cancelled. No project files or stored settings are changed.

### App rail

The **app rail** (on, fixed) shows the sidebar's navigation as a column of icons on the left edge, so the workspace list starts at the top and uses the full height. Paseo's Settings → Sidebar controls what the rail shows, in the same order: **Header** items (Search, Schedules, Quick Chat, Workbench and other plugin items) at the top, **Footer** items at the bottom: Usage, Tags, Project knowledge and other footer rows, and Paseo's own footer buttons, which Morphise adds to that list as **Add project**, **Hosts**, **Help and support** and **Settings**. All of them share one order, and each can be turned off. Turning an item off there removes it from the rail; moving it up or down moves it in the rail. While the rail shows, Paseo's Search and New workspace leave the sidebar's top row; Search is the rail's own Search item, and Schedules moves from the footer to the rail's own Schedules item (turn either off or move it in Settings → Sidebar → Header), and New workspace stays in the Command Center, ⌘N and each project's plus. Footer items that are not rows, such as the status bar, stay under the list. Each icon keeps Paseo's own button, so pressing it, keyboard focus and the selected state behave as before; the label is hidden visually but stays readable by screen readers, and hovering a navigation icon shows its name at once. Counts appear as a small badge. The window-button area stays full width above the rail. Split and Tiles do not apply while the rail shows.

The rail's look is fixed: 44 px wide, bordered buttons with a 1 px theme border, 14 px icons at stroke 1.5, and a divider line beside the list. The first navigation button aligns with Morphise's workspace toolbar; navigation and footer icons share one centre line.

### Screen header

The screen header is fixed: no divider under it, and its buttons sit 6 px below the window's top edge, with Open in editor, Git, Remind me and the Explorer toggle hidden; their keyboard shortcuts and menus still work. Desktop and web only.

The rail applies only to the docked desktop and web sidebar at least 240px wide. Phones, overlay sidebars and narrow sidebars keep Paseo's layout. Plugin blocks such as Botwise's Bots list contribute one existing icon button rather than disabling the rail. The rail restyles Paseo's own sidebar, so a future Paseo update can stop it applying; the sidebar then shows normally.

### Status dots, source tiles and provider icons

Every chat and workspace status is one mini spinner, the same in the sidebar and on agent tabs: **Running** blue and turning fast; **Waiting on you** yellow, **Failed** red and **Done, unread** green (finished, not yet opened), all turning slowly. Anything else, including a finished chat you have opened whatever its pull request (the row's pull request badge shows that), shows no spinner. A row's source icon is monochrome white; only the spinner carries the status colour. With **Mute inactive rows** on, an inactive row fades as a whole, and everything but its status goes monochrome: text, provider icons and the pull request CI icon turn grey, while the source tile and its status spinner only fade and keep their colour. Reduced motion stops every spinner. On an agent tab the spinner sits on the provider icon's lower-right corner, in place of Paseo's ring over it.

A workspace's **pull request** is the newest one its chats opened or linked, not only the checked-out branch's: chats often open theirs from another worktree. After each chat turn, the daemon looks in that turn's replies and shell output (never your own messages) for a GitHub pull request link in the workspace's own repository, reads its state, review, merge status and checks with `gh pr view`, and keeps it on the workspace. An open one is checked again every 5 minutes and after every turn; a merged or closed one stops. On start, for workspaces with no record yet, it reads each chat's own Claude Code or Codex log on the daemon's computer (its last 16 MB), never Paseo's timeline, which would resume a stored chat. With none recorded, the branch's pull request shows as before; an open branch pull request also shows over a recorded one that is merged or closed. When the pull request is on another branch than the checkout, the Checks panel's request names that branch. The row badge, hover card, Open and Copy pull request, the Checks panel and the status bar all show the same one. It needs an authenticated GitHub CLI on the daemon; without it, the branch's pull request shows.

A two-line workspace row's last line runs across the whole row, under the provider icons, so it has room for the branch name. Its first icon sits centred under the source tile and the provider icons (one or several). With a pull request, everything after the icon is evenly spaced; with only a branch, the branch name starts under the title and message. It leads with the pull request (or, without one, a branch icon): its state icon in the state's colour (green open, purple merged, red closed, grey draft) and its number, then its CI as an icon: a green check when checks passed, a red cross when one failed, a yellow loader while they run, and none without checks. Then, while the checkout has uncommitted changes, an amber pen icon, the branch name, which keeps its own colour, and commits to push and pull as an up and a down arrow with their counts. Every item on the line is the same distance apart.

Each workspace row leads with a **source tile**: where its latest chat came from (an error tracker such as Sentry with a bug, monitoring such as Datadog or Grafana with a pulse line, product analytics such as Amplitude with a bar chart, Slack, Jira, Notion, a pull request review, a branch or repo task, a plain chat, or a Botwise bot run), with its status spinner on the tile's corner. The source is read from the chat's title, then from the links in its first message (read once from the provider's own log, never from Paseo's timeline); Botwise marks its chats exactly. A project's main checkout shows a small home after its name.

Under a workspace row's source tile, very small icons show the providers of its latest three chats, one per chat, most recent first. One-line rows show the tile alone. Each chat listed under a workspace shows its own status spinner on its tile's lower-right corner and its provider on the lower-left. On agent tabs, the status dot sits on the provider icon's lower-right corner.

### Activities and swarms

**Activities** is a tab of the right sidebar: pick it from the sidebar's **+** menu, or use the Command Center ("Open this chat's Activities"). It follows the chat in focus. It shows the chat's state (Working, Waiting on you, Failed, Done) and since when, what it is for, and pills such as "Last tests passed", "1 command failed", "1 of 2 merged", "3 file changes" or "Read only". "Last tests passed" is the last test run the chat made, not a promise about the code: it goes when a file is edited after that run, and it is left out when the command's result cannot be read safely (for example `npm test | tail`). Below that, each block appears only when it has something: **Needs you** (open permission prompts, and questions from the reply with answer buttons that send a normal message to the chat), **Steps** with a progress bar, **Pull requests** (those the chat made, each with its stages: open, CI, review, merged), **Failed commands** with "Ask the agent to fix" and "Copy command" (a failure that happened during a step sits under that step instead), **Evidence** (links to dashboards, logs, traces and CI runs from the chat's messages), **Ready to paste** with Copy, **Started from** (the first message, and its Slack, Jira, Linear or GitHub link), **Recent turns** (the last 10), and **Members** (the chat's sub-agents, each with its state). The tab's title shows how many things need you. Questions, Ready to paste and Failed commands each have Dismiss, which is kept across rebuilds. **Rebuild** reads the chat again.

Pull request stages come from the GitHub CLI (`gh`) on the daemon, at most once in 5 minutes for each pull request while a chat works or the tab is open; a finished turn or Rebuild asks sooner. Without `gh`, the pull request shows without stages. Evidence lists links to Datadog, Sentry, Grafana Cloud, Honeycomb, New Relic, PostHog, Amplitude, AWS CloudWatch, Google Cloud and GitHub Actions runs; a link that carries a key or token, or a public share link, is left out.

When a chat has nothing left to do, **Clean up** offers two things. A plan file the chat wrote and git does not track: **Keep**, or **Move to Trash**. The worktree Paseo created for it: **Remove worktree**, which archives the workspace as Paseo's own menu does. Both removals need a second press within 4 seconds. Remove worktree is disabled, with the reason, while files are uncommitted, the git state is not known, or no branch is checked out; it names commits that are not pushed and other chats that close with it.

In the Morphise sidebar, a workspace's second line says "Permission needed" or "Failed" instead of the latest message. With the helper on, it also says "Waiting on you" with the question, and "Ready to paste" until you open the result. Those two show only for workspaces of the host whose Morphise you use, not for other connected hosts.

Everything except the goal, questions and text to paste comes from the chat's own history. Those three come from the **Activities helper** (Settings, Chat; off by default): after each turn of a top-level chat, a hidden helper agent on the chat's own provider and model reads the chat's first message (up to 2,000 characters) and its latest reply (up to 8,000), with key-shaped text hidden first, and answers in JSON. Its questions stay until a newer reply arrives or the helper is turned off. Text shaped like a key or token (`sk-`, `ghp_`, `xox`, `AKIA`, private keys, long base64) is hidden. Briefs live on the daemon in `$PASEO_HOME/plugin-data/morphise/activities/`, one file per chat plus one for its dismissals, deleted when the chat is archived.

**Swarm.** Ask a chat for a swarm (or parallel agents). It calls `swarm_propose` with 2 to 5 parts, each with a goal, its files and a done condition; nothing starts yet. Activities shows the split, warns when two parts name the same file, and offers each part its own worktree. **Start** creates each part as a sub-agent of the chat, with its model and mode; a part counts as done when a turn completes without ending in a question; when every part is done (or archived), Morphise sends all their results to the chat in one message (after its current turn), marked as the agents' reports rather than instructions. **Finish now** sends what has come in and stops waiting. The proposal shows the model and mode the parts will run with, and warns when that mode runs tools without asking. Worktrees branch from the repository's default branch, so the parts do not get the chat's uncommitted changes. Swarms cost about one agent's tokens per part, on your provider quota. Only top-level chats get the tool.

### Agent work recording

Morphise records turn-start and turn-end observations on the daemon. The sidebar's recorded-runtime label reads them. There is no calendar view: the Workbench Calendar was removed in v0.193.0, and stored records are kept.

Summed agent time includes each parallel agent separately; elapsed coverage merges overlapping intervals. Neither is human labor time or a bill. Null-ID, interrupted, overlapping/restarted observations are labelled uncertain and excluded from totals. A plugin restart cannot credit downtime: unfinished intervals become uncertain at their last recorded observation. Hidden background helpers are excluded when the host reports them; older hosts may not expose every helper flag. Terminal history older than 90 days is hidden and pruned on the next recorded event; storage caps at 20,000 intervals, preserving active records. The view discloses recording start and pruning. Agent-turn wall time can include waits for tools or user input; it is not pure CPU/model time.

Recorded intervals live on the daemon in `$PASEO_HOME/plugin-data/morphise/work/records.json` (default `~/.paseo`). The store validates records, serializes one plugin process's operations, writes an atomic replacement and publishes memory only after persistence succeeds. Corrupt storage reports an error rather than overwriting it. It is not a secret store, encrypted vault or multiprocess database; only visible short agent titles/IDs/timestamps are retained, not transcripts or credentials.

### Quota-aware Dispatch

Every Dispatch start/retry/keyboard launch checks the host's provider-reported quota, with a five-second timeout. Fresh, exact-provider percentage windows at **80% used or higher** show a warning and require **Continue anyway**. A reported 100% is labelled exhausted. The confirmation covers the exact model, source/project parameters and prompt batch, expires after at most a minute and is invalidated by changes. Cancel or leaving Dispatch during preflight starts nothing.

Quota is advisory provider-level data, not a guarantee of the account a future session will use or enough capacity for a task. Undated, over-five-minute-old, malformed, unsupported or failed reports show Unavailable and do not block your explicit launch. There is no credential-file read, new provider login, task-cost forecast, automatic account/model substitution or batch resizing. Provider usage lookups use Paseo's existing authenticated host API.

### Workflow clarity and safe editing


Dispatch shows a selection-time provider quota summary before Start and still performs mandatory preflight at launch. Checking/unavailable remain explicit. High-usage confirmations show the exact immutable model, project/source, destination, mode and selected prompts. Changing choices removes the stale confirmation. The newest preflight replaces older preview data; no model/account change is automatic.

Morphise settings have five tabs: General, Sidebar, Chat, Agents and Controls. A tab with several pages switches between them at its top. **Find a setting**, at the top of General, searches a fixed list of page names and topics, never saved values or secrets; a result shows where the page lives (for example Sidebar › Status bar) and opens it, keeping the draft being edited.

Morphise sidebar status marks expose one consistent state/reason/time explanation on hover and in accessible labels. Workspace time uses host statusEnteredAt unless a manual mark is in effect. Agent snapshots without a genuine state-entry timestamp say Time in state unavailable; last activity is not substituted. Generic reasons explain the state when no concrete error/permission detail is available. Native host indicators are not relabeled by this feature; touch clients retain the accessibility text rather than a hover interaction.

### Sidebar focus and information

The Morphise sidebar's **All / Active / Asking** dropdown supports selecting Active and Asking together. Active is running work; Asking is permission requests, failures and unread results (fixed). Check either or both; matching rows appear once. The menu stays open while toggling groups. All, or clearing the last checkbox, returns to every state. Selections stay on this device.

Tab counts respect search, project, changed-lines and pinned filters but are calculated before the selected tab, collapsed groups and row limits. They count top-level workspace or chat rows, not every nested agent. The former status-filter checklist and Hide done control are removed. Their saved values remain readable for older versions but do not secretly narrow the current sidebar. Non-status filters, grouping, sorting, manual marks, Next and protected rows remain.

Project headings show running, asking and unread summaries while collapsed as well as expanded. Unread rows use stronger text and a New label, without changing saved titles. Workspace second lines prioritize pending permissions/errors over repeated chat titles and URLs. Selected technical metadata uses a separate bounded line, leaving title and state room.

Workspace time reads Working/Waiting/Failed for genuine state durations and Active … ago for observed activity. Missing, invalid or future state timestamps fall back to the normal compact activity age, then workspace creation time when no prompt was recorded. If no valid timestamp exists, the row omits time. A fallback age is never labelled as time in state; tooltips still disclose unavailable state timing.

Hover details remain available. The row's Info action and **Actions → Workspace details** open an interactive, scrollable card with full title/path/branch, state and review information.

Compatibility: current clients can read pre-tab preferences. Rolling back to an older plugin version and saving device settings can discard the new tab preferences because the older schema drops unknown fields; returning to this version then restores defaults. No stored workspace data is deleted by these UI changes.

### Quieter sidebar

Sidebar indicators now stay centered within Paseo's title-line slot, including multi-line rows. Vertical-alignment controls are removed; legacy saved alignment remains readable but has no rendering effect. The sidebar no longer adds Working or No active work filler sentences or their empty lines. Actual permission/error context remains. Focus tabs retain filled selected pills and equal-width blocks with tighter spacing and height.

### Restored second-line context

Workspace second lines again follow v0.55.0: show latest chat context when it is not already listed underneath, retain configured technical metadata on the same second line, and fall back to branch/project where appropriate. Pull-request badges return to the title row. This restores only second-line presentation, not the old tabs, Calendar or time/indicator behavior.

### Latest-message sidebar previews

Workspace second lines show the newest nonempty user or assistant message from the most recently active top-level chat, regardless of whether that chat is expanded below. Tools and reasoning are excluded. The sidebar reads at most100recent timeline entries per mounted workspace, then follows live messages; older messages beyond that page are not searched. A one-line240-character excerpt collapses whitespace and remains literal text, not rendered HTML. Loading, preview unavailable and no recent message are distinct. Existing branch/review metadata remains.

Subscriptions are routed to the chat's own host without falling back to another host. Initial reads wait for subscription readiness; sequence numbers reject older message updates, replacements/reconnects refresh the tail, and unmount/target changes dispose observations. Preview text is not persisted or logged. Sidebar timestamps now show just the compact elapsed time, without Idle/Active/Working prefixes; state meaning remains on indicators/details.

### Native-sized status marks and agent-only response previews

Sidebar focus tabs hide zero counts and use smaller muted nonzero counts. The Search toolbar no longer has vertical separators. Filled equal-width tab selection remains.

Dot-and-ring indicators use Paseo geometry across main/nested rows and every state: a6pxcenter dot,12pxouter ring and1.5pxband. Nested rows retain quieter opacity, not smaller geometry. Starting/working use the host statusDotRunning theme color (with dark/light Paseo-blue fallback); needs-input stays amber, failed red and unread green. Done always shows only the center dot, regardless of legacy rotation choices. Size/color controls are removed; legacy saved size/color values remain readable but do not override the native geometry/theme. Rotation controls remain; default starting/working period900ms. Reduced motion stops rotation. The ring uses a radial mask to preserve the fractional band instead of browser-rounded CSS borders.

Second-line previews now use assistant messages only, never a newer user prompt. Live assistant timeline events are chunks: the reader assembles them using message identity/order before cleaning formatting. The preview starts at the response beginning and truncates at a word boundary when possible; it is not a summary. Historical assistant chunks are assembled consistently. Original messages/titles are untouched; previews remain memory-only. A single oversized unbroken token is capped at the existing character budget.

### Workspace provider and 24-hour runtime line

The sidebar has one Settings control for grouping, sorting and filters; the separate Filter button is removed. Active-filter tags and Clear filters remain. Tab counts are quieter, positive-only text; filled equal-width tabs remain. Done's center dot now uses the same6pxsize and full opacity as the other center dots (its color remains muted and it has no ring).

Two-line workspace rows show the latest chat's provider icon below the state mark, reusing the same selected reference as the message preview. Known provider artwork is bundled; unknown providers use a generic CPU glyph with an accessible provider name. A missing parent can promote an orphan chat in the existing tree; the provider and preview intentionally stay on that same reference. One-line mode does not add a provider row or runtime strip. On web and desktop, each agent tab in Paseo's workspace tab strip draws its provider icon in the same provider colour as the sidebar rows; unknown providers, provider subagent tabs, terminal and file tabs, the status ring and dot keep Paseo's colours, and turning Morphise off restores them. Native iOS and Android tabs are unchanged.

Below the time, a compact line shows the last24hours of **summed recorded agent runtime** in hourly samples, newest at the right. Parallel agents add independently, uncertain intervals are excluded, and durations are clipped to the actual fetched snapshot. The vertical shape is scaled per workspace, not an absolute comparison between workspaces. Hover/accessibility text gives total, snapshot time and coverage limits. Incomplete coverage with no confirmed runtime is unavailable, not a flat zero; observation gaps may still exist even for recorded-zero samples. This is not human work time.

One shared work-record read refreshes per minute while the sidebar is mounted; rows do not each read history. Same-host in-flight reads finish before another refresh; old snapshots retain their actual cutoff. Host switches ignore old results. Remote workspace history is unavailable from this installation rather than looking up a local workspace with the same ID. Loading/read errors show an unavailable mark. No new recording, transcript reads, title writes or server data formats are added.

Quick Chat list titles use a single line with a trailing ellipsis only when the available width truncates them. The stored title and accessible Open label remain complete; Chat info continues to show the full title.

Sidebar focus tabs use a full-width segmented surface with equal-width segments, inset filled selection and positive-only `· count` labels. Each Search-toolbar control has a rounded border with transparent resting background; hover, keyboard focus and open/selected state add fill. The separate Filter button remains removed. These outlined styles are opt-in so other plugin controls retain their existing appearance.

### Compact sidebar activity and hover controls

The runtime chart is replaced by a compact recorded-runtime label such as `18m / 24h` or `2h 10m / 24h`, with `~` for partial coverage. Zero, loading, failed and unavailable totals allocate no inline activity mark. Hover text retains runtime/parallel-agent/freshness/coverage context. On two-line workspace rows, hover and keyboard focus replace the time/activity area with a two-by-two action grid: Pin and Archive above Info and Menu. Archive still requires two presses and retains the local-work warning; a hidden Pin preference leaves the upper-left slot empty.

Tabs have no enclosing border or fill; only the selected segment is filled. Their8pxouter insets align with the Search toolbar. The toolbar has8pxspace above and below; Search and icon buttons use the same control height. Existing outlined-control hover/focus/open behavior remains.

Quick Chat row display now caps at60characters when its content surface is narrower than640px, otherwise120characters. Character-shortened text ends in an ellipsis; a narrower actual row can ellipsize sooner. Full saved title remains in Chat info/accessibility. This is Morphise-only: titles already shortened upstream cannot be recovered, and no Paseo source or stored title is changed.

### Understanding workspace activity details

`~9m / 24h` means nine confirmed recorded agent minutes in this workspace during the rolling24-hour window, with incomplete recording. The tilde is a coverage warning, not an estimated-runtime calculation. The sidebar rounds its compact minutes down; details show a human-readable recorded duration. Parallel agents add separately and can exceed24hours in total. Uncertain/interrupted records are excluded; this is never human work time.

Workspace details separates current state/actual age source, Agent activity and Workspace. A fixed header keeps the title and close control above the scrolling body. Agent activity explains the total and window, with **How this is counted** revealing partial-recording causes, parallel counting, excluded uncertainty and snapshot cutoff. The cutoff is captured before the read, not its completion; activity updates about once per minute. Workspace facts are grouped without duplicate branch/review lines.

Two-line workspace rows reserve the2x2action-grid height even while controls are hidden, so hovering or keyboard-focusing a row does not push the rows below it. The action grid uses the same vertical insets as the resting content; longer actual content can still increase a row normally.

### Agents and precise recorded activity in Info

Explicitly opening workspace Info adds Agents & usage: parentless chat/subagent/working counts; project-wide open workspace count on the same host (including background); expandable agent names, providers and models. Latest-chat token usage is read once per opening, only on this installation host with Stats enabled. Values cover the provider session lifetime, not24hours or every chat. Input includes cache reads/writes; total=input+output, never cache added twice. Partial/unavailable/error readings stay explicit; reopen Info to refresh. Passive hover never reads token logs.

Recorded activity now preserves seconds below one hour (`9m54s /24h`) rather than flooring9m54s to9m. A trailing `*` denotes partial coverage, not an estimated duration. Current measurements cannot reconstruct unobserved work or work before recording began. This is precision of the recorded subset, not a claim of complete accounting. Runtime sums and recording remain unchanged.

### Hover summary versus full Info

Hover popovers stay short: the workspace title and state, its reminder, sourced age and compact recorded activity, then its project, branch (with uncommitted changes, commits to push or pull and changed lines), pull request and checks, chats and sub-agents, services, labels, last prompt and creation time, and folder, each only when it applies. They never mount token stats, agent/model lists or detailed calculation help. Clicking Info opens the full fixed-header view. Agents/models are always visible there, without a Show/Hide toggle. Counts, provider/model/state, lifetime token input/output/cache/turns, activity scope/coverage/window, host/path/Git facts use consistent wrapping label/value rows. No information is removed from full Info; the activity calculation explanation remains expandable. Tokens are still one-shot/latest-chat/host-and-setting-gated.

Compact row runtime uses `~9m / 24h` again: no seconds, no trailing asterisk. Detailed Info retains the existing detailed-duration precision. The tilde indicates incomplete coverage, not an estimate of unobserved work.

Quick Chat sidebar entry shows a live positive count of owned top-level chats on its host in any non-Idle/Done state: starting, working, permission needed, unseen failure or unread completion. Each chat counts once, even when running and requesting permission; archived chats/subagents/helpers/other-host chats are excluded. Zero is hidden. The count uses existing live SDK snapshots, not polling or transcript reads.

Quick Chat list rows also show their live same-host state with the shared status mark: Starting, Running, Needs permission, Failed, Finished/unread or Idle/Done. Archived rows say Archived and missing live snapshots say State unavailable rather than assuming idle. State remains visible when optional Project-free descriptions are hidden. No new polling or transcript reads.

Desktop/web upper sidebar navigation uses toolbar-consistent rounded theme borders, transparent resting backgrounds and hover/focus/selected fill. Applies to built-in and plugin navigation rows while preserving trailing controls/counters; removes only the navigation group bottom divider. Window controls, workspace-list controls and footer remain unchanged. Implemented by Morphise styling only, no Paseo edits. Safe discovery requires at least two built-in navigation rows; reduced/plugin-only or unsupported layouts remain untouched. Disabling/unloading Morphise removes owned tags/styles and restores the original divider. Host-internal DOM structure is version-sensitive; native iOS/Android unchanged.

Use **Look → Sidebar navigation → Outline navigation and remove divider** to switch the entire upper-navigation treatment on or off (default: on). Turning it off restores the existing navigation styling, including the divider. This also handles the line painted by Morphise window styling; footer dividers remain unchanged.

Upper navigation also offers **Icon and text alignment: Left / Center / Right** (default Left) and **Button appearance: Empty / Filled** (default Empty). Icon and label move together inside the main button; trailing counts/actions stay fixed. Empty buttons gain theme fill on hover/focus; Filled buttons use theme fill at rest and a stronger theme mix on hover/focus. Selection has an inset mark and keyboard focus has an outline. Disabling navigation styling restores original layout while keeping the saved choices. The named `sidebar-nav-separator` in the shipped Paseo scroll layout is hidden only beside a recognized navigation group, and restored when disabled or unloaded.

**Navigation layout** offers Stacked (full-width rows), Split rows (first two visible entries share equal columns, remaining entries full width), and Tiles (first and last visible entries full width, middle entries in up to three columns). Placement follows visible order, not entry names. One Filled/Empty choice applies to all entries. A single entry stays full width; two entries in Tiles are both full width. Unsupported multirow plugin slots retain ordinary rows rather than flattening custom content.

The workspace toolbar uses a transparent **All / Active / Asking** dropdown instead of its former Search field and tab strip. Active and Asking are independent checkboxes; selection marks lead each row, counts align at the right, and All/reset is separated from the selectable groups. The combined label counts matching rows once. Existing status labels and enabled choices still apply. Workspace text search is no longer applied; Dispatch, Settings and Next actions remain beside the dropdown.

Split rows and Tiles stretch recognized nested plugin row wrappers to their assigned cell width, including Quick Chat and Workbench. Grid spacing replaces nested horizontal wrapper inset; main-button padding and trailing controls remain intact.

Navigation grid slots explicitly establish a box even when Paseo plugin boundaries use `display: contents`; native slot flex direction is preserved for compact-sidebar close controls. Verified with the shipped client on an isolated temporary daemon.

Tiles default to a compact 48px minimum height with 11px labels. Under **Look → Sidebar navigation**, select **Tiles** to reveal **Tile height**: 38, 42, 48 (default), 56, 64 or 72px. Long labels may grow to fit. The first and last full-width rows in Tiles are 36px; tile-height changes do not affect them.

Incomplete tile rows fill the navigation width: one tile spans the row, two share equal halves, and three share equal thirds, with consistent 8px gaps. The final wrapped row follows the same rule. Tile height, centered icon/label layout and full-width edge rows are unchanged.

The lower status dropdown and its adjacent action buttons are Filled (fixed), with the theme surface and stronger open/active feedback. Hover-only shortcut hints on Search and New workspace are hidden while navigation styling is enabled, avoiding hover-driven resizing and uneven alignment; keyboard shortcuts and plugin counts/actions remain unchanged.

In Tiles, positive Quick Chat/Workbench counts appear as minimal numbers beside the icon, with the label centered below. Other layouts retain their normal trailing count placement.

Quick Chat handoff destination search matches normalized words across workspace title/path and project name/root, including hyphenated project names. Results show project identity and include all eligible open-workspace pages, not archived/background/internal workspaces or arbitrary folders. The picker checks source readiness and explains active-reply/permission/archive blockers before preparation. Use **Open source Quick Chat**, resolve the blocker, then **Refresh destinations and readiness**. Server checks still reject unsafe or changed sources before preparing/creating.

Quick Chat can also prepare context for a **New workspace in a registered project**, including projects with no open workspaces. Git projects default to an isolated worktree with an editable base ref (HEAD by default) and a displayed generated branch. **Same project folder** is available for shared-file workspaces and is clearly labeled. Preparation creates nothing; confirmation creates the workspace and first agent together. The original Quick Chat and scratch files remain unchanged. Recovery uses preallocated identities and never blindly recreates a partially confirmed workspace.

Quick Chat handoff uses separate **Existing workspace / New workspace** choices, one searchable compact destination list, and one **Review context** action. Selecting a row creates and sends nothing. Project creation settings appear once below the list. Search, refresh and destination-type changes clear selection so a hidden or stale choice cannot be reviewed accidentally.

### Sidebar colour

### Loading more remote tasks

GitHub pull requests/issues and Jira tickets load one batch initially. **Load more** appends the next service-provided batch while keeping earlier rows. The footer shows the loaded count and, for GitHub, the reported total. Failed continuation keeps existing rows and offers **Retry loading more**. Refresh restarts at the first batch; switching search, filters, sprint, account or host isolates the list. No background fetch-all loop runs. Duplicate items update in place rather than appearing twice.

The selected query still applies: GitHub includes items involving the logged-in account, and Jira uses its selected tab/sprint. No next token means no further batch for that query, not all possible account content. GitHub Projects retains its separate explicit 100-project/item limit. Vendor permissions and search limits still apply.

The Morphise theme's sidebar colour (#0E0E0E) applies on desktop/web while that theme is selected in Paseo Appearance. It does not require Restyle Paseo. Switching themes restores the host colour. The override paints on activation and updates with theme changes; no host Appearance settings are written by Morphise.

### Recent sidebar activity

Workspace rows keep their title, message preview and metadata on separate lines when present. Enabled branch, divergence, diff, service and label details remain visible in wrapping metadata groups. Counters stay on one baseline; activity time and recorded runtime share a trailing column. More information can make a row taller rather than squeezing or removing details.

A reminder shows as a small alarm just before a workspace or chat row's time on its first line: muted, orange once due. Its date and time are in the row's hover card. On a muted row a due reminder keeps its colour. Code-block Copy and Run keep separate hit regions even after copying or when translated; Run confirmation uses a separate line so Copy remains accessible.

Each workspace line allocates its own trailing space: the title reserves only its age label, the message preview reserves its runtime, and the Git metadata reserves its reminder. An 8 px gap separates content from each trailing label; a wider runtime no longer reduces the title's available width.

Git metadata keeps the branch and explicit “to push” / “to pull” counts in one group, shrinking the branch first instead of orphaning a count on another line. Long metadata has wrapping hover tooltips and full values in keyboard-opened details; the workspace accessible name includes branch, sync, labels and services. Multi-line rows use one compact trailing action menu, revealed on hover/keyboard focus and always visible on touch instead of reserving an empty two-button column. Details, Pin and two-step Archive remain in the menu; hover/focus does not reflow following rows. No empty preview line is reserved when neither preview nor recorded runtime exists.

The sidebar lists recent activity first, over the last 7 days (fixed). Chats use their recorded activity/update timestamps. Workspaces also consider creation, last prompt, status change and observed activity/use, plus activity in their agents. A missing/invalid timestamp is not treated as recent.

Older entries fold under each group's **Show more**, which reveals the full group. **Show less** folds them again. Counts still include older entries; nothing is archived or deleted. Running/initialising entries, protected waiting/failed rows, pinned workspaces and the currently open row stay visible. Existing row limits still cap other recent rows. A group with only old entries retains its heading and Show more. The window is reevaluated with the sidebar's minute clock and live snapshots. This is a device preference in Morphise's replacement sidebar; it does not alter Paseo's native sidebar or another device.

### Bottom status bar

Open Morphise settings → **Status bar** to change it. It is on by default and saved on this device; a device that saved it off keeps it off. On desktop/web at least 900 px wide, a 24 px full-width bottom band reserves space beneath the application. Narrower windows and browsers without the Popover API use the sidebar footer. The iOS and Android apps never show the bar. Keep the Status bar footer contribution visible in Paseo's Sidebar settings, because that contribution owns its lifetime.

Its items and look are fixed: usage, keep awake (Mac), branch, pull request, uncommitted changes and today's tokens at the left, agent ports and the connection at the right, icons with text, a top border, and a 60-second usage refresh; unavailable readings are hidden, and a press opens an item's details. Lower-priority readings move into More when space is limited.

**Agent ports** counts the TCP ports agents started on the daemon's computer (`lsof`; macOS and Linux): a process running inside an open workspace's folder, or one an agent started. Paseo's own processes never count. Click it for the list: each port with its process, workspace and command line, rescanned on open. Hover a row for its stop button, which sends that process SIGTERM after a fresh scan confirms it still holds the port.

Status readings use muted labels/icons and stronger numeric values; Muted text also quiets the values. The trailing group stays anchored beside settings even when the leading group is empty. A healthy connection uses a small status dot and host name, retaining the full connection state in its accessible label and details. When a visible global quota reading is available, the duplicate native sidebar usage summary/shortcut is hidden; it returns when the global reading is unavailable or disabled. Dispatch and Next needed sit beside the sidebar status filter; secondary list settings and New group stay in its menu without duplicate Dispatch/Next entries.

Readings are scoped to the contribution's selected host: app-reported connection state and fresh named provider quota windows when the host exposes them. **Keep awake** (when the daemon runs on a Mac) opens three choices, Off, Caffeine and Cocaine, with what is on now at the top; the bar shows it too. The choice is remembered: after Paseo or Morphise restarts (a reload, an update), Caffeine comes back by itself, and Cocaine comes back as Caffeine with a **Turn Cocaine back on** button, because it needs your password again.

- **Caffeine** keeps the screen and the Mac awake while the lid is open. It runs macOS's `caffeinate -d -i -m`, tied to Morphise's process, so it ends when Morphise or Paseo stops. No password.
- **Cocaine** also keeps the Mac awake with the lid closed. Closing the lid sleeps a Mac whatever `caffeinate` says, so this turns system sleep off with `pmset -a disablesleep 1`, which needs root: macOS asks for your administrator password each time you turn it on. A small guard then turns sleep back on (`disablesleep 0`) as soon as you turn Cocaine off, Morphise's process ends for any reason, or the Mac is on battery below 10%; if the lid is closed at that point, it puts the Mac to sleep. A closed Mac's screen stays off. Note that `disablesleep` is not in Apple's `pmset` manual, so a future macOS could change it.

**Branch**, **Pull request** and **Uncommitted changes** read the chat on screen: its Git branch with commits to push and pull (such as `fix ↑2 ↓1`); its workspace's pull request with its state, merge conflicts and CI (such as `#1017 open · conflicts · CI failed`, details listing the failed checks); and the lines added and removed but not yet committed (such as +2.1k −110). **Tokens today** adds the input (cache reads and writes included) and output tokens since local midnight from the Claude Code and Codex logs on the daemon's computer, as the Activity tab reads them (for example `240M today`); other providers' chats are not counted, and its details say how many chat logs are read so far. Offline/malformed/stale data is unavailable, not zero. Usage polling pauses while hidden or offline. Details include host, source and quota timestamps. Application memory and generic CLI update counts have no supported source; their optional placeholders start hidden. No automatic update/install, credentials, vendor mutation or remote writes are involved.

The web adapter uses a manual top-layer popover without moving React-owned nodes or changing sidebar transforms. Disable, navigation/unmount and reload remove its owned stylesheet and popover attribute, restoring the host root height. The global layout adapter relies on the host's `#root` container; unsupported layouts retain the footer presentation. Native runtime rendering has not been verified.

Workspace action popovers group details, copying, organisation, follow-up and external links with separators. Archive remains a two-step action at the end; no actions are removed. On pointer devices, the row uses its full available width at rest: the menu and its occupied width exist only on hover, keyboard focus or while open. Touch layouts keep the control visible.


## Agent tree notifications

**Agent tree notifications** (Morphise settings > Agents) are on by default. When on, the daemon sends one notification when an agent and its subagents on the same host are all done, instead of one each time a parent pauses to wait. It stays quiet while subagents still work, skips turns that end with only tool calls, and flags a turn that sits in running for a few minutes. Turn off Paseo's own Agent finished notification while this is on, or a finished agent is announced twice.

## Workspace splits

Command Center actions in a workspace: **Split right** and **Split down** open the focused tab again beside or below it; **Move tab to a new split on the right** and **Move tab to a new split below** move the focused tab into a new split; **Focus next split** cycles through splits; **Close split** closes the focused split (never the last one). They use Paseo's public workspace layout API. Panels from other workspaces are not offered.

These actions, **Open Tasks** and **Open today's tasks and reminders**, can be assigned keys in Paseo's **Settings → Shortcuts → Morphise**. No default shortcuts are assigned. Their existing Command Center entries run the same registered actions.

## Back and Forward

With Morphise's sidebar view selected on the desktop app, the sidebar's top row (beside the window buttons, across from the collapse button) has **Back** and **Forward** buttons. They step through the chats and workspaces you opened in this window, like a browser's history, up to the last 50. Paseo has no navigation history for plugins, so Morphise keeps its own from what the sidebar shows as open; the history starts fresh when the app reloads. Phones keep Paseo's own header.

## Link icons

On desktop and web, links in replies and Markdown previews get a small mark before them: the **website's own icon** (its favicon) for web links, and for paths a folder or a mark for the file's type (code, text, image, video, audio, archive, spreadsheet, script, secret, config, data or font). Every mark is drawn in the same text-sized box, aligned to the words; for a link shown as inline code it sits inside the code chip. The daemon fetches a site's icon once (the icon its home page names, else `/favicon.ico`), only from public hosts (every redirect is checked before it is followed, at most 5), at most 256 KiB, real images only, and keeps it for a week in Morphise's cache; a site with no icon keeps a globe. Until an icon arrives, or when a site has none, about 140 well-known sites (GitHub, Anthropic, Google, Python, Shopify, Stripe, Brevo, Docker and more) show a bundled logo and others a globe. **Icon style › Matching text** draws every mark in the link's colour and fetches no site icons. The link text, address and clicks are unchanged. Turn it off in Settings › Chat › Messages › **Link icons**. Phones draw Paseo's links natively and get no marks.

## Workspace browser

Paseo's desktop app has a browser in each workspace. Morphise opens pages there:

- **Links open in the workspace browser by default** on the desktop app: HTML pages from chats, links inside pages, pull requests, CI runs, dev servers (**Open <service>** in a sidebar workspace's menu), task and attachment links, and links in command output. Change it in Settings › Chat › Pages › **Open links in** (Paseo browser or System browser). On the web and phones, and for links that are not web pages (such as `mailto:`), they open in your system browser. Links in Paseo's own chat messages follow Paseo; right-click one for **Open in Paseo**.
- Command Center, in a workspace: **Open a page in the workspace browser** (type any address, such as localhost:3000), **Open dev server in the workspace browser** (the first running service with a web address), **Recent browser pages**, **Move browser tab to a split on the right** and **Focus browser tab**.
- **Recent pages** lists the pages Morphise opened on this device, newest first, plus the browser tabs open in the workspace. Paseo keeps the history of pages you reach by clicking inside a browser tab and does not share it with plugins, so those are not listed.
- Settings › Agents › **Workspace browser** (off by default) asks agents you start to check a user-interface change in the workspace browser before saying it is done. It needs Paseo's browser tools, under Settings › Host › Tools & prompts.

Plugins cannot add buttons, menus or scripts inside a browser page; Paseo does not offer that to plugins.

## New workspace defaults and branch cleanup

**Branch cleanup** is in Morphise settings and the Command Center; search for branch or cleanup. The earlier Remembered bases feature was removed in 0.123.0 in favour of New workspace defaults; its saved mappings are no longer read.

**New workspace defaults** set up New workspace for each project: a Git project starts in New worktree off its primary branch, or the checkout mode and base you last chose for it; a plain folder starts in Project directory. A pull request, a named new branch or a branch picked while the form loads wins and is not saved. Choosing the primary branch saves no base, so the project follows its primary branch if that changes. Preferences are kept per project in Morphise's plugin data folder on the host. See and reset each project's saved choice in Morphise settings, General › New workspace.

Branch cleanup reads registered Git projects, last commit/date, upstream state, worktree use and merge reachability relative to origin/main. Missing origin/main is Unknown, not merged. Squash/rebase merges may appear unmerged. Main/master/dev/development/stage/staging, symbolic refs, worktree branches and live-upstream branches cannot be selected. Nothing is preselected; use individual, project or all-eligible selection. Review freezes the exact project/branch/commit list; confirmation warns that unpushed commits may be lost and archived workspaces may become unrestorable. Cancel does nothing.

Only confirmed local branches are deleted. The server resolves projects on its own host, refreshes eligibility and compares the reviewed commit before each `git branch -D -- <name>`; Git retains its worktree/rebase/bisect protection. This is not an atomic compare-and-delete: an external Git ref update after the final check can race. Do not change refs/worktrees concurrently with cleanup. Remote branches, workspaces and files are not deleted by this feature. Per-branch outcomes remain visible; timeouts are unconfirmed, never automatically retried. Inspect and refresh before trying again. Rolling back Morphise cannot restore deleted branches. Tests delete branches only in disposable synthetic repositories.

Auto-fix observes background-workspace agents but retains owned-chat/helper filtering and adds its pill only when workspace metadata confirms Git. Non-Git and unknown workspaces have no Auto-fix pill.

With Morphise’s sidebar selected, workspaces remain the main stretching area. Quick Chats, Reminders and sidebar Steps use inset, rounded, borderless headers; empty Reminders/Steps headings stay hidden. Folded Steps keeps its existing plan observation alive. **Settings > Plugins > Morphise > Sidebar > Sidebar sections** provides Move up/down controls around the Main list. Order stays on this device, survives reload and retains missing sections' positions. New registered sections append. Header titles have no hover tooltip; +, open and other shortcut tooltips remain.

Reminders is first below the main list. Every auxiliary section header uses the same small bold title with its count in a pill beside it. The Reminders section always stays open (fixed), so due reminders stay in view.

Botwise 2.10.6 or later places its existing live body into Morphise’s ordered Bots slot on desktop/web. Without that slot it retains its normal placement; older Botwise remains below Morphise but cannot follow arbitrary saved order. Native external Botwise placement is unchanged. External sections opt in with a unique lowercase hyphenated ID in `data-morphise-sidebar-section` (at most 100 characters; built-in IDs reserved). The adapter discovers these sections, places their existing bodies into matching ordered slots and restores their original parent on cleanup. Providers must support this optional movement and retain their own lifecycle cleanup. Future Morphise secondary sections use the shared accordion shell. Ordinary app-rail shortcuts/footer controls are not converted into sections.

## Machine cleaner

**Machine cleaner** (a sidebar header row, or the Command Center) finds the disk space Paseo and developer tools leave behind on the daemon's computer and removes only what you tick and confirm. Opening it runs a quick scan of Paseo's own leftovers, then a deep scan of developer and app caches, large files and folder sizes; each part shows as it finishes, scans continue when the screen closes, and reopening shows the last result.

It finds worktrees under Paseo's worktrees folder that no workspace or agent uses, workspaces whose folder is gone, plugin copies and data Paseo no longer loads, local branches whose upstream was deleted and that are merged, old daemon logs and config backups, abandoned plugin install folders, about twenty developer caches, app caches (`~/Library/Caches` on macOS, `~/.cache` on Linux) and files above a size you set in the folders you set.

Nothing is ticked after a scan. A cleanup re-checks each item and skips one whose risk changed since you confirmed it. A worktree is never removed when Git cannot read it, when it is locked, or when `git worktree remove` refuses, and is never deleted recursively; branches use `git branch -d`; broken workspaces are archived through Paseo with no files touched; caches must sit under your home folder, not behind a symbolic link, and are emptied while their folder is kept; large files go to the Trash. Excluded paths protect their folder and every parent. Sizes are estimates: pnpm and Bun caches are linked into projects, so clearing them can free far less than their size. It does not empty the Trash, touch Docker, or change caches that need administrator access. Settings (Settings › General › Machine cleaner) are stored for the host. Adapted from Machine Cleaner by dutchakdev (MIT, see NOTICE.md).

**Select all** above the list ticks every item shown, after the category and the search, never hidden ones; **Select safe only** ticks just the items rated safe, and each group's header ticks its whole group (half-ticked when only some are).

**Scheduled cleanup** (under the list, off by default) runs daily or weekly on the daemon and removes only the kinds you allow: old logs and backups, developer caches, and empty worktree folders, and of those only items the scan rates safe, each checked again first. Worktrees with files, branches, plugin copies, broken workspaces and large files are never scheduled. Run now runs it at once. Each run is recorded before it starts (in Morphise's plugin data folder), so a crash is not repeated. After the daemon starts, a schedule waits until an app connects, because the scan needs Paseo to know which folders are in use.

## File links in agent replies

Paseo opens a file an agent names in a reply by its path. A path relative to the workspace that is not directly under its folder is found by a search that stops after 20,000 entries, so in a workspace that holds several repositories or worktrees the link can say "No file found" even though the file exists. Morphise asks every agent to write absolute paths, which Paseo opens with no search. It applies when an agent opens or resumes; replies written before keep their links.

