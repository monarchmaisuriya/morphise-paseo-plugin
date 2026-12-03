import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { htmlPage, themeCss } from "./page";

// Supply an existing Playwright installation explicitly; this optional test installs nothing.
const enabled = process.env.MORPHISE_BROWSER_TESTS === "1" && !!process.env.PLAYWRIGHT_MODULE;

const theme = themeCss({ surface0: "#16181d", surface1: "#22252c", surface2: "#2c3038", foreground: "#edf0f4", foregroundMuted: "#a3adbc", border: "#697484", accent: "#597fff", accentForeground: "#ffffff", statusSuccess: "#298050", statusWarning: "#b78020", statusDanger: "#ce4545" }, { sans: "Arial, sans-serif", mono: "monospace" }, ["#597fff", "#bf63db"]);

const MEASURE = `<script>
addEventListener('load',function(){
  function gap(a,b){return Math.round(document.querySelector(b).getBoundingClientRect().top-document.querySelector(a).getBoundingClientRect().bottom)}
  var out={};
  try{out=measure(gap)}catch(e){out={error:String(e)}}
  parent.document.title=JSON.stringify(out);
});
</script>`;

async function render(content: string, width = 700) {
  const temp = mkdtempSync(join(tmpdir(), "morphise-rhythm-"));
  try {
    const file = join(temp, "page.html");
    const document = htmlPage(content + MEASURE, theme).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
    writeFileSync(file, `<title>pending</title><iframe style="width:${width}px;height:3000px;border:0" srcdoc="${document}"></iframe>`);
    const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE);(async()=>{const browser=await chromium.launch({headless:true});try{const page=await browser.newPage();page.on('pageerror',e=>console.error(e.stack));await page.route('http**/*',route=>route.abort());await page.goto(process.argv[1]);await page.waitForFunction(()=>document.title.startsWith('{'),{},{timeout:10000});console.log(await page.title());}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});`;
    const result = await promisify(execFile)(process.execPath, ["-e", runner, pathToFileURL(file).href], { encoding: "utf8", timeout: 20000 });
    return JSON.parse(result.stdout.trim());
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

it.skipIf(!enabled)("spaces a page's plain top-level blocks and a card's contents", { timeout: 30000 }, async () => {
  const report = await render(`<h1 id="h">Release health</h1><p id="p" class="muted">Takeaway.</p><div id="chips" class="row"><span class="chip good">Passing</span></div>
<div id="stats" class="grid"><div class="stat"><span class="label">Orders</span><span class="value">12</span></div></div>
<div id="card" class="card"><h3 id="ch">Card</h3><p id="cp">Body</p><ul id="cl"><li>One</li></ul></div>
<table id="t"><tr><td>a</td></tr></table>
<script>function measure(gap){return {heading:gap('#h','#p'),blocks:gap('#p','#chips'),grid:gap('#chips','#stats'),card:gap('#stats','#card'),inCardHeading:gap('#ch','#cp'),inCard:gap('#cp','#cl'),table:gap('#card','.mk-table')}}</script>`);
  expect(report).toEqual({ heading: 8, blocks: 12, grid: 12, card: 12, inCardHeading: 8, inCard: 8, table: 12 });
});

it.skipIf(!enabled)("spaces the blocks inside a page's single wrapper element", { timeout: 30000 }, async () => {
  const report = await render(`<main><div><h2 id="h">Title</h2><p id="a">One</p><p id="b">Two</p></div></main><script>function measure(gap){return {heading:gap('#h','#a'),blocks:gap('#a','#b')}}</script>`);
  expect(report).toEqual({ heading: 8, blocks: 12 });
});

it.skipIf(!enabled)("adds nothing where the page set its own flex, grid or margins", { timeout: 30000 }, async () => {
  const report = await render(`<style>body{display:flex;flex-direction:column;gap:4px}.card{display:grid;gap:2px}#own{margin-top:30px}</style><p id="a">One</p><p id="b">Two</p><div class="card"><p id="c">In</p><p id="d">Card</p></div><script>function measure(gap){return {body:gap('#a','#b'),card:gap('#c','#d')}}</script>`);
  expect(report).toEqual({ body: 4, card: 2 });
  const own = await render(`<style>#b{margin-top:30px}</style><p id="a">One</p><p id="b">Two</p><script>function measure(gap){return {own:gap('#a','#b')}}</script>`);
  expect(own).toEqual({ own: 30 });
});

it.skipIf(!enabled)("keeps the shared tooltip where the kit places it", { timeout: 30000 }, async () => {
  const report = await render(`<p>Intro</p><p id="hint" data-tip="Meaning">Hover</p><script>function measure(){var el=document.getElementById('hint');el.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));var tip=document.querySelector('.mk-tip');return {margin:getComputedStyle(tip).marginTop}}</script>`);
  expect(report).toEqual({ margin: "0px" });
});

it.skipIf(!enabled)("draws every area fill before any line, lighter when series overlap", { timeout: 30000 }, async () => {
  const report = await render(`<div id="c"></div><script>Morphise.chart('#c',{type:'area',labels:['a','b','c'],series:[{name:'x',values:[1,3,2]},{name:'y',values:[2,1,3]}]});
function measure(){var paths=[].slice.call(document.querySelectorAll('#c path'));var kinds=paths.map(function(p){return p.hasAttribute('fill-opacity')?'fill':'line'});return {order:kinds.join(','),opacity:paths[0].getAttribute('fill-opacity')}}</script>`);
  expect(report).toEqual({ order: "fill,fill,line,line", opacity: "0.08" });
});

it.skipIf(!enabled)("keeps a single area series at its fuller fill", { timeout: 30000 }, async () => {
  const report = await render(`<div id="c"></div><script>Morphise.chart('#c',{type:'area',labels:['a','b'],series:[{name:'x',values:[1,3]}]});function measure(){return {opacity:document.querySelector('#c path[fill-opacity]').getAttribute('fill-opacity')}}</script>`);
  expect(report).toEqual({ opacity: "0.18" });
});

it.skipIf(!enabled)("shows a donut legend's label and value apart", { timeout: 30000 }, async () => {
  const report = await render(`<div id="c"></div><script>Morphise.chart('#c',{type:'donut',labels:['Reviewed','Open'],series:[{name:'x',values:[3,1]}]});
function measure(){var item=document.querySelector('#c .mk-legend span');var value=item.querySelector('.mk-legend-value');return {label:item.querySelector('.mk-legend-label').textContent,value:value.textContent,apart:Math.round(value.getBoundingClientRect().left-item.querySelector('.mk-legend-label').getBoundingClientRect().right)>=6}}</script>`);
  expect(report).toEqual({ label: "Reviewed", value: "3 (75%)", apart: true });
});

it.skipIf(!enabled)("keeps inline chips on one line, adds no space for hidden elements and leaves positioned boxes in place", { timeout: 30000 }, async () => {
  const report = await render(`<p hidden>Not shown</p><p id="first">First</p><div class="card" id="card" style="position:relative"><span class="chip" id="c1">a</span> <span class="chip" id="c2">b</span><p id="badge" style="position:absolute;top:4px;right:4px;margin:0">Badge</p><p id="body">Body</p></div>
<script>function measure(gap){var r=function(s){return document.querySelector(s).getBoundingClientRect()};return {first:Math.round(r('#first').top-document.body.getBoundingClientRect().top),chips:Math.round(r('#c2').top-r('#c1').top),badge:Math.round(r('#badge').top-r('#card').top)}}</script>`);
  // The badge sits 4px inside the card's 1px border; a flow margin would push it 8px further.
  expect(report).toEqual({ first: 0, chips: 0, badge: 5 });
});

it.skipIf(!enabled)("adds no space inside a chart or player drawn after the page loads", { timeout: 30000 }, async () => {
  const report = await render(`<div id="c"></div><script>addEventListener('load',function(){Morphise.player('#c',{height:160,scenes:[{caption:'One',draw:function(){}}]})});
function measure(gap){return {gap:gap('#c .mk-stage','#c .mk-caption')}}</script>`);
  expect(report).toEqual({ gap: 8 });
});

it.skipIf(!enabled)("judges a body by the layout its own style script applies", { timeout: 30000 }, async () => {
  const report = await render(`<p id="a">One</p><p id="b">Two</p><script>var s=document.createElement('style');s.textContent='body{display:flex;flex-direction:column;gap:4px}';document.addEventListener('DOMContentLoaded',function(){document.head.appendChild(s)});function measure(gap){return {gap:gap('#a','#b')}}</script>`);
  expect(report).toEqual({ gap: 4 });
});
