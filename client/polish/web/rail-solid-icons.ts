// The Minimal rail's filled icons (Settings > Sidebar > App rail > Icons). Each is built from its Lucide icon's own shapes (ISC, see NOTICE.md): the body is filled, and
// the detail inside it is cut out, so it reads the same on every row state and theme. The rail draws it as a mask over the
// row's icon, found by the class Lucide gives the icon. An icon that is not listed keeps its outline.
const SVG = "xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' stroke-linecap='round' stroke-linejoin='round'";
const solid = (body: string, cut = "", over = "") => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg ${SVG}><mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='24' height='24'><rect width='24' height='24' fill='white'/><g fill='none' stroke='black' stroke-width='2'>${cut}</g></mask><g mask='url(#m)' fill='black' stroke='black' stroke-width='2'>${body}</g><g fill='none' stroke='black' stroke-width='2'>${over}</g></svg>`,
)}")`;

export const SOLID_GAUGE = solid("<circle cx='12' cy='12' r='10'/>", "<circle cx='12' cy='12' r='2'/><path d='M13.4 10.6 18 6'/>");

const SOLID_ICONS: Record<string, string> = {
  search: solid("", "", "<g stroke-width='3.5'><circle cx='10.5' cy='10.5' r='7'/><path d='m21 21-5.2-5.2'/></g>"),
  "layout-dashboard": solid("<rect width='7' height='9' x='3' y='3' rx='1'/><rect width='7' height='5' x='14' y='3' rx='1'/><rect width='7' height='9' x='14' y='12' rx='1'/><rect width='7' height='5' x='3' y='16' rx='1'/>"),
  plug: solid("<path d='M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z'/>", "", "<g stroke-width='2.5'><path d='M12 22v-5M15 8V2M9 8V2'/></g>"),
  "calendar-clock": solid(
    "<path d='M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z'/><path d='M8 2v4M16 2v4'/>",
    "<path d='M3 9.5h18'/><circle cx='17' cy='17' r='7.5' fill='black'/>",
    "<path d='M17 14.2V17l1.8 1.2'/><circle cx='17' cy='17' r='5.5'/>",
  ),
  eraser: solid("<path d='M12.8 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828z'/>", "<path d='m5.08 11.09 9.4 9.4'/>", "<path d='M21 21h-8.2'/>"),
  "folder-plus": solid("<path d='M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'/>", "<path d='M12 10v6M9 13h6'/>"),
  "circle-gauge": SOLID_GAUGE,
  settings: solid("<path d='M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915'/>", "<circle cx='12' cy='12' r='2.5' fill='black'/>"),
  monitor: solid("<rect width='20' height='14' x='2' y='3' rx='2'/>", "", "<path d='M8 21h8M12 17v4'/>"),
  server: solid("<rect width='20' height='8' x='2' y='2' rx='2'/><rect width='20' height='8' x='2' y='14' rx='2'/>", "<path d='M6 6h.01M6 18h.01'/>"),
  "circle-question-mark": solid("<circle cx='12' cy='12' r='10'/>", "<path d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01'/>"),
  "message-circle": solid("<path d='M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719'/>"),
  "message-square": solid("<path d='M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z'/>"),
  bot: solid("<rect width='16' height='12' x='4' y='8' rx='2'/>", "<path d='M15 13v2M9 13v2'/>", "<path d='M12 8V4H8M2 14h1M21 14h1'/>"),
  blocks: solid("<path d='M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1h-7z'/><rect x='14' y='2' width='8' height='8' rx='1'/>"),
  database: solid("<path d='M3 5v14a9 3 0 0 0 18 0V5a9 3 0 0 0-18 0'/>", "<path d='M3 7.5a9 3 0 0 0 18 0M3 14a9 3 0 0 0 18 0'/>"),
};

/** The rules that draw a rail icon filled: `rows` holds the icons, `chosen` is a selected row. */
export function RAIL_SOLID_CSS(rows: string, chosen: string): string {
  const names = Object.keys(SOLID_ICONS);
  const any = `svg:is(${names.map((name) => `.lucide-${name}`).join(", ")})`;
  return [
    ...names.map((name) => `${rows} svg.lucide-${name} { --morphise-rail-solid: ${SOLID_ICONS[name]}; }`),
    `${rows} ${any} { background-color: var(--colors-foreground-muted, var(--colors-foreground)); -webkit-mask: var(--morphise-rail-solid) center / contain no-repeat; mask: var(--morphise-rail-solid) center / contain no-repeat; transition: background-color 120ms ease; }`,
    `${rows} ${any} > * { visibility: hidden; }`,
    `${rows}:hover ${any}, ${chosen} ${any} { background-color: var(--colors-foreground); }`,
  ].join("\n");
}
