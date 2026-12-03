## RCA: Empty space under an HTML page after closing its last open section

- **Bottom line:** A chat page's frame could grow but never shrink at the same width, so closing a section the reader had opened left the frame at its open height. The frame now follows a shrink the reader caused, while shrinks the page makes on its own are still ignored.
- **Where we are:** Fix in place and proven by a browser test that fails on the old code and passes on the new.
- **Need from M:** nothing.

- **Impact:** Every inline HTML page with a collapsible section (`<details>`), tab, or filter that shortens the page. After the reader closed it, the chat kept an empty block as tall as the opened content. In the reported chat that was about 1,300px under "Sources and limits".
- **Timeline:** The rule arrived with the first port of the upstream page frame (release 0.16.0) and was unchanged since. Seen in a Botwise report page with ten `<details>` sections.
- **Symptom -> mechanism -> root cause:**

```
reader clicks <summary> to close
  -> page content shrinks (138px)                       [shared/polish/page.ts, BOOT post()]
  -> page posts cp-html-height {height:138}             [correct value, measured in a real browser]
  -> chat frameMessage -> report                        [client/polish/pages/frame.ts]
  -> fitFrame(current 1458, report 138, same width)
       returned undefined: "at one width the frame only grows"   <-- fails here
  -> iframe stays 1458px: empty space below the page
```

  The grow-only rule existed to stop animated pages from resizing the frame every cycle, which shifts the chat under the reader. It could not tell an animation from the reader's own action, so it refused every same-width shrink.
- **Trigger:** A page whose guide text (server/polish/pages/guide.ts) recommends `<details>` for secondary detail, while the same guide said nothing may change the page height. The two rules contradicted each other.
- **Structural fix:**
  - The page's boot script marks a height report `input: true` when the reader clicked, typed or changed a control in the page within the last two seconds (shared/polish/page.ts, BOOT).
  - The chat accepts that mark only while it also holds the reader's user activation, which a page script cannot create (client/polish/pages/frame.ts, frameMessage).
  - fitFrame follows such a shrink at once (client/polish/pages/frame.ts, fitFrame). Shrinks with no recent input are still ignored.
  - The frame also checks that it has focus, so typing in the chat's message box cannot let a page claim the reader shortened it (client/polish/pages/frame.ts, frameMessage).
  - A row the chat unmounts and mounts again starts at its last height but with an unknown width, so the reloaded page's first report sets the frame, down included (client/polish/pages/web/html-frame.ts). Before, a remounted row kept the open height of a section the reloaded page had closed.
  - The agent guidance now separates animations, which must keep a fixed height, from reader actions, which may change it (server/polish/pages/guide.ts, server/polish/pages/html-tool.ts).
  - Recurrence test: no. A reader-caused shrink can no longer be dropped, because the decision now depends on who caused it, not only on the direction of the change.
- **Prevention:** client/polish/pages/page-collapse.browser.test.ts mounts the real page row in Chromium. It opens and closes a section by mouse and by keyboard, remounts the row with a section open, and checks that a page shrinking on its own, with no input, still leaves the frame alone. Both the close and the remount checks fail on the old code. Unit cases in client/polish/pages/frame.test.ts cover the new rule and the forged-input case.
- **Detection gap:** The existing tests only checked the grow-only rule with an animation example. No test closed a section.
- **Follow-up actions:**
  - Pages that shrink from a script started by an earlier click more than two seconds later (for example, a delayed fetch that empties a list) still keep their height. Owner: Morphise maintainer. Priority: low.
  - For two seconds after a click in a page, an animation on that page can also shrink the frame. The guidance forbids animations that change height, so this needs a page that breaks it. Owner: Morphise maintainer. Priority: low.
