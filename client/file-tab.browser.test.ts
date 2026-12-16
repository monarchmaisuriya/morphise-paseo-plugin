import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("finds and opens a workspace file in Paseo's file tab, or creates a new one and opens it, then steps aside", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // The File panel with a synthetic workspace layout and daemon; nothing leaves the page.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{FileTabPanel,registerFileTab}from'${root}/client/file-tab';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',accentForeground:'#000',statusSuccess:'#6b8',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={opened:[],closed:[],created:[],files:['README.md','src/app.ts','src/components/readme.tsx','docs/guide.md'],createAnswer:null};
window.layoutHandle={workspaceId:'w',open:t=>{window.fixture.opened.push(t);return{tabId:'x',paneId:null}},close:id=>window.fixture.closed.push(id),focus(){},get:()=>({tabs:[],panes:[],focusedPaneId:null,focusedTabId:null,explorer:{visible:false}})};
registerFileTab({rpc:async(contract,input)=>{if(contract.name==='files.workspace.list')return{ok:true,files:window.fixture.files,truncated:false};window.fixture.created.push(input.path);return window.fixture.createAnswer||{ok:true,path:input.path.replace(/^\\.\\//,''),created:true}},addWorkspacePanel:()=>()=>{},addCommandCenterItem:()=>()=>{}});
createRoot(document.getElementById('root')).render(<FileTabPanel workspaceId="w" revision={0} tab={{id:'file-tab',setModified(){},setTitle(){},state:undefined,setState(){}}} params={{}} theme={{appearance:'dark',colors}} layout={{compact:false,platform:'web'}} host={{id:'h',label:'h'}}/>);`;
  const client = `export const useWorkspaceLayout=()=>window.layoutHandle;`;
  const ui = `import React from'react';import{View,Text,TextInput}from'react-native';export{TextInput};export const Icon=()=>null;export const ProviderIcon=()=>null;export const ProjectIcon=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : a.path === "ui" ? ui : "export const defineSettings=d=>d;export const defineRpc=d=>d;", loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});const f=()=>p.evaluate(()=>window.fixture);
const field=p.getByRole('textbox',{name:'File path'});await p.getByRole('menuitem',{name:'Open README.md'}).waitFor();
await field.fill('readme');assert.deepEqual(await p.getByRole('menuitem').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label'))),['Open README.md','Open src/components/readme.tsx'],'matching files, best first');
await p.getByRole('menuitem',{name:'Open src/components/readme.tsx'}).click();let s=await f();assert.deepEqual(s.opened,[{panelId:'paseo/file',params:{path:'src/components/readme.tsx'}}],'opens Paseo\\'s file tab');assert.deepEqual(s.closed,['file-tab'],'and steps aside');
await field.fill('src/app.ts');await p.getByRole('button',{name:'Open src/app.ts'}).waitFor();await field.press('Enter');s=await f();assert.equal(s.opened[1].params.path,'src/app.ts','Enter opens an exact path');assert.deepEqual(s.created,[],'an existing file is never created');
await field.fill('notes/today.md');await p.getByRole('button',{name:'Create notes/today.md'}).click();await p.waitForFunction(()=>window.fixture.opened.length===3);s=await f();assert.deepEqual(s.created,['notes/today.md']);assert.equal(s.opened[2].params.path,'notes/today.md','a new file opens once created');
await p.evaluate(()=>{window.fixture.createAnswer={ok:false,reason:'Choose a path inside the workspace, such as src/notes.md.'}});await field.fill('../escape.md');await field.press('Enter');await p.getByRole('alert').filter({hasText:'inside the workspace'}).waitFor();assert.equal((await f()).opened.length,3,'a refused path opens nothing');
await field.fill('zzz');await p.getByText('No file matches "zzz".',{exact:true}).waitFor();
assert.deepEqual(errors,[]);console.log('PASS file tab')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS file tab");
});
