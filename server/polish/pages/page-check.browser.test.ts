// The layout check's measuring script (MEASURE) in a real browser, on a page laid out as html_render draws it.
import { execFile } from "node:child_process";
import { expect, it } from "vitest";
import { htmlPage, themeCss } from "../../../shared/polish/page";
import { MEASURE } from "./page-check";

const colors = { surface0: "#1e1f22", surface1: "#2b2d31", surface2: "#313338", border: "#3f4147", foreground: "#e6e6e6", foregroundMuted: "#9a9ca3", accent: "#5b8cff", accentForeground: "#ffffff", statusSuccess: "#3fb950", statusWarning: "#d29922", statusDanger: "#f85149" };
const theme = themeCss(colors, { sans: "sans-serif", mono: "monospace" }, []);

function measure(body: string): Promise<{ offScale: string[] }> {
  const page = htmlPage(body, theme);
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:700,height:900}});await p.setContent(fs.readFileSync(0,'utf8'));await p.waitForTimeout(100);console.log(JSON.stringify(await p.evaluate(${JSON.stringify(MEASURE)})))}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  return new Promise((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 30000 }, (error, out, err) => (error ? reject(new Error(out + err)) : done(JSON.parse(out.trim().split("\n").at(-1)!))));
    child.stdin!.end(page);
  });
}

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("names text sizes off the theme's type scale and passes a page that keeps to it", { timeout: 60000 }, async () => {
  const off = await measure(`<style>.lead{font-size:1.3rem}th{font-size:.9rem}.pr{font-family:var(--mono);font-size:.85rem}</style>
    <p class="lead">Every fix below is written.</p><table><thead><tr><th>Problem</th><th>PR</th></tr></thead><tbody><tr><td>Rejected</td><td class="pr">Owly #88</td></tr></tbody></table>`);
  expect(off.offScale).toEqual(['19.5px ("Every fix below is written.")', '13.5px ("Problem")', '12.75px ("Owly #88")']);

  const on = await measure(`<style>.lead{font-size:var(--h4)}th{font-size:var(--small)}.pr{font-family:var(--mono);font-size:var(--small)}</style>
    <h2>Fixed</h2><p class="lead">Every fix below is written.</p><table><thead><tr><th>Problem</th><th>PR</th></tr></thead><tbody><tr><td>Rejected</td><td class="pr">Owly #88</td></tr></tbody></table>
    <p class="small muted">Checked just now.</p><svg width="100" height="20"><text x="0" y="14" style="font-size:9px">chart label</text></svg>`);
  expect(on.offScale).toEqual([]);
});

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("draws the kit's own parts on the type scale", { timeout: 60000 }, async () => {
  const kit = await measure(`<div class="grid"><div class="stat"><span class="label">Merged</span><span class="value">3</span></div></div>
    <span class="chip good">Live</span><button>Run</button><input value="text"><select><option>One</option></select>
    <table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Row</td></tr></tbody></table>
    <details><summary>More</summary><p>Inside</p></details><p class="small">Note</p><code>npm test</code><figure class="gallery"><figcaption>Caption</figcaption></figure>`);
  expect(kit.offScale).toEqual([]);
});
