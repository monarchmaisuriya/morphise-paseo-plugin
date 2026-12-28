# Jump from Needs you to the assistant reply

The original shortcut focused the composer. The intended destination is the assistant reply that contains the question. Activities already saves its message ID (`shared/chat-brief.ts`, `withHelper`). Paseo 0.22.4 web timelines expose message IDs on their displayed rows; the plugin navigation API opens the agent but has no message anchor argument.

Use the panel's agent navigation and its focused tab's pane to locate the recorded message. When the latest reply is virtualized, move only the target pane to the tail once and wait for the exact row. For a tall message scroll to the end, where the pending question is commonly placed. Leave permissions and messages without a recorded ID as open-chat actions. Native currently opens the chat without a message jump. No draft change, submission, or dismissal.

Verification: the Activities browser fixture includes two panes with the same message ID, checks that only the target scrolls, and exercises late mounting of the source row. The app source was checked against Paseo v0.22.4. The fixture does not launch the packaged app. Rollback: reinstall the previous Morphise tag.
