import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo 0.21.1's wide window row (_layout.tsx workspaceChrome): the docked sidebar (marked by its resize handle), a 1px division
// gap, then the content column holding the chat pane and, at its right, the Explorer panel; a zero-size element follows, and
// hidden workspaces keep their own tab rows and Explorer panels mounted. The status bar mounts inside the root.
const page = `<!doctype html><style>html,body,#root{height:100%;margin:0;background:#141414}*{box-sizing:border-box}</style><div id="root" style="display:flex;flex-direction:column"><div id="row" style="display:flex;flex:1;min-height:0"><div id="sidebar" style="width:300px;display:flex;flex-direction:column;position:relative"><div style="position:absolute;right:0;top:0;bottom:0;width:6px"><div data-testid="left-sidebar-resize-handle" style="width:6px;height:100%"></div></div><div style="flex:1"></div><div id="sidebar-foot" style="height:10px"></div></div><div style="width:1px"></div><div id="content" style="flex:1;display:flex;min-height:0"><div style="display:none"><div data-testid="workspace-explorer-sidebar"><div data-testid="workspace-tabs-row"></div></div><div data-testid="workspace-tabs-row"></div></div><div id="workspace" style="flex:1;display:flex;min-height:0"><div id="chat" style="flex:1;display:flex;flex-direction:column"><div><div data-testid="workspace-tabs-row" style="height:30px"></div></div><div style="flex:1"></div><div id="chat-foot" style="height:10px"></div></div><div id="explorer-frame" style="width:240px;display:flex;flex-direction:column"><div data-testid="workspace-explorer-sidebar" style="flex:1;display:flex;flex-direction:column"><div data-testid="workspace-tabs-row" style="height:30px"></div><div style="flex:1"></div><div id="explorer-foot" style="height:10px"></div></div></div></div></div><div style="position:absolute;width:0;height:0"></div></div><div id="mount"></div></div><script src="/app.js"></script>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("puts the status bar under the chat pane only: both side panels keep the full window height", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-bar-column-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{mountStatusBar}from'${root}/client/web';const bar=document.createElement('div');bar.setAttribute('data-testid','morphise-status-bar');bar.textContent='bar';document.getElementById('mount').appendChild(bar);window.unmountBar=mountStatusBar(bar,28);`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};export const StyleSheet={create:(s)=>s};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');const page=${JSON.stringify(page)};
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):page));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:1200,height:700}});await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForFunction(()=>document.querySelector('[data-testid="morphise-status-bar"]:popover-open'));await p.waitForTimeout(100);
const g=await p.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect();const bar=document.querySelector('[data-testid="morphise-status-bar"]').getBoundingClientRect();return{chatLeft:Math.round(r('chat').left),chatRight:Math.round(r('chat').right),explorerBottom:Math.round(r('explorer-foot').bottom),barLeft:Math.round(bar.left),barRight:Math.round(bar.right),barTop:Math.round(bar.top),barHeight:Math.round(bar.height),contentLeft:Math.round(r('content').left),sidebarBottom:Math.round(r('sidebar-foot').bottom),chatBottom:Math.round(r('chat-foot').bottom),rootHeight:Math.round(r('root').height)}});
assert.equal(g.barLeft,g.chatLeft,'the bar starts at the chat pane '+JSON.stringify(g));assert.equal(g.barRight,g.chatRight,'and ends at the chat pane, not under the Explorer');assert.equal(g.explorerBottom,700,'the Explorer keeps the full window height');assert.equal(g.barHeight,28);assert.equal(g.barTop,700-28);
assert.equal(g.sidebarBottom,700,'the sidebar keeps the full window height');assert.equal(g.chatBottom,700-28,'the chat pane ends at the bar');assert.equal(g.rootHeight,700,'the root keeps the window height');
await p.evaluate(()=>{window.unmountBar();document.querySelector('[data-testid="morphise-status-bar"]').remove()});const after=await p.evaluate(()=>({chat:Math.round(document.getElementById('chat-foot').getBoundingClientRect().bottom),host:document.querySelectorAll('[data-morphise-bar-host]').length}));assert.deepEqual(after,{chat:700,host:0},'stopping restores the content column');
console.log('PASS bar column')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS bar column");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
