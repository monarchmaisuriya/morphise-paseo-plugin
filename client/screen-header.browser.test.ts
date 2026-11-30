import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The fixture mirrors Paseo 0.18.1's ScreenHeader (packages/app/src/components/headers/screen-header.tsx): composer-dock-header,
// an inner view, then the row with a 1px bottom rule holding a left and a right group.
it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("removes the screen header's divider and hides its buttons, and restores both", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-screen-header-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installScreenHeader}from'${root}/client/polish/web/screen-header';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';window.header=(polish)=>setPrefs(polishPrefs({polish}));window.header({});window.remove=installScreenHeader();`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS screen header");
  } finally { await rm(temp, { recursive: true, force: true }); }
});

const html = '<!doctype html><html><body style="margin:0;background:#141414;color:#eee"><div data-testid="composer-dock-header"><div><div id="row" style="display:flex;height:48px;border-bottom:1px solid rgb(68, 68, 68)"><div id="left" style="flex:1"><span data-testid="workspace-header-title">Title</span></div><div id="right" style="display:flex"><div id="workspace-header-actions" style="display:flex"><div role="toolbar" style="display:flex"><div id="stats-slot"><div role="button" aria-label="Session stats">Stats</div></div><div id="remind-slot"><div role="button" aria-label="Remind me">Remind</div></div></div><div id="editor-slot"><div><div role="button" data-testid="workspace-open-in-editor-primary">Editor</div></div></div><div id="git-slot"><div role="button" data-testid="changes-primary-cta">Archive workspace</div></div><div id="explorer-slot" data-testid="workspace-explorer-toggle" role="button">E</div></div></div></div></div></div><div data-testid="workspace-tabs-row" style="height:40px"><div data-testid="workspace-tabs-scroll" style="display:flex"><div style="display:flex;align-items:center"><button id="tab" data-testid="workspace-tab-agent_fixture" style="height:28px">Agent tab</button></div></div></div><script src="/app.js"></script>';

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):${JSON.stringify(html)}));
(async()=>{await new Promise(r=>server.listen(0,r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForTimeout(100);
const rule=()=>p.locator('#row').evaluate(e=>getComputedStyle(e).borderBottomColor);const shown=()=>p.locator('#right').isVisible();
assert.equal(await rule(),'rgb(68, 68, 68)','defaults keep the divider');assert.equal(await shown(),true,'defaults keep the buttons');assert.equal(await p.locator('#right').evaluate(e=>getComputedStyle(e).paddingTop),'2px','defaults add slight top spacing');
await p.evaluate(()=>window.header({headerDivider:false}));await p.waitForTimeout(50);assert.equal(await rule(),'rgba(0, 0, 0, 0)','divider off clears the rule');assert.equal(await shown(),true,'buttons stay while only the divider is off');
await p.evaluate(()=>window.header({headerButtons:false}));await p.waitForTimeout(50);assert.equal(await rule(),'rgb(68, 68, 68)','divider back on');assert.equal(await shown(),false,'buttons off hides the right group');assert.equal(await p.locator('#left').isVisible(),true,'the title stays');
await p.evaluate(()=>window.header({}));await p.waitForTimeout(50);assert.equal(await shown(),true,'buttons return');assert.equal(await p.locator('[data-morphise-header-hidden]').count(),0,'no individually hidden buttons left');
await p.evaluate(()=>window.header({headerHidden:['git','plugin:Session stats']}));await p.waitForTimeout(50);const vis=id=>p.locator(id).isVisible();assert.equal(await vis('#git-slot'),false,'a single built-in button can be hidden');assert.equal(await vis('#stats-slot'),false,'a single plugin button can be hidden by title');assert.equal(await vis('#remind-slot'),true,'other plugin buttons stay');assert.equal(await vis('#editor-slot'),true,'other built-in buttons stay');assert.equal(await vis('#explorer-slot'),true);await p.evaluate(()=>window.header({headerButtonsTop:4}));await p.waitForTimeout(50);assert.equal(await p.locator('#right').evaluate(e=>getComputedStyle(e).paddingTop),'4px','space above the buttons applies');assert.equal(await vis('#git-slot'),true,'unhiding restores the button');await p.evaluate(()=>window.header({}));await p.waitForTimeout(50);assert.equal(await p.locator('#right').evaluate(e=>getComputedStyle(e).paddingTop),'2px','default top space returns');await p.evaluate(()=>window.header({headerButtonsTop:0}));await p.waitForTimeout(50);assert.equal(await p.locator('#right').evaluate(e=>getComputedStyle(e).paddingTop),'0px','None removes top space');await p.evaluate(()=>window.header({headerDivider:false,headerButtons:false}));await p.waitForTimeout(50);const margins=await p.locator('#tab').evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest('[data-testid="workspace-tabs-row"]').getBoundingClientRect();return{top:r.top-document.querySelector('[data-testid="workspace-header-title"]').getBoundingClientRect().bottom,bottom:p.bottom-r.bottom}});assert.ok(Math.abs(margins.top-margins.bottom)<=1,'tab has balanced upper/lower margins');await p.evaluate(()=>window.remove());assert.equal(await rule(),'rgb(68, 68, 68)','stopping restores the divider');assert.equal(await shown(),true,'stopping restores the buttons');
assert.deepEqual(errors,[]);console.log('PASS screen header: divider, buttons, single buttons, top space, restore');}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});`;
