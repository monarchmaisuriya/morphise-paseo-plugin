import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo 0.21.1's docked sidebar beside the workspace: the chrome row (40px), the nav scroll, the view slot with Morphise's first
// card, the footer and the resize handle; at the right, the workspace tab strip, whose tab cards can start inside the chrome
// row's height (top 35) or below it (top 52).
const page = (tabTop: number) => `<div style="display:flex;height:600px"><div id="box" style="width:360px;display:flex;flex-direction:column;position:relative"><div id="drag"><div id="chrome" style="height:40px"></div></div><div data-testid="sidebar-nav-scroll"><div><div class="row" style="position:relative;display:flex;min-height:36px"><button role="button" data-testid="plugin-sidebar-morphise-search" aria-label="Search" style="position:absolute;inset:0;border:0;background:transparent"></button><div style="pointer-events:none;position:relative;display:flex"><div style="display:contents"><svg width="16" height="16"><rect width="16" height="16"/></svg></div><div>Search</div></div></div></div></div><div data-testid="sidebar-nav-separator"></div><div id="view" style="flex:1"><div id="first-card" style="margin:var(--morphise-rail-head, 8px) 8px 0;height:36px;background:#333"></div></div><div data-testid="sidebar-footer"><div data-testid="sidebar-footer-bottom-line" style="display:flex;min-height:44px"></div></div><div data-testid="left-sidebar-resize-handle" style="position:absolute;right:0;top:0;bottom:0;width:4px"></div></div><div style="flex:1;position:relative"><div style="display:none"><div data-testid="workspace-tabs-row"><div data-testid="workspace-tab-agent_hidden" style="height:28px;width:120px"></div></div></div><div data-testid="workspace-explorer-sidebar" style="position:absolute;right:0;top:${tabTop + 20}px"><div data-testid="workspace-tabs-row"><div data-testid="workspace-tab-files" style="height:28px;width:60px"></div></div></div><div data-testid="workspace-tabs-row" style="position:absolute;top:${tabTop}px;left:0;display:flex"><div data-testid="workspace-tab-agent_a" style="height:28px;width:120px;background:#444"></div></div></div></div>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("starts the rail's first button and the sidebar's first card at the top of the workspace tab cards, with even 8px gutters", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-rail-head-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installSidebarRail}from'${root}/client/polish/web/sidebar-rail';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';setPrefs(polishPrefs({polish:{sidebarRail:true,sidebarRailFill:'bordered'}}));installSidebarRail();`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');const pages=${JSON.stringify({ high: page(35), low: page(52) })};
(async()=>{const server=http.createServer((req,res)=>res.end(req.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><style>body{margin:0;background:#141414}</style>'+pages[req.url.slice(1)]+'<script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:900,height:600}});const base='http://127.0.0.1:'+server.address().port+'/';
for(const k of ['high','low']){await p.goto(base+k);await p.waitForFunction(()=>document.querySelector('[data-morphise-rail="row"]'));await p.waitForTimeout(150);const tops=await p.evaluate(()=>({tab:Math.round(document.querySelector('[data-testid="workspace-tab-agent_a"]').getBoundingClientRect().top),button:Math.round(document.querySelector('[data-morphise-rail="row"]').getBoundingClientRect().top),card:Math.round(document.getElementById('first-card').getBoundingClientRect().top)}));assert.equal(tops.button,tops.tab,k+': the first rail button starts at the tab top '+JSON.stringify(tops));assert.equal(tops.card,tops.tab,k+': the first card starts at the tab top '+JSON.stringify(tops));const column=await p.evaluate(()=>{const x=document.getElementById('box');return{rail:parseFloat(getComputedStyle(x).getPropertyValue('--morphise-rail-width')),card:Math.round(document.getElementById('first-card').getBoundingClientRect().left-x.getBoundingClientRect().left)}});assert.equal(column.card,column.rail,k+': the card starts where the rail column ends, so its gap to the centred 36px buttons matches the 8px on its right '+JSON.stringify(column));}
console.log('PASS rail head')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS rail head");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
