import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Shaped on Paseo 0.21.1's live desktop window (read over the DevTools protocol): the window row holds the sidebar slot and
// a display: contents wrapper; inside it, a run of same-sized boxes down to the shown workspace pane (workspace-pane-main).
// Another open workspace's pane stays mounted with no size. With the Explorer open, the chat boxes stop short of it.
const page = (explorer: boolean) => `<!doctype html><style>html,body,#root{height:100%;margin:0;background:#141414}*{box-sizing:border-box}div{display:flex;flex-direction:column;position:relative}</style><div id="root"><div id="row" style="flex-direction:row;flex:1;min-height:0"><div data-testid="leading-region-slot" id="sidebar" style="width:300px"><div style="flex:1"></div><div id="sidebar-foot" style="height:10px"></div></div><div style="display:contents"><div id="shell" style="flex:1;flex-direction:row;min-height:0"><div style="display:none"><div data-testid="workspace-pane-main"></div></div><div id="chat-area" style="flex:1;min-height:0"><div style="flex:1;min-height:0"><div data-testid="workspace-pane-main" id="pane" style="flex:1;min-height:0"><div style="flex:1"></div><div id="chat-foot" style="height:10px"></div></div></div></div>${explorer ? `<div data-testid="workspace-explorer-sidebar" style="width:240px"><div style="flex:1"></div><div id="explorer-foot" style="height:10px"></div></div>` : ""}</div></div></div><div id="mount"></div></div><script src="/app.js"></script>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("puts the status bar under the chat area only: the sidebar and the Explorer keep the full window height", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-bar-area-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{mountStatusBar}from'${root}/client/web';const bar=document.createElement('div');bar.setAttribute('data-testid','morphise-status-bar');bar.textContent='bar';document.getElementById('mount').appendChild(bar);window.unmountBar=mountStatusBar(bar,28);`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};export const StyleSheet={create:(s)=>s};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');const pages=${JSON.stringify({ plain: page(false), explorer: page(true) })};
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):pages[q.url.slice(1)]));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:1200,height:700}});
for(const k of ['plain','explorer']){await p.goto('http://127.0.0.1:'+server.address().port+'/'+k);await p.waitForFunction(()=>document.querySelector('[data-testid="morphise-status-bar"]:popover-open'));await p.waitForTimeout(150);
const g=await p.evaluate(()=>{const r=id=>document.getElementById(id)?.getBoundingClientRect();const bar=document.querySelector('[data-testid="morphise-status-bar"]').getBoundingClientRect();return{barLeft:Math.round(bar.left),barRight:Math.round(bar.right),barTop:Math.round(bar.top),areaLeft:Math.round(r('chat-area').left),areaRight:Math.round(r('chat-area').right),sidebarBottom:Math.round(r('sidebar-foot').bottom),chatBottom:Math.round(r('chat-foot').bottom),explorerBottom:r('explorer-foot')?Math.round(r('explorer-foot').bottom):null,rootHeight:Math.round(r('root').height)}});
assert.equal(g.barLeft,g.areaLeft,k+': the bar starts where the sidebar ends '+JSON.stringify(g));assert.equal(g.barRight,g.areaRight,k+': and ends at the chat area, not under the Explorer');assert.equal(g.barTop,672);assert.equal(g.areaLeft,300,k+': the chat area starts at the sidebar edge');assert.equal(g.areaRight,k==='explorer'?960:1200,k+': and stops at the Explorer');
assert.equal(g.sidebarBottom,700,k+': the sidebar keeps the full window height');assert.equal(g.chatBottom,672,k+': the chat ends at the bar');if(k==='explorer')assert.equal(g.explorerBottom,700,'the Explorer keeps the full window height');assert.equal(g.rootHeight,700);}
await p.evaluate(()=>{document.getElementById('sidebar').style.display='none';document.getElementById('mount').style.display='none'});await p.waitForTimeout(150);{const f=await p.evaluate(()=>({chat:Math.round(document.getElementById('chat-foot').getBoundingClientRect().bottom),host:document.querySelectorAll('[data-morphise-bar-host]').length,root:Math.round(document.getElementById('root').getBoundingClientRect().height)}));assert.deepEqual(f,{chat:700,host:0,root:700},'with the bar hidden (focus mode hides the sidebar it is drawn from) the chat runs to the window foot '+JSON.stringify(f));}await p.evaluate(()=>{document.getElementById('sidebar').style.display='';document.getElementById('mount').style.display=''});await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>Math.round(document.getElementById('chat-foot').getBoundingClientRect().bottom)),672,'leaving focus mode brings the bar room back');await p.evaluate(()=>{window.unmountBar();document.querySelector('[data-testid="morphise-status-bar"]').remove()});const after=await p.evaluate(()=>({chat:Math.round(document.getElementById('chat-foot').getBoundingClientRect().bottom),host:document.querySelectorAll('[data-morphise-bar-host]').length}));assert.deepEqual(after,{chat:700,host:0},'stopping restores the chat area');
console.log('PASS bar area')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS bar area");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
