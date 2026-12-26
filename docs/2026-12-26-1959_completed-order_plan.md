# Order Completed by the time shown on each row

Activity sorting compares workspace prompts and activity, while Completed shows the status start or only the listed chat's time for a workspace active elsewhere. The first sorted row places its project. See client/sidebar-view.tsx lines 1254, 2201-2220 and shared/arrange.ts lines 100-132, 183-195.

Reproduce two projects with opposite prompt and completion times, then a running workspace with an older finished chat. Use one timestamp selection rule for Completed activity sort and row display. Include only finished members when a workspace visits Completed. Use the same choice in the section summary. Respect manual marks, invalid or future dates, pins, explicit non-activity sorts and other sections. Keep existing project grouping. No settings or storage changes.

Check a live reorder without remount, independent project headings, a split workspace and explicit sort precedence in the browser. Run relevant tests, typecheck and full suite. Review the diff before release. Restore the previous release if the order regresses.
