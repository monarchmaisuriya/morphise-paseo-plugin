import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.PLAYWRIGHT_MODULE || !process.env.MORPHISE_UI_RUNTIME)("saves design and cross-list section moves, preserves absent sections and recovers an explicit edit after refusal", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const temp = await mkdtemp(join(tmpdir(), "morphise-section-settings-"));
  try {
    const entry = `import React from 'react';import{createRoot}from'react-dom/client';import{BottomSectionSettings}from'${root}/client/sidebar-section-settings';import{tokens}from'${root}/client/ui/kit';import{externalSidebarSections}from'${root}/client/sidebar-section-registry';
const t=tokens({colors:{surface0:'#141414',surface1:'#222222',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#aaaaaa',border:'#555555',accent:'#77aaff',statusDanger:'#e06060'}},false);const app=createRoot(document.getElementById('root'));window.render=()=>app.render(<BottomSectionSettings t={t}/>);window.register=()=>externalSidebarSections.set(['future']);window.render();`;
    const host = `import React from'react';export const Icon=()=>null,TextInput=()=>null,Modal=()=>null,Loading=()=>null,SettingsInput=()=>null,SettingsAction=()=>null,SettingsSelect=()=>null;export const SettingsSwitch=({label,value,onValueChange})=><label>{label}<input type="checkbox" aria-label={label} checked={value} onChange={e=>onValueChange(e.target.checked)}/></label>;export const SettingsCard=({children})=><div>{children}</div>;export const SettingsSection=({title,children})=><section><h2>{title}</h2>{children}</section>;`;
    const client = `import React from'react';const listeners=new Set();let revision=0,saving=false;const notify=()=>{revision++;listeners.forEach(fn=>fn())};window.saved=JSON.parse(sessionStorage.getItem('bottom')||'null');window.saves=0;window.attempts=0;window.fail=false;window.externalEdit=()=>{window.saved={...window.saved,design:'classic'};notify()};export function useSettings(def){React.useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>revision);return{status:'ready',values:window.saved??def.schema.parse({}),revision:String(revision),saving,save:async(values,expected)=>{window.attempts++;if(window.fail)return false;if(window.hold){window.hold=false;saving=true;listeners.forEach(fn=>fn());await new Promise(resolve=>window.finishSave=resolve);saving=false;}if(expected!==String(revision)){listeners.forEach(fn=>fn());return false;}window.saved=def.schema.parse(values);sessionStorage.setItem('bottom',JSON.stringify(window.saved));window.saves++;notify();return true}}};`;
    const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "ui" ? host : client, loader: "tsx", resolveDir: root }));
    } }] });
    await writeFile(join(temp, "app.js"), bundle.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),fs=require('node:fs'),assert=require('node:assert/strict'),http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{
const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
await p.getByRole('radio',{name:'Classic',exact:true}).waitFor();assert.equal(await p.getByLabel('Show scrollbar',{exact:true}).isChecked(),true,'Classic shows the scrollbar by default');await p.getByRole('radio',{name:'Status',exact:true}).click();await p.waitForFunction(()=>window.saved?.design==='status');assert.equal(await p.getByLabel('Show scrollbar',{exact:true}).isChecked(),false,'Status hides the scrollbar by default');await p.getByLabel('Show scrollbar',{exact:true}).check();await p.waitForFunction(()=>window.saved?.scrollbar===true);assert.equal(await p.getByLabel('Sticky section headers',{exact:true}).isChecked(),true,'Sticky headers are on by default');await p.getByLabel('Sticky section headers',{exact:true}).uncheck();await p.waitForFunction(()=>window.saved?.stickyHeaders===false);assert.equal(await p.getByLabel('Section header details',{exact:true}).isChecked(),true,'Header details are on by default');await p.getByLabel('Section header details',{exact:true}).uncheck();await p.waitForFunction(()=>window.saved?.headerDetails===false);
await p.getByRole('button',{name:'Move Reminders up',exact:true}).click();await p.waitForFunction(()=>window.saved?.panelOrder?.[0]==='reminders');assert.deepEqual(await p.evaluate(()=>window.saved.panelOrder),['reminders','main','quick-chats','bots','steps']);
await p.getByRole('button',{name:'Move Ongoing up',exact:true}).click();await p.waitForFunction(()=>window.saved?.statusOrder[0]==='ongoing');
await p.evaluate(()=>window.register());await p.getByRole('button',{name:'Move future up',exact:true}).click();await p.waitForFunction(()=>window.saved?.panelOrder?.[4]==='future');assert.deepEqual(await p.evaluate(()=>window.saved.panelOrder),['reminders','main','quick-chats','bots','future','steps']);
await p.reload();await p.getByRole('button',{name:'Move future down',exact:true}).waitFor();assert.equal(await p.getByRole('radio',{name:'Status',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await p.evaluate(()=>window.saves),0,'Remount never resaves defaults');
await p.evaluate(()=>window.fail=true);await p.getByRole('button',{name:'Move Reminders down',exact:true}).click();await p.getByRole('alert').waitFor();assert.equal(await p.evaluate(()=>window.attempts),1,'Refusal does not automatically retry');
await p.evaluate(()=>window.fail=false);await p.getByRole('button',{name:'Reset section order',exact:true}).click();await p.waitForFunction(()=>window.saved.panelOrder===null);assert.equal(await p.evaluate(()=>window.attempts),2,'Explicit reset retries unchanged revision');assert.equal(await p.getByRole('alert').count(),0);
assert.equal(await p.evaluate(()=>window.saved.design),'status','Reset order preserves design');assert.deepEqual(await p.evaluate(()=>window.saved.statusOrder),['ongoing','awaiting','completed']);
await p.getByRole('button',{name:'Reset status group order',exact:true}).click();await p.waitForFunction(()=>window.saved.statusOrder[0]==='awaiting');
await p.evaluate(()=>window.hold=true);await p.getByRole('button',{name:'Move Reminders up',exact:true}).click();await p.waitForFunction(()=>typeof window.finishSave==='function');await p.evaluate(()=>{window.externalEdit();window.finishSave()});await p.waitForFunction(()=>window.saved.panelOrder?.[0]==='reminders');assert.equal(await p.evaluate(()=>window.saved.design),'classic','A deferred section save merges into the newest design instead of overwriting another screen');assert.deepEqual(await p.evaluate(()=>window.saved.statusOrder),['awaiting','ongoing','completed']);
assert.deepEqual(errors,[]);console.log('PASS bottom section settings persistence and failure recovery');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { env: process.env, timeout: 25000 });
    expect(stdout).toContain("PASS bottom section settings");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
