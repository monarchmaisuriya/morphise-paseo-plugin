import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("puts Back and Forward beside Search and New workspace in the sidebar's top row and steps through the chats opened", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A component stands in for Morphise's sidebar view: it records the active chat and opens places through `navigation`.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{useNavigationHistory}from'${root}/client/nav-buttons';
const ref=id=>({kind:'agent',key:'local:'+id,hostId:'local',id});let active=ref('a');const listeners=new Set();window.opened=[];
window.go=id=>{active=ref(id);listeners.forEach(f=>f())};
function View(){const[,tick]=React.useState(0);React.useEffect(()=>{const f=()=>tick(x=>x+1);listeners.add(f);return()=>listeners.delete(f)},[]);useNavigationHistory({active:{agent:active,workspace:null},layout:{compact:false},navigation:{openAgent:r=>{window.opened.push(r.id);window.go(r.id)},openWorkspace:()=>{}}});return null}
createRoot(document.getElementById('slot')).render(React.createElement(View));`;
  const bundle = await build({ stdin: { contents: entry, loader: "ts", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "rn", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "rn", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "js" }));
  } }] });
  // Paseo 0.21.1's desktop sidebar: the border box with the drag area (chrome row first, Search and New workspace at its right
  // end), the nav rows, the view slot and the footer.
  const page = `<style>:root{--colors-foreground-muted:#aaa;--colors-foreground:#fff}body{margin:0;background:#111}#box{width:300px;height:500px;display:flex;flex-direction:column}#chrome{position:relative;height:44px;display:flex;align-items:center}</style>
<div id="box"><div><div id="chrome"><div style="position:absolute;inset:0"></div><div style="flex:1"></div><div id="actions" style="position:relative;display:flex;align-items:center;gap:2px;margin-right:8px"><div role="button" data-testid="sidebar-search" aria-label="Search" style="width:32px;height:32px"></div><div role="button" data-testid="sidebar-global-new-workspace" aria-label="New workspace" style="width:32px;height:32px"></div></div></div></div><div data-testid="sidebar-nav-scroll"></div><div data-testid="plugin-sidebar-view"><div id="slot"></div></div><div><div data-testid="sidebar-footer"></div></div></div>`;
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent(${JSON.stringify(page)});await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const back=p.getByRole('button',{name:'Back',exact:true}),fwd=p.getByRole('button',{name:'Forward',exact:true});
await back.waitFor();assert.equal(await p.locator('#chrome [data-morphise-nav="group"] button').count(),2,'both buttons sit in the top row');
const box=await p.locator('#chrome').boundingBox(),fb=await fwd.boundingBox();const actions=await p.locator('#actions').boundingBox();assert.ok(fb.x+fb.width<=actions.x,'left of Paseo 0.21 Search and New workspace, not over them');assert.ok(actions.x-(fb.x+fb.width)<=8,'right beside those actions');for(const id of ['sidebar-search','sidebar-global-new-workspace']){const r=await p.getByTestId(id).boundingBox();assert.ok(await p.evaluate(([x,y,id])=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,[r.x+r.width/2,r.y+r.height/2,id]),id+' stays pressable')}assert.ok(Math.abs((fb.y+fb.height/2)-(box.y+box.height/2))<=1,'centred in the row');
assert.equal(await back.isDisabled(),true);assert.equal(await fwd.isDisabled(),true);
await p.evaluate(()=>window.go('b'));await p.evaluate(()=>window.go('c'));await p.waitForFunction(()=>!document.querySelector('[aria-label="Back"]').disabled);
await back.click();await p.waitForFunction(()=>window.opened.join()==='b');await back.click();await p.waitForFunction(()=>window.opened.join()==='b,a');assert.equal(await back.isDisabled(),true,'nothing before the first chat');
await fwd.click();await p.waitForFunction(()=>window.opened.join()==='b,a,b');
await p.evaluate(()=>window.go('d'));await p.waitForFunction(()=>document.querySelector('[aria-label="Forward"]').disabled);
await back.click();await p.waitForFunction(()=>window.opened.join()==='b,a,b,b');
assert.deepEqual(errors,[]);console.log('PASS nav buttons')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS nav buttons");
});
