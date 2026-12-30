import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo 0.23's window as Morphise Glass sees it: the sidebar slot inside the shell, the screen header and the message box.
const page = "<!doctype html><style>:root{--colors-surface0:#141414;--colors-surface-sidebar:#0e0e0e}body{margin:0;font:14px system-ui;color:#eee;background:#141414}</style><div id=\"root\" style=\"background:var(--colors-surface0);height:100vh\"><div data-testid=\"wide-shell\" style=\"display:flex;height:100%;background:var(--colors-surface0)\"><div data-testid=\"leading-region-slot\" style=\"width:300px;padding:8px;box-sizing:border-box\"><div style=\"height:100%;background:var(--colors-surface-sidebar);padding:12px\"><div data-testid=\"morphise-status-sticky-ongoing\" style=\"padding:8px\">Ongoing 1</div><div style=\"padding:8px\">Experiment</div><div style=\"padding:8px\">Paseo Plugins</div></div></div><div style=\"flex:1;display:flex;flex-direction:column\"><div data-testid=\"composer-dock-header\" style=\"height:44px;padding:12px;background:var(--colors-surface0)\">Paseo Plugins</div><div style=\"flex:1;padding:20px\">Chat text here</div><div data-testid=\"message-input-root\" style=\"padding:16px\"><div><div><div style=\"background:#1b1b1b;padding:20px;border-radius:12px\"><div><div><div data-prompt-editor contenteditable=\"true\" aria-placeholder=\"Message the agent\" style=\"background:transparent;border:0;color:#eee;width:100%\"><p></p></div></div></div></div></div></div></div></div></div></div>";

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
const html=${JSON.stringify(page)}+'<script src="/app.js"></script>';
(async()=>{const server=http.createServer((req,res)=>res.end(req.url==='/app.js'?fs.readFileSync(process.argv[2]):html));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.evaluate(()=>{window.off=G.installGlass()});await p.waitForFunction(()=>document.querySelector('[data-morphise-glass-lens]'));
const read=()=>p.evaluate(()=>{const s=e=>getComputedStyle(document.querySelector(e));const pane=document.querySelector('[data-testid="leading-region-slot"]>*');return{shell:s('[data-testid="wide-shell"]').backgroundColor,pane:getComputedStyle(pane).backgroundColor,sheen:getComputedStyle(pane).backgroundImage,paneFilter:getComputedStyle(pane).backdropFilter,card:getComputedStyle(document.querySelector('[data-testid="message-input-root"]>div>div>div')).backdropFilter,body:getComputedStyle(document.body).backgroundImage}});
const on=await read();
assert.equal(on.shell,'rgba(0, 0, 0, 0)','the window shell lets the backdrop through');assert.match(on.body,/radial-gradient/,'the backdrop is painted');
assert.equal(on.pane,'rgba(255, 255, 255, 0.04)','the sidebar is a light, colourless translucent tint');assert.ok([...on.body.matchAll(/rgba?\\((\\d+), (\\d+), (\\d+)/g)].every(m=>m[1]===m[2]&&m[2]===m[3]),'the backdrop behind the glass has no coloured glow: '+on.body);assert.match(on.sheen,/radial-gradient/,'with a sheen from the light');assert.match(on.paneFilter,/morphise-glass-lens-\\d+.*blur/,'Chromium bends the sidebar backdrop through its own lens map');
assert.match(on.card,/blur/,'the message box is frosted');
await p.evaluate(()=>window.off());const off=await read();
assert.notEqual(off.shell,'rgba(0, 0, 0, 0)','turning Glass off restores the shell colour');assert.equal(off.paneFilter,'none','and removes the glass');
assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-morphise-glass-shell]').length),0,'and leaves no marks or filter behind');assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-morphise-glass-lens], filter').length),0,'and no lens');
assert.deepEqual(errors,[]);console.log('PASS glass')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws Morphise Glass over a painted backdrop and removes it cleanly", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-glass-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ entryPoints: [join(root, "client/glass/web.ts")], bundle: true, write: false, format: "iife", globalName: "G", plugins: [{ name: "rn", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS glass");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
