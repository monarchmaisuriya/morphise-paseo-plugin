# Activities: less clutter, same features

Date: 2026-12-25 13:03

## Problem

On a long chat the Activities panel filled the whole height: every pull request drew its stage bar, every failed command showed three buttons, and facts repeated. Three facts were also wrong: pull requests the chat had only read in a printed file, "Last tests failed" after a later passing run, and "No file edits" on a chat that edits through the shell.

## Decisions

| Decision | Reason | Rejected |
| --- | --- | --- |
| One folding header for the brief's blocks | Two header styles made the panel uneven, and only two blocks could fold | Tabs inside the panel: they hide what needs attention |
| A block opens or folds by itself until a person chooses | The useful default changes as the chat moves on | A stored setting per block: more state for little gain |
| "Needs you" never folds | It is the reason to open the panel | |
| A pull request is one line with one word; stages show by themselves while it is unfinished | A merged one has nothing left to say | Removing the stages |
| A failed command is one line that opens; failures of earlier turns start folded | They say nothing about how the chat stands now (the same rule as the "commands failed" fact) | Dropping old failures: they may still matter |
| Pull requests come only from `gh pr create`, `new` and `edit`, the commands that print the link | Any other command's output is text the chat read | A list of repositories to ignore |
| Say nothing when no file edit was seen | The shell can change files unseen, so "none" cannot be known | Guessing edits from shell commands |
| A test run inside a loop or condition is a run whose result is not known | Its exit code is not the tests' exit code | Ignoring it, which kept the older result |

## Limits

- The workspace pull request in the Morphise sidebar still reads any command output and replies, limited to the workspace's own repository.
- A pull request the chat only merged is not listed: `gh pr merge` prints no link.
- A chat stored before this change updates on its next turn or on Rebuild.
- A pull request opened without `gh` (a website, an MCP tool) is not listed.
- A command that prints a file and also runs `gh pr create` still adds the file's links.
