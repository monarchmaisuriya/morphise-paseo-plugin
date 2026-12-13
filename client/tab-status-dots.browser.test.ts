import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Shaped on Paseo 0.21.1's live agent tab: the button, a handle with data-status-bucket, the icon slot holding Paseo's
// StatusIcon box (the provider icon, then its status ring over the icon's corner), then the label.
const tab = (id: string, bucket: string) => `<div role="button" data-testid="workspace-tab-agent_${id}" style="display:flex;position:relative;height:28px"><div data-status-bucket="${bucket}" style="display:flex;position:relative;align-items:center;gap:4px"><div id="icon-${id}" style="position:relative;width:14px;height:14px"><div style="position:relative;width:14px;height:14px"><svg width="14" height="14"><rect width="14" height="14"/></svg><div id="ring-${id}" style="position:absolute;right:-2px;bottom:-2px;width:8px;height:8px;background:#5caaf6"></div></div></div><div>tab ${id}</div></div></div>`;
const page = `<!doctype html><style>:root{--colors-status-success:rgb(48, 164, 108);--colors-status-warning:rgb(224, 176, 64);--colors-status-danger:rgb(229, 72, 77);--colors-foreground-muted:rgb(136, 136, 136);--colors-foreground:rgb(238, 238, 238);--colors-status-dot-running:rgb(92, 170, 246)}body{margin:0;background:#141414}</style><div id="root">${tab("run", "running")}${tab("ask", "needs_input")}${tab("fail", "failed")}${tab("new", "attention")}${tab("seen", "done")}${tab("plain", "none")}</div><script src="/app.js"></script>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws each agent tab's status as a dot after its provider icon, coloured by status and pull request, pulsing while live or unread", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-tab-dots-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installTabStatusDots}from'${root}/client/polish/web/tab-status-dots';import{installStatusDots}from'${root}/client/polish/web/status-dots';import{noteShownPullRequest}from'${root}/client/shown-workspace';installStatusDots();installTabStatusDots();window.setPr=(s)=>noteShownPullRequest(s);`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};export const StyleSheet={create:(s)=>s};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');const page=${JSON.stringify(page)};
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):page));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(400);
const read=()=>p.evaluate(()=>Object.fromEntries(['run','ask','fail','new','seen','plain'].map(id=>{const icon=document.getElementById('icon-'+id),after=getComputedStyle(icon,'::after'),ring=getComputedStyle(document.getElementById('ring-'+id));return[id,{dot:after.content!=='none'?after.backgroundColor:null,pulse:after.animationName,ring:ring.display,right:Math.round(icon.getBoundingClientRect().right-icon.parentElement.getBoundingClientRect().left)}]})));
let g=await read();
assert.equal(g.run.dot,'rgb(92, 170, 246)','running is blue');assert.equal(g.ask.dot,'rgb(224, 176, 64)','waiting on you is amber');assert.equal(g.fail.dot,'rgb(229, 72, 77)','failed is red');assert.equal(g.new.dot,'rgb(238, 238, 238)','an unread finished tab with no pull request is white');assert.equal(g.plain.dot,null,'a tab with no status gets no dot');
{const at=await p.evaluate(()=>{const icon=document.getElementById('icon-run'),label=icon.nextElementSibling,a=getComputedStyle(icon,'::after');return{right:a.right,bottom:a.bottom,width:a.width,iconRight:Math.round(icon.getBoundingClientRect().right),labelLeft:Math.round(label.getBoundingClientRect().left)}});assert.deepEqual([at.right,at.bottom,at.width],['-3px','-3px','6px'],'the dot sits on the provider icon\u2019s lower-right corner '+JSON.stringify(at));assert.ok(at.labelLeft-at.iconRight>=4,'the label keeps Paseo\u2019s own gap after the icon '+JSON.stringify(at));}assert.equal(g.run.ring,'none','Paseo\\u2019s ring over the provider icon is hidden');assert.equal(g.plain.ring,'block','tabs without a status keep their parts');
assert.equal(g.run.pulse,'morphise-status-pulse');assert.equal(g.new.pulse,'morphise-status-pulse','an unread finished tab pulses');assert.equal(g.seen.pulse,'none','a seen finished tab holds still');assert.equal(g.seen.dot,'rgb(136, 136, 136)','a seen finished tab is grey');await p.evaluate(()=>document.getElementById('icon-seen').closest('[data-testid^="workspace-tab-agent_"]').setAttribute('aria-selected','true'));await p.waitForTimeout(50);assert.equal((await read()).seen.dot,'rgb(238, 238, 238)','the selected tab shows its grey dot white');await p.evaluate(()=>document.getElementById('icon-seen').closest('[data-testid^="workspace-tab-agent_"]').setAttribute('aria-selected','false'));
await p.evaluate(()=>window.setPr('merged'));await p.waitForTimeout(100);g=await read();assert.equal(g.seen.dot,'rgb(163, 113, 247)','with a merged pull request a finished tab is purple');assert.equal(g.run.dot,'rgb(92, 170, 246)','a running tab stays blue');
await p.evaluate(()=>window.setPr('draft'));await p.waitForTimeout(100);g=await read();assert.equal(g.seen.dot,'rgb(48, 164, 108)','a draft counts as an open pull request: green');
await p.evaluate(()=>document.querySelector('[data-testid="workspace-tab-agent_seen"] > div').setAttribute('data-status-bucket','running'));await p.waitForTimeout(500);g=await read();assert.equal(g.seen.dot,'rgb(92, 170, 246)','a tab that starts running turns blue');
await p.emulateMedia({reducedMotion:'reduce'});g=await read();assert.equal(g.run.pulse,'none','reduced motion stills the pulse');
console.log('PASS tab dots')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS tab dots");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
