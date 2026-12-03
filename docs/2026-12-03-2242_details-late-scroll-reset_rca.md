## RCA: Details reading position reset to the top after quick block navigation

- **Bottom line:** A block's saved reading position could be overwritten with 0 when the reader moved to another block soon after scrolling. React Native Web delivers a delayed scroll-end event from the reader that was just removed, and that reader saved the detached node's offset (0). Readers now ignore scroll events after unmount, so the unmount-time offset is final.
- **Where we are:** fix in place and proven by its test; released in 0.116.1.
- **Need from M:** nothing.

- **Impact:** web Details panel only. Going back to a block opened at the top instead of where reading stopped, when navigation happened within about 100ms of scrolling. Memory-only state; no stored data affected.
- **Timeline:** introduced with Details reading-state restoration (0.115.0). Detected as the `client/details-panel.browser.test.ts` timeout under parallel suite load (4 of 4 parallel runs, 3 of 3 under 6x CPU throttling); diagnosed and fixed 2026-12-03.
- **Symptom -> mechanism -> root cause:**

```
user scrolls reader for block B to 190
  -> RNW ScrollViewBase schedules handleScrollEnd(e) in 100ms
user presses Previous within 100ms
  -> reader B unmounts; cleanup saves rawY=190 for B (correct)
  -> 100ms timer fires on detached node: onScroll(y=0)
  -> reader B's onScroll calls save(0) for B             <-- fails here
Next block -> B restores to 0, not 190
```

  React Native Web's `ScrollViewBase` emits a final scroll event from a `setTimeout(…, 100)` that is not cleared on unmount [verified: react-native-web dist/cjs/exports/ScrollView/ScrollViewBase.js:96-123]. `ReadingScroll`'s `onScroll` had no notion of its own lifetime, so a component that no longer owned the position could still write it [verified: client/details-panel.tsx:43-51 before the fix]. Root cause: the save path assumed every scroll event comes from a mounted reader.
- **Trigger:** machine load during the parallel suite slowed rendering enough that the 100ms timer fired after the reader had unmounted instead of before.
- **Structural fix:** `ReadingScroll` records its mounted state; its unmount cleanup is the last writer, and `onScroll` returns when unmounted (`client/details-panel.tsx`, `mounted` ref). Recurrence test: no; a detached reader can no longer write a position.
- **Prevention:** the browser test now scrolls B and presses Previous immediately, then waits 250ms before checking, which makes the late event land after unmount on every run. It failed 3 of 3 before the fix and passes 5 of 5 after, plus 3 of 3 under 6x CPU throttling.
- **Detection gap:** the original test left time between scrolling and navigating, so on an idle machine the timer fired while the reader was still mounted. The race only appeared under load.
- **Follow-up actions:** none.

## In plain terms

- **The problem:** going back to a block in Details sometimes jumped to the top instead of where you were reading.
- **The fix:** a reader that has closed can no longer overwrite the saved position, so the position you leave at is the one you return to.
- **Closest software parallel:** a stale write after a lock is released: the old owner's delayed callback wrote after ownership had passed, and the fix is to drop writes from a released owner.
