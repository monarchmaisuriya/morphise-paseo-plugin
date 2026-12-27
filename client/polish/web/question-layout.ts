/** Keep a whole answer group inline or stacked; never leave a mixed wrapped row. */
export function installQuestionLayout(selector: string) {
  let frame = 0;
  const watched = new Map<HTMLElement, HTMLElement>();
  const widths = new WeakMap<Element, number>();
  const schedule = () => { frame ||= requestAnimationFrame(measure); };
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) {
      const element = entry.target, width = entry.contentRect.width;
      if (widths.get(element) !== width) { widths.set(element, width); schedule(); }
    }
  });
  function measure() {
    frame = 0;
    const groups = new Set(Array.from(document.querySelectorAll<HTMLElement>(`${selector} [role="radiogroup"]`)));
    for (const group of watched.keys()) if (!groups.has(group)) {
      resize.unobserve(watched.get(group)!); watched.delete(group); group.removeAttribute("data-cp-question-rows");
    }
    for (const group of groups) {
      const parent = group.parentElement;
      if (!watched.has(group)) { watched.set(group, parent ?? group); resize.observe(parent ?? group); }
      const width = parent ? parent.clientWidth - (parseFloat(getComputedStyle(parent).paddingLeft) || 0) - (parseFloat(getComputedStyle(parent).paddingRight) || 0) : group.clientWidth;
      if (!width) continue;
      group.setAttribute("data-cp-question-measure", "true");
      const options = Array.from(group.children).filter((node): node is HTMLElement => node instanceof HTMLElement && node.getAttribute("role") === "radio");
      const needed = options.reduce((total, option) => total + option.getBoundingClientRect().width, 0) + Math.max(0, options.length - 1) * (parseFloat(getComputedStyle(group).columnGap) || 0);
      group.removeAttribute("data-cp-question-measure");
      if (needed > width + 0.5) group.setAttribute("data-cp-question-rows", "true");
      else group.removeAttribute("data-cp-question-rows");
    }
  }
  const changes = new MutationObserver(schedule);
  changes.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["role", "data-testid", "data-cp-rt-replies", "class", "style"] });
  document.fonts?.addEventListener("loadingdone", schedule);
  window.addEventListener("resize", schedule);
  schedule();
  return () => {
    cancelAnimationFrame(frame); changes.disconnect(); resize.disconnect();
    document.fonts?.removeEventListener("loadingdone", schedule);
    window.removeEventListener("resize", schedule);
    for (const group of watched.keys()) group.removeAttribute("data-cp-question-rows");
    watched.clear();
  };
}
