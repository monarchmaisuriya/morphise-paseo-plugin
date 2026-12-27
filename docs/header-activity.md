# Activity beneath status

Status: verified; shipping v0.226.5. Minimal/autonomous.

Remove the Now card and repeated latest prompt. The header shows one quiet activity line only while the brief reports working and the latest tool has a known shell/read/edit/write/search/fetch description. Unknown tools, internal raw tool names and short prompts add no line. A new prompt or unknown tool clears prior activity; initial history obeys the same rule. Completed known tools retain past-tense wording while the turn continues; idle or waiting state hides the line.

The shared actionLine formatter owns the eligibility rule. The existing timeline subscription remains the single source. Saved card order drops the retired now key through the existing unknown-key normalization; other cards keep their order. Delete the unused NowCard component rather than hide it.

Verification: action formatter tests, saved order tests, Activities browser suite at narrow/compact/desktop widths, typecheck, and workspace-browser inspection. Review the remaining history read versus live-event race. No data migration or permission change. Rollback: revert this source change. Release/install not yet performed.

Review found two inherited stale-activity issues: timeline reset did not reload activity, and unrelated assistant text suppressed the initial read. Both now use an activity revision: reset clears/reloads; only activity-changing events invalidate the pending read. Browser regressions cover both paths.

Final checks: 19 tests passed across 3 files; typecheck and git diff --check passed. Workspace browser at 360px showed the known activity under Working, no Now card, no horizontal overflow, and no activity line after an internal Steps tool event. Current installed Morphise remains v0.226.4.

Approved shipping: commit/push compact-header-activity, merge its pull request into main, publish v0.226.5 and update installed morphise through the supported updater. No daemon restart. Origin/main matches the task base; repository hooks and deployment records are empty.
