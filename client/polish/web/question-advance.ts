/** Only navigate through question tabs. Paseo's primary action can submit the form. */
export function installQuestionAdvance(selector: string) {
  let frame = 0;
  function onChoice(event: MouseEvent | KeyboardEvent) {
    if (event instanceof KeyboardEvent ? event.key !== "Enter" && event.key !== " " : event.detail > 1) return;
    if (!(event.target instanceof Element) || event.target.closest("a")) return;
    const option = event.target.closest('[role="radiogroup"] > [role="radio"][aria-checked="false"]');
    const card = option?.closest(selector);
    if (!option || !card) return;
    const current = card.querySelector('[data-testid="question-form-question-nav"] [role="tab"][aria-selected="true"]');
    const next = current?.nextElementSibling;
    if (!(next instanceof HTMLElement) || !next.matches('[role="tab"]')) return;

    // Capture runs before Paseo toggles the radio. Check the committed choice before moving.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!option.isConnected || option.closest(selector) !== card || option.getAttribute("aria-checked") !== "true") return;
      if (current?.getAttribute("aria-selected") !== "true" || current.nextElementSibling !== next || next.matches(':disabled,[aria-disabled="true"]')) return;
      next.click();
      next.focus({ preventScroll: true });
    });
  }
  document.addEventListener("click", onChoice, true);
  document.addEventListener("keyup", onChoice, true);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("click", onChoice, true);
    document.removeEventListener("keyup", onChoice, true);
  };
}
