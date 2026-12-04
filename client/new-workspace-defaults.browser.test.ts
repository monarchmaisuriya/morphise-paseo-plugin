import { execFile } from "node:child_process";
import { build } from "esbuild";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("opens a Git project in a worktree off its primary branch and remembers a changed checkout choice", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A New workspace form as the plugin sees it: Paseo's last-used isolation, a base picker and the two RPCs, all synthetic.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{NewWorkspaceDefaults}from'${root}/client/new-workspace-defaults';
const app=createRoot(document.getElementById('root'));
window.fixture={isolation:'local',baseRef:{type:'branch',name:'refs/heads/feature'},branch:'',project:'p',defaults:{isolation:'worktree',baseRef:null,primaryRef:'refs/remotes/origin/main'},loads:[],saves:[],toasts:[]};
window.render=()=>app.render(<NewWorkspaceDefaults/>);window.render();`;
  const client = `import React from'react';const set=(k)=>async v=>{window.fixture[k]=v;window.render()};
export const useNewWorkspace=()=>({host:{id:'host'},project:{id:window.fixture.project},isolation:window.fixture.isolation,baseRef:window.fixture.baseRef,branch:window.fixture.branch,setIsolation:set('isolation'),setBaseRef:set('baseRef')});
export const useRpc=c=>React.useCallback(async input=>{if(c.name==='new-workspace-defaults.get'){window.fixture.loads.push(input);return window.fixture.defaults}window.fixture.saves.push(input);return{ok:true}},[c]);`;
  const ui = `export const useToast=()=>({error:m=>window.fixture.toasts.push(m),show(){}});`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "fixture", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : a.path === "ui" ? ui : "export const defineRpc=c=>c;", loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const f=()=>p.evaluate(()=>({isolation:window.fixture.isolation,base:window.fixture.baseRef,saves:window.fixture.saves,loads:window.fixture.loads.length,toasts:window.fixture.toasts}));
await p.waitForFunction(()=>window.fixture.isolation==='worktree');let s=await f();
assert.deepEqual(s.base,{type:'branch',name:'refs/remotes/origin/main'},'a Git project starts off its primary branch');assert.equal(s.loads,1);assert.deepEqual(s.saves,[],'applying the defaults saves nothing');
await p.evaluate(()=>{window.fixture.baseRef={type:'branch',name:'refs/remotes/origin/release'};window.render()});await p.waitForFunction(()=>window.fixture.saves.length===1);
assert.deepEqual((await f()).saves[0],{projectId:'p',isolation:'worktree',baseRef:'refs/remotes/origin/release'},'a changed base is remembered');
await p.evaluate(()=>{window.fixture.baseRef={type:'branch',name:'refs/remotes/origin/main'};window.render()});await p.waitForFunction(()=>window.fixture.saves.length===2);
assert.equal((await f()).saves[1].baseRef,null,'going back to the primary branch saves no base');
await p.evaluate(()=>{window.fixture.isolation='local';window.render()});await p.waitForFunction(()=>window.fixture.saves.length===3);
assert.deepEqual((await f()).saves[2],{projectId:'p',isolation:'local',baseRef:null},'Project directory is remembered');
await p.evaluate(()=>{window.fixture.isolation='worktree';window.fixture.baseRef={type:'change-request',number:7};window.render()});await p.waitForTimeout(200);
assert.equal((await f()).saves.length,3,'a pull request base is never saved');
assert.deepEqual((await f()).toasts,[]);assert.deepEqual(errors,[]);console.log('PASS new workspace defaults browser')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS new workspace defaults browser");
});
