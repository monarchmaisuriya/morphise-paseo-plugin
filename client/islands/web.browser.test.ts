import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The fixture mirrors the wide shell of Paseo 0.22.4: a row holding the sidebar's slot, a gap and the content.
it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("floats the sidebar and the workspace as rounded panels, and leaves no trace when turned off", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-islands-")), root = resolve(__dirname, "../..");
  try {
    const result = await build({ stdin: { contents: `import{setIslands,removeIslands,restoreIslandsFromCache}from'${root}/client/islands/web';const p={sea:'rgb(40, 42, 41)',surface:'rgb(24, 27, 26)',border:'#333'};window.islands=(on,spacing='comfortable',panes=true)=>setIslands(on,spacing,p,panes);window.stopIslands=removeIslands;window.restore=restoreIslandsFromCache;`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS islands");
  } finally { await rm(temp, { recursive: true, force: true }); }
});

const html = '<!doctype html><html><body style="margin:0"><div data-testid="wide-shell"><div id="row" style="display:flex;flex-direction:row;height:600px;width:1200px"><div id="slot" data-testid="leading-region-slot" style="width:300px;display:flex"><div style="flex:1">Sidebar</div></div><div style="width:1px"></div><div style="display:contents"><div id="content" style="flex:1">Workspace</div></div></div></div><script src="/app.js"></script></body></html>';

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):${JSON.stringify(html)}));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:1200,height:600}});const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port);
const look=()=>p.evaluate(()=>{const read=id=>{const e=document.getElementById(id),s=getComputedStyle(e);return[s.marginTop,s.marginLeft,s.borderTopLeftRadius]};return{sea:getComputedStyle(document.getElementById('row')).backgroundColor,slot:read('slot'),content:read('content')}});
const traces=()=>p.evaluate(()=>[...document.querySelectorAll('*')].flatMap(e=>[...e.attributes].map(a=>a.name)).filter(n=>/^data-mi-|^data-morphise-floating/.test(n)).concat(document.getElementById('morphise-islands')?['style']:[]));
const plain=await look();
await p.evaluate(()=>window.islands(true));await p.waitForTimeout(300);
assert.deepEqual(await look(),{sea:'rgb(40, 42, 41)',slot:['10px','10px','16px'],content:['10px','10px','16px']},'comfortable spacing');
assert.ok((await traces()).includes('data-morphise-floating-header'),'the root says the header floats');
await p.evaluate(()=>window.islands(true,'airy',false));await p.waitForTimeout(300);assert.deepEqual((await look()).slot,['16px','16px','22px'],'airy spacing');
assert.ok(!(await traces()).includes('data-morphise-floating-header'),'a docked header is not marked as floating');
await p.evaluate(()=>window.islands(false));await p.waitForTimeout(300);assert.deepEqual(await look(),plain,'off restores the layout');assert.deepEqual(await traces(),[],'off leaves nothing behind');
await p.evaluate(()=>window.islands(true));await p.waitForTimeout(300);await p.evaluate(()=>window.stopIslands());await p.waitForTimeout(300);assert.deepEqual(await look(),plain,'stopping restores the layout');assert.deepEqual(await traces(),[],'stopping leaves nothing behind');
await p.reload();assert.equal(await p.evaluate(()=>window.restore()),true,'the last choice is restored at the next start');await p.waitForTimeout(300);assert.equal((await look()).slot[0],'10px');
assert.deepEqual(errors,[]);console.log('PASS islands');}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});`;
