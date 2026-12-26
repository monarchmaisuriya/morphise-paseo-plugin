## RCA: Completed could place older projects first

**Bottom line.** Activity sorting used workspace prompts and activity even when the visible time came from a status change or from a different subset of chats. A project's first workspace determined where its heading appeared.

**Where we are.** The sidebar browser regression passed. The release checks track the complete suite separately.

**Need from M.** Nothing.

- **Impact.** Completed could place an hour-old result ahead of an 11-minute result. Frequency and duration are unknown. The reproduction used two synthetic projects.
- **Cause.** The original comparator in shared/arrange.ts used the newest prompt or activity. The row in client/sidebar-view.tsx preferred the time the workspace entered its current state. For a running workspace with finished chats, the first listed chat could also differ from the latest finished member. A clock updated once a minute could reject a just-arrived finish as future.
- **Fix.** Completed now uses one current cutoff per render. The workspace timestamp rule supplies the displayed time and the section time used by the activity comparator and header. A workspace listed here only for finished chats uses the latest valid time among those chats and sub-agents. Explicit sorts and pins retain precedence. No settings change is needed.
- **Evidence.** The project order assertion in client/sidebar-information.browser.test.ts failed before the change. The browser then showed 11m before 1h, followed by a live reversal and latest now after another completion. Tests also exercise future times, pins, Created sorting and a promoted finished helper.
- **Limits.** A status timestamp describes when the state began. Reading an older result can change that time. Custom project groups retain their own ordering. Historical state from the original report was unavailable.
- **Recovery.** The previous plugin release is v0.223.6. No stored data migration is involved.
