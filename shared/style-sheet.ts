// Paseo draws a reply's quote as a filled block with square corners; Morphise rounds them like the review cards and code
// blocks. Paseo's replies and prompts otherwise keep their own fonts, sizes and spacing.
// Paseo's replies and prompts, and the replies Morphise redraws in its own rows (client/polish/rows/prose.tsx marks them).
const ANY_MARKDOWN = ':is([data-testid="assistant-message"], [data-testid="user-message"], [data-morphise-prose])';
// A quote inside a list item sits right under the item's text (Paseo gives it no top margin there) but keeps its 16 px
// block gap below, on top of the 4 px between items, so it looked glued to the line above and adrift from the next item.
// Inside a list item it gets 8 px on both sides of the item's own text: 8 above, and 4 below plus the next item's 4.
export const QUOTE_CORNERS = [
  `${ANY_MARKDOWN} .enrm-text blockquote { border-radius: 8px !important; overflow: hidden; }`,
  `${ANY_MARKDOWN} .enrm-text li blockquote { margin-top: 8px !important; margin-bottom: 4px !important; }`,
].join("\n");
