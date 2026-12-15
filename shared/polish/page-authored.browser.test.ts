import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { htmlPage, themeCss } from "./page";

// The page owns its design: its own CSS for elements the kit also draws wins, while a page with no CSS still gets the kit's look.
const content = `<style>
  table.mine th{background:rgb(1, 2, 3);color:rgb(4, 5, 6)}
  table.mine td{padding:2px}
  h2.mine{font-size:40px;letter-spacing:-0.02em}
  .card.mine{background:rgb(7, 8, 9);border-radius:20px}
  button.mine{background:rgb(10, 11, 12);border-radius:999px}
  .stat.mine .value{font-size:48px}
</style>
<h2 class="mine" id="h">Own heading</h2><h2 id="kh">Kit heading</h2>
<table class="mine" id="t"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>
<table id="kt"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>
<div class="card mine" id="c">x</div><div class="card" id="kc">x</div>
<button class="mine" id="b">Go</button><button id="kb">Go</button>
<div class="stat mine" id="s"><div class="label">L</div><div class="value">7</div></div>
<p><span style="color:rgb(200, 0, 0)" id="inline">inline</span></p>`;

const runner = `const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
    await page.goto(process.argv[2]);
    console.log(JSON.stringify(await page.evaluate(() => {
      const cs = (sel, prop) => getComputedStyle(document.querySelector(sel)).getPropertyValue(prop);
      return {
        th: cs("#t th", "background-color"), thColor: cs("#t th", "color"), td: cs("#t td", "padding-top"), kitTh: cs("#kt th", "background-color"), kitTd: cs("#kt td", "padding-top"),
        h: cs("#h", "font-size"), kitH: cs("#kh", "font-size"),
        card: cs("#c", "background-color"), cardRadius: cs("#c", "border-top-left-radius"), kitCard: cs("#kc", "background-color"),
        button: cs("#b", "background-color"), kitButton: cs("#kb", "background-color"),
        stat: cs("#s .value", "font-size"), inline: cs("#inline", "color"),
      };
    })));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });`;

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("lets a page's own CSS restyle what the kit draws, and keeps the kit's look where the page sets none", { timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "morphise-page-authored-"));
  try {
    const theme = themeCss({ surface0: "#141414", surface1: "#1c1c1c", surface2: "#262626", border: "#2e2e2e", foreground: "#ededed", foregroundMuted: "#9a9a9a", accent: "#5b8cff", accentForeground: "#ffffff", statusSuccess: "#3fb950", statusWarning: "#d29922", statusDanger: "#f85149" }, { sans: "system-ui", mono: "monospace" }, ["#1", "#2", "#3", "#4", "#5", "#6"]);
    writeFileSync(join(dir, "page.html"), htmlPage(content, theme));
    writeFileSync(join(dir, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(dir, "run.cjs"), pathToFileURL(join(dir, "page.html")).href], { timeout: 50000 });
    const s = JSON.parse(stdout) as Record<string, string>;
    expect(s).toMatchObject({ th: "rgb(1, 2, 3)", thColor: "rgb(4, 5, 6)", td: "2px", h: "40px", card: "rgb(7, 8, 9)", cardRadius: "20px", button: "rgb(10, 11, 12)", stat: "48px", inline: "rgb(200, 0, 0)" });
    // Unstyled elements keep the kit's look.
    expect(s.kitTh).not.toBe("rgb(1, 2, 3)");
    expect(s.kitTd).not.toBe("2px");
    expect(s.kitCard).toBe("rgb(28, 28, 28)");
    expect(s.kitH).not.toBe("40px");
    expect(s.kitButton).not.toBe("rgb(10, 11, 12)");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
