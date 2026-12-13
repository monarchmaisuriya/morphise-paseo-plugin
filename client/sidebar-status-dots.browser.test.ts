import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws each sidebar status as one pulsing dot in its state's colour", { timeout: 60000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, temp = await mkdtemp(join(tmpdir(), "morphise-sidebar-dots-")), root = resolve(__dirname, "..");
  try {
    const entry = `import React from'react';import{createRoot}from'react-dom/client';import{View}from'react-native';import{SidebarStatusMark}from'${root}/client/sidebar-status-mark';import{installStatusDots}from'${root}/client/polish/web/status-dots';installStatusDots();
const colors={surface0:'#141414',surface1:'#222',surface2:'#333',foreground:'#eee',foregroundMuted:'#888888',border:'#444',accent:'#4c8dff',accentForeground:'#fff',statusSuccess:'#30a46c',statusWarning:'#e0b040',statusDanger:'#e5484d'};
const rows=[['needs_input',null],['running',null],['waiting',null],['failed',null],['attention','open'],['done','merged'],['done','closed'],['done','draft'],['attention',null]];
createRoot(document.getElementById('root')).render(<View>{rows.map(([indicator,pr],i)=><View key={i} testID={'row-'+i}><SidebarStatusMark indicator={indicator} colors={colors}/></View>)}</View>);`;
    const result = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForSelector('[data-status-dot]');
const g=await p.evaluate(()=>Array.from({length:9},(_,i)=>{const d=document.querySelector('[data-testid="row-'+i+'"] [data-status-dot]');if(!d)return[null,null,null,null];const s=getComputedStyle(d);return[d.getAttribute('data-status-dot'),s.borderTopColor,s.animationName+' '+s.animationDuration,d.offsetWidth,s.borderRightColor,s.borderRadius,s.backgroundColor]}));
assert.deepEqual(g.map(r=>r[0]),['waiting_on_you','running','running','failed','done_unread',null,null,null,'done_unread'],'a finished chat shows only until it is looked at, whatever its pull request');
assert.deepEqual(g.map(r=>r[1]),['rgb(224, 176, 64)','rgb(92, 170, 246)','rgb(92, 170, 246)','rgb(229, 72, 77)','rgb(48, 164, 108)',null,null,null,'rgb(48, 164, 108)'],'yellow waiting on you, blue working, red failed, green done and unread');
assert.deepEqual(g.map(r=>r[2]),['morphise-status-spin 2.4s','morphise-status-spin 0.9s','morphise-status-spin 0.9s','morphise-status-spin 2.4s','morphise-status-spin 2.4s',null,null,null,'morphise-status-spin 2.4s'],'working turns fast, everything else slowly');
assert.ok(g.filter(r=>r[0]).every(r=>(r[5]==='50%'||parseFloat(r[5])*2===r[3])&&r[4]!==r[1]&&r[6]==='rgba(0, 0, 0, 0)'),'a ring with one bright quarter over a faint track, not a filled dot '+JSON.stringify(g));
assert.ok(g.every(r=>r[3]===null||r[3]===8),'every spinner is 8px');
assert.equal(await p.locator('[data-testid="row-1"] [aria-label]').first().getAttribute('aria-label').then(v=>v.startsWith('Running.')),true,'the label names the dot state');
await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('[data-testid="row-1"] [data-status-dot]')).animationName),'none','reduced motion stills the spinner');
assert.deepEqual(errors,[]);console.log('PASS sidebar dots')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS sidebar dots");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
