import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Shaped on Paseo 0.21.1's live agent tab: the button, a handle with data-status-bucket, the icon slot holding Paseo's
// StatusIcon box (the provider icon, then its status ring over the icon's corner), then the label.
const tab = (id: string, bucket: string, kind = "agent_") => `<div role="button" data-testid="workspace-tab-${kind}${id}" style="display:flex;position:relative;height:28px"><div data-status-bucket="${bucket}" style="display:flex;position:relative;align-items:center;gap:4px"><div id="icon-${id}" style="position:relative;width:14px;height:14px"><div style="position:relative;width:14px;height:14px"><svg width="14" height="14"><rect width="14" height="14"/></svg><div id="ring-${id}" style="position:absolute;right:-2px;bottom:-2px;width:8px;height:8px;background:#5caaf6"></div></div></div><div>tab ${id}</div></div></div>`;
const page = `<!doctype html><style>:root{--colors-status-success:rgb(48, 164, 108);--colors-status-warning:rgb(224, 176, 64);--colors-status-danger:rgb(229, 72, 77);--colors-foreground-muted:rgb(136, 136, 136);--colors-foreground:rgb(238, 238, 238);--colors-status-dot-running:rgb(92, 170, 246)}body{margin:0;background:#141414}</style><div id="root"><button data-testid="composer-parent-agent-pill"><span>Back</span><div><div id="parent-ring" data-testid="status-ring" style="width:14px;height:14px"><div></div><div></div><div></div></div></div>Parent</button><div data-testid="status-ring" id="other"><div></div></div>${tab("run", "running")}${tab("ask", "needs_input")}${tab("fail", "failed")}${tab("new", "attention")}${tab("seen", "done")}${tab("plain", "none")}${tab("draft", "running", "draft_")}</div><script src="/app.js"></script>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws each agent tab's status as a dot after its provider icon, coloured by status and pull request, pulsing while live or unread", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-tab-dots-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installTabStatusDots}from'${root}/client/polish/web/tab-status-dots';import{installStatusDots}from'${root}/client/polish/web/status-dots';installStatusDots();installTabStatusDots();`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};export const StyleSheet={create:(s)=>s};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');const page=${JSON.stringify(page)};
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):page));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(400);
const read=()=>p.evaluate(()=>Object.fromEntries(['run','ask','fail','new','seen','plain','draft'].map(id=>{const icon=document.getElementById('icon-'+id),after=getComputedStyle(icon,'::after'),ring=getComputedStyle(document.getElementById('ring-'+id));return[id,{dot:after.content!=='none'?after.borderTopColor:null,track:after.borderRightColor,spin:after.animationName+' '+after.animationDuration,ring:ring.display,right:Math.round(icon.getBoundingClientRect().right-icon.parentElement.getBoundingClientRect().left)}]})));
let g=await read();
const parent=()=>p.evaluate(()=>{const ring=document.getElementById('parent-ring'),style=getComputedStyle(ring);return {dot:style.borderTopColor,spin:style.animationName+' '+style.animationDuration,center:getComputedStyle(ring.lastChild).display,width:ring.offsetWidth,other:getComputedStyle(document.querySelector('#other div')).display}});
for(const name of ['status-ring','status-waiting-ring']){
  await p.evaluate(name=>document.getElementById('parent-ring').setAttribute('data-testid',name),name);
  assert.deepEqual(await parent(),{dot:g.run.dot,spin:g.run.spin,center:'none',width:14,other:'block'});
}
assert.equal(g.run.dot,'rgb(92, 170, 246)','running is blue');assert.equal(g.ask.dot,'rgb(224, 176, 64)','waiting on you is yellow');assert.equal(g.fail.dot,'rgb(229, 72, 77)','failed is red');assert.equal(g.new.dot,'rgb(48, 164, 108)','an unread finished tab is green');assert.ok(g.run.track!==g.run.dot,'a faint track under the bright quarter');assert.equal(g.plain.dot,null,'a tab with no status gets no dot');assert.equal(g.draft.dot,'rgb(92, 170, 246)','a draft tab creating its agent gets the running dot');assert.equal(g.draft.ring,'none','and Paseo\u2019s ring on it is hidden');
{const at=await p.evaluate(()=>{const icon=document.getElementById('icon-run'),label=icon.nextElementSibling,a=getComputedStyle(icon,'::before');return{right:a.right,bottom:a.bottom,width:a.width,iconRight:Math.round(icon.getBoundingClientRect().right),labelLeft:Math.round(label.getBoundingClientRect().left)}});assert.deepEqual([at.right,at.bottom,at.width],['-3px','-3px','11px'],'the spinner\u2019s disc sits on the provider icon\u2019s lower-right corner '+JSON.stringify(at));assert.ok(at.labelLeft-at.iconRight>=4,'the label keeps Paseo\u2019s own gap after the icon '+JSON.stringify(at));}assert.equal(g.run.ring,'none','Paseo\\u2019s ring over the provider icon is hidden');assert.equal(g.plain.ring,'block','tabs without a status keep their parts');
assert.equal(g.run.spin,'morphise-status-spin 0.9s','working turns fast');assert.equal(g.ask.spin,'morphise-status-spin 2.4s','waiting on you turns slowly');assert.equal(g.fail.spin,'morphise-status-spin 2.4s');assert.equal(g.new.spin,'morphise-status-spin 2.4s','an unread finished tab turns slowly');assert.equal(g.seen.dot,null,'a seen finished tab with no pull request shows no dot');assert.equal(g.seen.ring,'block','and keeps Paseo\u2019s own parts');
await p.evaluate(()=>document.querySelector('[data-testid="workspace-tab-agent_seen"] > div').setAttribute('data-status-bucket','running'));await p.waitForTimeout(500);g=await read();assert.equal(g.seen.dot,'rgb(92, 170, 246)','a tab that starts running turns blue');assert.equal(g.seen.spin,'morphise-status-spin 0.9s','and fast');
await p.emulateMedia({reducedMotion:'reduce'});g=await read();assert.ok((await parent()).spin.startsWith('none'));assert.ok(g.run.spin.startsWith('none'),'reduced motion stills the spinner');
console.log('PASS tab dots')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS tab dots");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
