// The settings previews' rules that need no React: what each mock draws for a choice.
import type { Prefs } from "../../../shared/polish/prefs";

// The rich text variants a reply is drawn with: the chosen ones while Paseo is restyled, Paseo's plain look otherwise.
export function shownRichText(prefs: Prefs): Prefs["richText"] {
  if (prefs.nativeStyle === "design") return prefs.richText;
  return { quote: "a", table: "a", code: "a", inline: "a", heading: "a", list: "a", callout: "a", rule: "a" };
}

export function pageHeightNote(pageHeight: Prefs["pageHeight"]): string {
  return pageHeight === 0 ? "Pages show at their full height." : `Pages taller than ${pageHeight} px scroll inside their frame.`;
}
