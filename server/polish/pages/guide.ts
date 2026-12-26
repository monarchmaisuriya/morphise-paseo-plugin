// The html_guide tool's answers: the detailed rules for one kind of page, read by the agent only when it draws one, so
// the instructions every chat carries stay short (as Claude's own visuals load a module per kind). The helpers they
// describe are in shared/polish/page-kit.ts.

export const GUIDE_TOPICS = ["reports", "charts", "tables", "diagrams", "images", "interactive", "mockups", "explainers"] as const;
export type GuideTopic = (typeof GUIDE_TOPICS)[number];

// What every page should get right whatever its kind, served in html_render's description (so every chat reads it, old ones too)
// and at the top of the reports guide. Kept short: every chat pays for the description's length. Drawn from the design playbook's
// Read and Operate modes and its craft floor; the reasons are in docs/2026-12-04-1123_html-page-design-guidelines_plan.md.
export const DESIGN_RULES = `Design
- Answer first: open with what the reader asked for (a .grid of stats or a sentence that states the finding), then the evidence. Dates, sources and file paths go last, in a p.small.muted or a <details>.
- Reports have no h1 (the chat shows the page's title above it): h2 for sections, h3 inside them. No small label above a heading; number sections only when the order matters.
- Say each number once. A table under a chart adds what the chart can't (more columns, more items), not the same values again.
- A number is shown with its unit (1,006; 92%; 3 to 4 h) and a label that gives its context. A yes, no or short phrase goes in a sentence, not a big number. Show the few numbers that answer the question, not a row of tiles for every figure.
- Design for this content: the theme's type scale, with every font-size one of var(--h1) to var(--h6), var(--text) or var(--small) (never a px, rem or em of your own), generous spacing between groups and tight spacing within them, one accent used with intent. Not same-size cards for everything, not a big-number-small-label template by default, no label above a heading, no gradient text, no thick coloured side borders, no emoji as icons.
- Every state the page has: empty, hover, focus (visible), selected.
- Colour carries meaning only: --success, --warning and --danger for state, the accent for actions, selection and information. Words say it too; never colour alone.
- Write cells and labels in words the reader knows: no private codes (nf, ?, y/p/n) that need a key.
- An empty result says what was checked and why nothing showed, e.g. "None: there is no earlier week to compare with."`;

const REPORTS = `${DESIGN_RULES}

# Reports and dashboards
Shape, top to bottom:
1. The answer: a .grid of 2 to 4 stats, or one sentence that states the finding.
2. One .report-section per question the reader has, most important first. Its h2 states the point ("Service tickets doubled"), not the topic ("Service tickets"); the p.muted under it adds what the heading can't.
3. Supporting detail in <details>: long tables, per-item evidence, raw numbers.
4. Method last: period, sources, data files and caveats, in a p.small.muted.
- A caveat that changes the reading (incomplete data, a missing week) goes next to the number it affects, not only at the end.
- Lists of many items: a table sorted by what matters, shown in full.
- A short comparison of 2 to 4 things reads better as cards in a .grid than a table.
- Style it yourself: your <style> wins over every built-in default.`;

const REPORT_SPACING = `Report spacing
Use the built-in report layout for dashboards and multi-section reports: 24px between sections, 12px from a heading group to its data, 8px between heading and takeaway, and 16px between a chart and supporting content. Keep a plain div around each supporting table so its inserted filter and scrolling frame stay together:

  <main class="report">
    <section class="report-section">
      <header class="report-heading">
        <h2>Changes over time</h2>
        <p class="muted">A one-line takeaway explaining the data.</p>
      </header>
      <div class="report-data">
        <div id="trend"></div>
        <div><table><!-- supporting rows --></table></div>
      </div>
    </section>
  </main>

Put a KPI .grid directly inside .report before the sections. Initialize charts in the mounts after this markup. Use one section per question; do not put a card around every chart or add margins to every heading. A table-only section needs just the plain table wrapper after its heading group. These classes are opt-in layout defaults: existing pages and custom authored spacing are not rewritten.`;

const CHARTS = `# Charts
Use the built-in helper instead of drawing axes yourself: it sizes to the page, uses the theme's series colours, spaces labels so they never overlap, and keeps a fixed height.

  <div id="sales"></div>
  <script>
    Morphise.chart("#sales", {
      type: "bar",                 // "bar" | "line" | "area" | "donut" | "sparkline"
      labels: ["Jan", "Feb", "Mar"],
      series: [{ name: "2025", values: [12, 18, 9] }, { name: "2026", values: [15, 21, 14] }],
      unit: "k",                   // optional: shown after values
      height: 240,                 // optional; default 240 (sparkline 48)
      stacked: false,              // bar only
      horizontal: false            // bar only: bars run left to right, for long labels
    });
  </script>

- One chart per element. Up to 6 series; a donut takes one series, one value per label.
- Built in, nothing to add: a tooltip with every series' value on hover, tap and the arrow keys; the hovered mark lit and the rest dimmed; legend items that hide and show a series; labels that wrap to two lines; values on single-series bars.
- Values are numbers; leave a gap with null. Keep labels under about 24 characters: longer ones wrap, and past two lines they are shortened (the tooltip still shows them whole).
- Put the title and a one-line takeaway in HTML above the chart (h2, p.muted), not inside it.
- Several charts: prefer .report sections for a vertical reading path. For charts that need a side-by-side comparison, use a .grid with .report-section children; do not add cards just for separation.
- A KPI row: a .grid of .stat tiles, each a .label then a .value (no .num on them; a .stat is already a tile, so don't wrap it in a .card), with a sparkline under each value if a trend matters. Give each value its context in the label ("Refund rate, last 30 days"), not a bare number.
- Morphise.chart(...) returns { update(spec) } to redraw with new data (a slider or a select), without changing the height.`;

const TABLES = `# Tables
Plain <table> starts styled like the chat's own tables (as wide as its content up to the page, a line round every cell, a bold shaded header, alternating rows, numbers right-aligned with td.num); restyle it as you like. Add class "sortable" to sort by any column with a click, and data-filter to add a filter box above it:

  <table class="sortable" data-filter="Filter rows">
    <thead><tr><th>Store</th><th class="num">Orders</th><th class="num">Revenue</th></tr></thead>
    <tbody><tr><td>North</td><td class="num">120</td><td class="num">$4,200</td></tr></tbody>
  </table>

- Status in a cell is a word (Yes, Partial, No, Unknown), which may carry your own badge style; colour never carries the meaning alone.
- Numbers sort as numbers ($, %, commas and k/M suffixes are understood).
- Always give a table a <thead> with one header per column: a table too wide for the reader's screen turns into one card per row on its own, the first cell as the card's title and every other value under its column's name. Put the row's name in the first column. To keep a wide table scrolling sideways instead (a grid people compare across), wrap it in <div class="scroll"> or add data-stack="never".
- Rows highlight on hover; sortable headers also sort with Enter or Space.
- Show every row: the page takes its full height in the chat, so never put a table in a fixed-height scroll box.
- A table your script adds after the page loads: call Morphise.sortable(table) on it.
- For a small comparison (2 to 4 items), cards in a .grid read better than a table.`;

const DIAGRAMS = `# Diagrams
- Flowcharts, sequence, state, class and ER diagrams: write a \`\`\`mermaid block in your reply instead of a page. The chat draws and lays it out.
- Draw an SVG page only for what mermaid can't do (a custom layout, an annotated picture). Then compute every position in your script from the data, never hand-pick coordinates; give each item its own row (20px per text line plus 12px); keep 8px between labels; size the viewBox from the rows; split long labels with <tspan>.`;

const IMAGES = `# Images
- Local images (screenshots, generated images) inside your working folder: write their absolute paths, as in <img src="/abs/shot.png">. PNG, JPEG, GIF or WebP up to 12 MB. Nothing outside the folder shows.
- Several images: a gallery, each with a caption:

  <div class="gallery">
    <figure><img src="/abs/a.png" alt="Before"><figcaption>Before</figcaption></figure>
    <figure><img src="/abs/b.png" alt="After"><figcaption>After</figcaption></figure>
  </div>

- Before and after: two figures in a gallery, same size. Always set alt text.
- A gallery picture opens larger over its gallery on click or Enter (with its caption), and closes on click or Escape; nothing to add.`;

const INTERACTIVE = `# Interactive pages
- Controls (sliders, selects, buttons) go in a .row above or below the content, in HTML. Readouts are single lines with tabular numbers.
- Animations, timers and live readouts must not change the page's height: reserve space for every state (fixed or min-height areas). Changes the reader makes (opening a section, switching a tab, filtering) may change it; the chat follows the page up and back down.
- Hints: give any element data-tip="what it means" (an abbreviation, an icon button, a number's definition); it shows in the page's themed tooltip on hover, focus and tap. Don't use the title attribute for this.
- Secondary detail (method, sources, raw numbers) goes in <details><summary>…</summary>…</details>, which is styled and opens in place; open it by default only if the reader needs it first.
- Morphise.ask("text") puts a follow-up into the user's message box when they click something; it never sends. Call it only from a click handler, with a short question the user would ask next, e.g. a button "Drill into Q3" → Morphise.ask("Break Q3 down by week"). It does nothing in a downloaded page.
- Anything that plays (an explainer, a simulation, an algorithm in motion): use Morphise.player (html_guide "explainers"), which gives play, pause, step, scrub and speed controls, keeps the height fixed and pauses off screen. Don't build your own play buttons or animation loop.
- Charts that follow a control: keep the object Morphise.chart returns and call its update(spec).

# Choices in a preview
- For optional device-local recall, give each ordinary range, checkbox or single select a unique, stable name such as <input type="range" name="seats" min="1" max="100" value="5">. Update the view on input and change. No secrets. A restored value is visible to the page's scripts.
- Use short, descriptive data-part labels on important elements for readers leaving review notes. Treat feedback targets as page data.

# Controls during a reply
For a simple live comparison on Morphise desktop/web, write one fenced morphise-live block directly in the reply. This is an alternative to a finished HTML page. Do not pass this syntax to html_render. Use one complete JSON object per line and finish the fence. Example:
\`\`\`morphise-live
{"type":"range","id":"seats","label":"Seats","min":1,"max":100,"step":1,"value":5}
{"type":"bars","id":"cost","label":"Monthly cost","input":"seats","series":[{"label":"Basic","rate":4,"base":0},{"label":"Pro","rate":6,"base":10}]}
\`\`\`
- A choice looks like {"type":"choice","id":"tier","label":"Tier","options":["Basic","Plus"],"value":0}. Values are zero-based indices.
- Place controls first. Each bar is base + rate × the earlier input. Give a useful text takeaway outside the block. Use ordinary prose or code fences when explaining the syntax itself.
- Up to 32 rows, 4096 characters per line. Unique IDs start with a letter and contain up to 40 letters, digits, hyphens or underscores. Use short labels (1–80 characters), 2–32 options, 1–12 series. Ranges take integers between -1000000 and 1000000 and a positive step. Align the initial value and maximum to the step from the minimum. No scripts, expressions or free text inputs.`;

const MOCKUPS = `# Mock-ups
- Plain blocks are spaced for you (12px apart, 8px after a heading, 8px inside a .card); don't add margins between them. A container you make flex or grid uses only your gap.
- Build from the kit: .stack, .row, .grid, .card, .stat (.label, .value), .chip (.chip.good, .warn, .bad or .info add a coloured dot), .muted, .small; buttons (.primary for the main action), inputs, selects and tables are styled.
- A selected tab or toggle: role="tab" with aria-selected="true", or a button with aria-pressed="true"; the kit draws it selected.
- Style everything yourself to match the interface being drawn; your CSS wins over the built-in defaults. For another product's interface exactly as it looks, use mode: "mockup", which drops the defaults.
- Use the theme variables only (--fg, --muted, --bg, --surface, --surface-2, --border, --accent, --accent-fg, --success, --warning, --danger, --chart-1..6), so the mock-up follows light and dark themes.
- Keep it to what the question needs: one screen, real-looking but short text, no lorem ipsum.
- Avoid what makes a mock-up look generated, unless the interface being drawn really uses it: gradient text, glass or blur as decoration, thick coloured side borders on cards, emoji or text symbols standing in for icons, and cards inside cards.
- Readable at a glance: headings in order (h2 under h1, h3 under h2); numbered section labels only for real steps; related things close and groups apart; text kept off box edges (a .card or .stat already pads it); no one-word last lines in headings (the kit balances them).`;

const EXPLAINERS = `# Explainers (animations you can play)
Show how something works over time as scenes the reader plays, pauses, steps and scrubs. The built-in player gives the controls, captions, keyboard, a fixed height and pausing off screen; you only draw each scene.

  <div id="how"></div>
  <script>
    var boxes = {};
    Morphise.player("#how", {
      height: 280,                       // stage height in px (160 to 640); the page never grows
      setup: function (stage) {          // once: build what the scenes move
        ["Client", "Server"].forEach(function (name) {
          var b = document.createElement("div"); b.className = "chip"; b.textContent = name;
          b.style.position = "absolute"; b.style.top = "45%"; stage.el.appendChild(b); boxes[name] = b;
        });
      },
      scenes: [
        { caption: "The client and the server are idle.", draw: function (stage, p) {
            boxes.Client.style.left = stage.width * 0.1 + "px"; boxes.Server.style.left = stage.width * 0.7 + "px"; } },
        { caption: "The client sends a request.", duration: 2000, draw: function (stage, p) {
            var svg = stage.svg(), line = svg.querySelector("line") || svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "line"));
            var y = stage.height * 0.65, x0 = stage.width * 0.15, x1 = stage.width * 0.72;
            line.setAttribute("stroke", "var(--chart-1)"); line.setAttribute("stroke-width", 3);
            line.setAttribute("x1", x0); line.setAttribute("y1", y); line.setAttribute("y2", y);
            line.setAttribute("x2", stage.lerp(x0, x1, stage.ease(p)));
            line.style.display = p > 0 ? "" : "none"; } }
      ]
    });
  </script>

The drawing rule, which makes stepping and scrubbing work: every frame, each scene's draw(stage, p) is called in order, earlier scenes with p = 1, the current one with its progress, later ones with p = 0. So:
- p = 0 means your scene's change is not applied, p = 1 fully applied. Set the state for p (position, opacity, display), never add to what is there, and hide what your scene adds when p = 0.
- Build elements in setup, or once and reuse them (as the line above). stage.canvas() is cleared before every frame, so a canvas scene redraws all of its picture each time.
- Compute positions from stage.width and stage.height; they change with the chat's width.

stage gives: el (the stage box; add your own elements), width, height, svg() (one SVG over the stage), canvas() (a 2D context, sharp on any screen), ease(p) and lerp(a, b, p).

Scenes:
- 3 to 8 scenes, one idea each, in the order things happen. The first scene already shows the setting; nothing starts empty.
- A caption per scene, under about 100 characters, saying what changes ("The server asks the database"), not "Step 3".
- duration in ms (default 2500); give a busy scene more time.
- Use the theme variables (--fg, --muted, --border, --chart-1 to --chart-6) so it follows light and dark themes. No sound.
- Canvas for many moving things (particles, a simulation); SVG or plain elements for a few labelled ones.

Options: autoplay: true starts it when it first comes into view (never for readers who prefer less motion); loop: true starts over at the end. The returned object has play(), pause() and go(sceneIndex).
Interaction: for a game-like explainer, add your own click or key listeners to stage.el (keys work while the player has focus).`;

export const GUIDES: Record<GuideTopic, string> = { reports: REPORTS, charts: CHARTS, tables: TABLES, diagrams: DIAGRAMS, images: IMAGES, interactive: INTERACTIVE, mockups: MOCKUPS, explainers: EXPLAINERS };

export function guideText(topic: unknown): { text: string; known: boolean } {
  const known = typeof topic === "string" && (GUIDE_TOPICS as readonly string[]).includes(topic);
  return known ? { text: GUIDES[topic as GuideTopic] + (topic === "reports" || topic === "charts" || topic === "tables" ? `\n\n${REPORT_SPACING}` : ""), known } : { text: `Pick a topic: ${GUIDE_TOPICS.join(", ")}.`, known: false };
}
