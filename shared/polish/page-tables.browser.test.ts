import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { htmlPage, themeCss } from "./page";

// A report as agents write them, through the real page wrapper and kit, at a phone, the chat's usual column and a wide window.
const content = `<main class="report">
  <div class="grid"><div class="stat"><div class="label">Organizations</div><div class="value">7</div></div><div class="stat"><div class="label">Paying</div><div class="value">0</div></div><div class="stat"><div class="label">No plan data</div><div class="value">6 of 7</div></div></div>
  <section class="report-section"><header class="report-heading"><h2>Plans</h2><p class="muted" id="para">Synthetic rows with a description long enough to wrap across the page when the page is wide, so its width shows where the text stops.</p></header>
    <div><table id="wide"><thead><tr><th>Organization ID</th><th>Plan</th><th>Paying</th><th>Category</th><th>Internal</th><th>Active in analytics</th></tr></thead><tbody>
      <tr><td class="num">13100933</td><td>free</td><td>No</td><td>free</td><td>Yes</td><td>Dec 11, 14, 15</td></tr>
      <tr><td class="num">13150365</td><td>none</td><td>none</td><td>none</td><td>none</td><td>Dec 15 only</td></tr>
      <tr><td class="num">13149406</td><td colspan="4">Not found in analytics</td><td>Never</td></tr>
    </tbody></table></div>
    <table id="small" class="sortable"><thead><tr><th>Person</th><th>Changes</th></tr></thead><tbody><tr><td>River</td><td class="num">12</td></tr><tr><td>Alex</td><td class="num">4</td></tr></tbody></table>
  </section>
</main>`;

const runner = `const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch();
  const out = {};
  try {
    for (const width of [360, 700, 1400]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(process.argv[2]);
      await page.waitForTimeout(100);
      out[width] = await page.evaluate(() => {
        const wide = document.getElementById("wide"), small = document.getElementById("small"), body = document.body.getBoundingClientRect();
        const rows = [...wide.tBodies[0].rows].map((r) => [...r.cells].map((c) => ({ label: c.getAttribute("data-mk-label"), shown: getComputedStyle(c, "::before").content })));
        const firstHead = wide.tHead.rows[0].cells[0], firstCell = wide.tBodies[0].rows[0].cells[0];
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          tableOverflow: wide.parentElement.scrollWidth - wide.parentElement.clientWidth,
          wideStacked: wide.classList.contains("mk-stacked"),
          smallStacked: small.classList.contains("mk-stacked"),
          rows,
          headAlign: getComputedStyle(firstHead).textAlign,
          cellAlign: getComputedStyle(firstCell).textAlign,
          bodyWidth: Math.round(body.width),
          tableWidth: Math.round(wide.getBoundingClientRect().width), smallWidth: Math.round(small.parentElement.getBoundingClientRect().width), paraWidth: Math.round(document.getElementById("para").getBoundingClientRect().width), frameWidth: Math.round(wide.parentElement.getBoundingClientRect().width),
          statColumns: getComputedStyle(document.querySelector(".grid")).gridTemplateColumns.split(" ").length,
          sortHeadVisible: small.classList.contains("mk-stacked") ? getComputedStyle(small.tHead).display !== "none" : null,
        };
      });
      out[width].errors = errors;
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify(out));
})().catch((e) => { console.error(e); process.exit(1); });`;

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("lays a report out at the full width of the chat at every size: tables, their frames and text edge to edge, tables stacking into cards only when their columns can't fit", { timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "morphise-page-tables-"));
  try {
    const theme = themeCss({ surface0: "#141414", surface1: "#1c1c1c", surface2: "#262626", border: "#2e2e2e", foreground: "#ededed", foregroundMuted: "#9a9a9a", accent: "#5b8cff", accentForeground: "#ffffff", statusSuccess: "#3fb950", statusWarning: "#d29922", statusDanger: "#f85149" }, { sans: "system-ui", mono: "monospace" }, ["#1", "#2", "#3", "#4", "#5", "#6"]);
    writeFileSync(join(dir, "page.html"), htmlPage(content, theme));
    writeFileSync(join(dir, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(dir, "run.cjs"), pathToFileURL(join(dir, "page.html")).href], { timeout: 50000 });
    const at = JSON.parse(stdout) as Record<string, { overflow: number; tableOverflow: number; wideStacked: boolean; smallStacked: boolean; rows: { label: string | null; shown: string }[][]; headAlign: string; cellAlign: string; bodyWidth: number; tableWidth: number; smallWidth: number; paraWidth: number; frameWidth: number; statColumns: number; sortHeadVisible: boolean | null; errors: string[] }>;
    // A phone: the six-column table becomes one card per row, nothing scrolls sideways, and every value is named by its column.
    expect(at[360]!.wideStacked).toBe(true);
    expect(at[360]!.overflow).toBe(0);
    expect(at[360]!.tableOverflow).toBe(0);
    expect(at[360]!.rows[0]!.slice(1).map((c) => c.shown)).toEqual(['"Plan"', '"Paying"', '"Category"', '"Internal"', '"Active in analytics"']);
    // The first cell is the card's title, and a cell spanning columns stands alone, without one column's name.
    expect(at[360]!.rows[0]![0]!.shown).toBe("none");
    expect(at[360]!.rows[2]![1]!.shown).toBe("none");
    // A table that fits stays a table.
    expect(at[360]!.smallStacked).toBe(false);
    // The chat's usual column: the same table fits and stays a table.
    expect(at[700]!.wideStacked).toBe(false);
    expect(at[700]!.tableOverflow).toBe(0);
    // A column's header lines up with its values.
    expect(at[700]!.headAlign).toBe(at[700]!.cellAlign);
    // Every block takes the page's full width at every size: the page, its tables (and their frame) and its text run edge to edge.
    for (const width of [360, 700, 1400]) {
      expect(at[width]!.bodyWidth).toBe(width);
      expect(at[width]!.frameWidth).toBe(width);
      expect(at[width]!.smallWidth).toBe(width);
      expect(at[width]!.paraWidth).toBe(width);
    }
    // The table fills its frame, inside the frame's 1px border.
    expect(at[700]!.tableWidth).toBe(698);
    expect(at[1400]!.tableWidth).toBe(1398);
    // Three stat tiles: one column on a phone (never two and one left alone), one row in the chat's column.
    expect(at[360]!.statColumns).toBe(1);
    expect(at[700]!.statColumns).toBe(3);
    for (const width of [360, 700, 1400]) expect(at[width]!.errors).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
