import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The Workbench with its three views stubbed: the tab row, and the order saved on this device (sessionStorage stands in).
const entry = (root: string) => `import React from'react';import{createRoot}from'react-dom/client';import{createWorkbenchScreen}from'${root}/client/workbench';import{createValueStore}from'${root}/client/profile-store';
const colors={surface0:'#141414',surface1:'#222',surface2:'#333',foreground:'#eee',foregroundMuted:'#aaa',border:'#555',accent:'#7af',accentForeground:'#111',statusSuccess:'#6b8',statusDanger:'#e66',statusWarning:'#eb4'};
const deps={workspaces:createValueStore(new Map()),tasks:createValueStore({event:null,connectionError:null}),client:{}};
const Screen=createWorkbenchScreen(deps);
createRoot(document.getElementById('root')).render(React.createElement(Screen,{theme:{colors},layout:{compact:false},params:{},navigation:null}));`;

const client = `import React from'react';const records=new Map();export function useSettings(def){const[,refresh]=React.useState(0);if(!records.has(def.id))records.set(def.id,def.schema.parse(JSON.parse(sessionStorage.getItem(def.id)||'{}')));return{status:'ready',values:records.get(def.id),revision:String(Math.random()),saving:false,save:async value=>{records.set(def.id,def.schema.parse(value));sessionStorage.setItem(def.id,JSON.stringify(value));refresh(n=>n+1);return true}}};export const useRpc=()=>async()=>({});export const defineRpc=x=>x;`;
const host = `import React from'react';export{TextInput,ScrollView}from'react-native';export const Icon=()=>null;export const Markdown=({children})=>children;export const SidebarRow=()=>null;export const useToast=()=>({show:()=>{}});`;
const views: Record<string, string> = {
  "task-hub": `import React from'react';export const createTasksScreen=()=>()=>React.createElement('div',null,'Tasks view');`,
  "activity/view": `import React from'react';export const ActivityView=()=>React.createElement('div',null,'Activity view');`,
  inbox: `import React from'react';export const Bookmarks=()=>React.createElement('div',null,'Bookmarks view');`,
  "polish/media/views": `export const StackViewerHost=()=>null;`,
  dispatch: `export const lendScreenOpener=()=>()=>{};`,
  web: `export const FOCUS_SCOPE={};export const useTooltip=()=>undefined;`,
};

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><style>body{margin:0;background:#141414;color:#eee}#root{display:flex;height:100vh}</style><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:640,height:480}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
const order=async()=>(await p.getByRole('tab').evaluateAll(tabs=>tabs.map(t=>t.getAttribute('aria-label'))));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.getByText('Tasks view',{exact:true}).waitFor();
assert.deepEqual(await order(),['Tasks','Activity','Bookmarks'],'Tasks is the first tab, where Agents was, and there is no Agents tab');
await p.getByRole('tab',{name:'Bookmarks'}).click();await p.getByText('Bookmarks view',{exact:true}).waitFor();
const drag=async(name,target)=>{const from=await p.getByRole('tab',{name}).boundingBox(),to=await p.getByRole('tab',{name:target}).boundingBox();await p.mouse.move(from.x+from.width/2,from.y+from.height/2);await p.mouse.down();for(let i=1;i<=10;i++)await p.mouse.move(from.x+from.width/2+((to.x>from.x?to.x+to.width*0.85:to.x+to.width*0.15)-from.x-from.width/2)*i/10,from.y+from.height/2);await p.mouse.up();await p.waitForTimeout(150)};
await drag('Tasks','Bookmarks');
assert.deepEqual(await order(),['Activity','Bookmarks','Tasks'],'dragging Tasks past Bookmarks moves it to the end');
await drag('Bookmarks','Activity');
assert.deepEqual(await order(),['Bookmarks','Activity','Tasks'],'dragging Bookmarks before Activity moves it first');
assert.equal(await p.getByText('Bookmarks view',{exact:true}).count(),1,'a drag does not switch the view');
await p.reload();await p.getByRole('tab',{name:'Tasks'}).waitFor();
assert.deepEqual(await order(),['Bookmarks','Activity','Tasks'],'the order is kept on this device');
assert.deepEqual(errors,[]);console.log('PASS workbench tabs')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("lists Tasks, Activity and Bookmarks in the Workbench and reorders them by dragging a tab", { timeout: 60000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "morphise-workbench-tabs-"));
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  try {
    const bundle = await build({ stdin: { contents: entry(root), loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "host", namespace: "fixture" }));
      // Only the Workbench's own imports of its views are stubbed; other modules keep the real files.
      b.onResolve({ filter: /^\.\/(task-hub|activity\/view|inbox|polish\/media\/views|dispatch|web)$/ }, (args) => (args.importer.endsWith("client/workbench.tsx") ? { path: args.path.slice(2), namespace: "fixture" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path === "client" ? client : args.path === "host" ? host : views[args.path]!, loader: "tsx", resolveDir: root }));
    } }] });
    await writeFile(join(folder, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(folder, "run.cjs"), runner);
    const result = await promisify(execFile)(process.execPath, [join(folder, "run.cjs"), join(folder, "app.js")], { timeout: 50000 });
    expect(result.stdout).toContain("PASS workbench tabs");
  } finally { await rm(folder, { recursive: true, force: true }); }
});
