# Activities: readable text and clearer blocks

Date: 2026-12-25 13:38

## Problem

- Replies are Markdown, but the panel shows their source: `**Bottom line:**`, `## Heading`. The daemon also joins all lines and keeps 160 characters, so there is nothing to open.
- Failed commands look alike: a row starts with `cd /long/path` or a variable, and the error shows only after a press. The stored command is only its first line, so "Copy command" can copy the wrong text.
- "Last tests failed" stays after a passing run when that run's command also writes a file from a heredoc whose text has an apostrophe. `split` in `shared/test-run.ts` reads the apostrophe as an opening quote and hides every later command.
- Blocks are separated by space only, so it is hard to see where one ends.

## Decisions

| Decision | Reason | Rejected |
| --- | --- | --- |
| One-line places draw bold, code and link names; opened text uses Paseo's own Markdown renderer | A two-line preview cannot hold headings or tables; opened text looks as in the chat | The full renderer everywhere: headings and lists do not fit one or two lines |
| The daemon stores up to 2,000 characters of each reply with its line breaks | A turn can then be opened in place | Reading the timeline on each press: a second request, and old turns may be gone |
| A failed command shows its telling part and its error line; opened, it shows the command with its lines | The row says what failed without a press | A longer cut: a leading `cd` still hides the rest |
| Heredoc bodies are taken out before the command is split, in `split` itself | Every reader of a command goes through it | Handling it only in `runsTests` |
| Blocks sit in hairline frames with an icon, on the panel's own background | Shows the groups and keeps the background equal to the other panels | Filled cards: a second background colour |

## Parts

- [x] `shared/test-run.ts`: heredoc bodies
- [x] `shared/markdown-text.ts`, `shared/command-title.ts`: text helpers
- [x] `shared/chat-brief.ts`: `reply`, `title`, line breaks kept
- [x] `client/activities-parts.tsx`, `client/activities-panel.tsx`, `client/activities-clean-up.tsx`: layout
- [x] Browser test at 300, 390 and 1280 px, full suite, CHANGELOG, README

## Limits

A brief stored by an earlier version has no full replies: its turns show a clean preview and cannot be opened until the chat's next turn or **Rebuild**.
