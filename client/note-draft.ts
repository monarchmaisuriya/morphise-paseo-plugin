// The text of a note while its editor is open, and how it is saved. What the person types is the only truth while the
// editor is open: the stored note seeds the text once, when it first loads, and nothing that comes back from the host
// (a save's reply, a refetch, another app's edit) replaces it. Each change is saved after the typing pauses for
// SAVE_DELAY_MS; saves run one at a time, and the one that runs always sends the newest text. Closing the editor saves
// whatever is still unsaved.
import { useEffect, useRef, useState } from "react";

/** How long typing must pause before the note is saved. */
export const SAVE_DELAY_MS = 400;

export type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "failed"; message: string };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The editor's text, seeded from `stored` once `loaded` is true, with a debounced save. `validate` throws for text that
 * cannot be saved (too long); the text is kept and the status says why.
 */
export function useNoteDraft(stored: string, loaded: boolean, save: (text: string) => Promise<void>, validate: (text: string) => void) {
  const [text, setText] = useState<string | null>(loaded ? stored : null);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const state = useRef({ text, saved: loaded ? stored : null as string | null, running: false, save, validate, timer: null as ReturnType<typeof setTimeout> | null, live: true });
  state.current.save = save;
  state.current.validate = validate;

  // Seed once, when the stored note first arrives.
  useEffect(() => {
    if (!loaded || state.current.text !== null) return;
    state.current.text = stored;
    state.current.saved = stored;
    setText(stored);
  }, [loaded, stored]);

  // Writes the newest text if it differs from what was last saved; one save at a time, then again if typing went on.
  const flush = async () => {
    const current = state.current;
    if (current.timer) { clearTimeout(current.timer); current.timer = null; }
    // A save already running sends the rest when it finishes (the last line below), even after the editor closed.
    if (current.running || current.text === null || current.text === current.saved) return;
    const next = current.text;
    try { current.validate(next); } catch (error) { if (current.live) setStatus({ kind: "failed", message: message(error) }); return; }
    current.running = true;
    if (current.live) setStatus({ kind: "saving" });
    try {
      await current.save(next);
      current.saved = next;
      if (current.live) setStatus({ kind: "saved", at: new Date() });
    } catch (error) {
      if (current.live) setStatus({ kind: "failed", message: message(error) });
    } finally {
      current.running = false;
    }
    if (current.text !== current.saved) await flush();
  };

  // `next` may be the new text, or a function of the newest text: an editor that builds the note from a copy taken at its
  // last render would drop a keystroke that arrived before that render; a function always sees the newest text.
  const change = (update: string | ((latest: string) => string)) => {
    const current = state.current;
    const next = typeof update === "function" ? update(current.text ?? stored) : update;
    current.text = next;
    setText(next);
    if (current.timer) clearTimeout(current.timer);
    current.timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  // Closing the editor (or switching to another note) saves what is left.
  useEffect(() => () => { state.current.live = false; void flush(); }, []);

  return { text: text ?? stored, ready: text !== null, status, change, flush };
}
