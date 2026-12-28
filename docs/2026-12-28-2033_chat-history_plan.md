# Search chats and Activity history

Minimal depth, autonomous execution. Add Thread Map to History and a read-only Chat Finder. Reuse Morphise's existing brief and Paseo's timeline reads. Add opt-in appearance tweaks separately. Do not add permission bypass, unattended arbitrary code, automatic sharing of drafts/history, or destructive provider-history cleanup. Existing grouping, Workbench, prompts and titles remain their owners.

History searches the stored turn summaries and kept replies, keeps the inline reader, and shows recorded files and links per turn. No native list internals. Chat Finder searches recent timeline pages on the selected host, with current-chat and all-chat views and optional assistant replies. The interface states coverage; the search runs only on demand and never indexes on disk. Text stays on the connected host and app. Bound work and report failed or truncated reads.

Verify behavior and browser layout, then publish and install Morphise v0.226.16 from chat-history-and-appearance. Rollback: v0.226.15. No daemon restart. Toolkit features without an existing Morphise equivalent remain separately scoped; no second sidebar or Workspace model.
