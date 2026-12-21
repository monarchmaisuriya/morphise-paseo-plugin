import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The Notes pill with Paseo's host stubbed: one chat in a workspace of project "p1". The chat already has a note (as
// written by the older Notes panel); the workspace and project have none. Saves land in window.fixture.
const entry = (root: string) => `import React from'react';import{createRoot}from'react-dom/client';import{NotesPill}from'${root}/client/notes-pill';
const colors={surface0:'#141414',surface1:'#222',surface2:'#333',foreground:'#eee',foregroundMuted:'#aaa',border:'#555',accent:'#7af',accentForeground:'#111',statusSuccess:'#6b8',statusDanger:'#e66',statusWarning:'#eb4'};
function App(){const[Popover,setPopover]=React.useState(null);const props={theme:{colors},layout:{compact:false,platform:'web'},host:{id:'h',label:'h'},workspaceId:'w1',agentId:'a1'};
return React.createElement('div',null,React.createElement(NotesPill,{...props,openScreen(){},openPopover:C=>setPopover(()=>C)}),Popover?React.createElement('div',{role:'dialog'},React.createElement(Popover,{...props,close(){},openScreen(){}})):null)}
createRoot(document.getElementById('root')).render(React.createElement(App));`;

const client = `import React from'react';window.fixture={agentMeta:{'morphise.note':'**Fix** the flaky test'},workspaceMeta:{},saves:[]};const subs=new Set();const bump=()=>subs.forEach(f=>f());
export function useAgent(id,select){const[,r]=React.useState(0);React.useEffect(()=>{subs.add(()=>r(n=>n+1));},[]);return select({metadata:window.fixture.agentMeta})}
export function useWorkspace(id,select){return select({projectId:'p1',projectDisplayName:'Morphise'})}
export function usePaseo(){return React.useMemo(()=>({agents:{ref:()=>({setMetadata:async p=>{window.fixture.saves.push(['chat',p]);Object.assign(window.fixture.agentMeta,p);bump()}})},workspaces:{ref:()=>({get metadata(){return window.fixture.workspaceMeta},refresh:async()=>null,setMetadata:async p=>{window.fixture.saves.push(['workspace',p]);window.fixture.workspaceMeta={...window.fixture.workspaceMeta,...p}}})}}),[])}
let doc={notes:{}},rev=1;export function useSettings(def){const[,r]=React.useState(0);React.useEffect(()=>{subs.add(()=>r(n=>n+1));},[]);return{status:'ready',values:def.schema.parse(doc),revision:String(rev),saving:false,save:async v=>{window.fixture.saves.push(['project',v]);doc=v;rev++;bump();return true}}}
export const defineRpc=x=>x;`;
const host = `import React from'react';export{TextInput,ScrollView}from'react-native';export const Icon=()=>null;
export const ComposerPill=({label,title,onPress})=>React.createElement('button',{'aria-label':title,onClick:onPress},label);
export const Markdown=({children})=>React.createElement('div',{'data-testid':'markdown'},children.replace(/\\*\\*(.+?)\\*\\*/g,'[b]$1[/b]'));`;

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414;color:#eee"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:900,height:800}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');
const pill=p.locator('button',{hasText:/^Notes/});await pill.waitFor();assert.equal(await pill.innerText(),'Notes · 1','the pill counts the one note that has text');
await pill.click();const dialog=p.getByRole('dialog');
assert.deepEqual(await dialog.getByRole('radio').evaluateAll(r=>r.map(e=>e.getAttribute('aria-label'))),['Project','Workspace','Chat ·'],'three tabs, Project, Workspace and Chat, with a dot on the one that has a note');
assert.equal(await dialog.getByRole('radio',{name:'Chat ·'}).getAttribute('aria-checked'),'true','opens on the chat, the narrowest scope with a note');
assert.equal(await dialog.getByTestId('markdown').innerText(),'[b]Fix[/b] the flaky test','the chat note written before shows, rendered as Markdown');
await dialog.getByRole('radio',{name:'Workspace'}).click();await dialog.getByText('No workspace note yet',{exact:false}).waitFor();
await dialog.getByRole('button',{name:'Add a workspace note'}).click();const box=dialog.getByRole('textbox',{name:'Workspace note, in Markdown'});await box.fill('# Goal\\nShip the pill');
await p.waitForFunction(()=>window.fixture.saves.some(s=>s[0]==='workspace'),null,{timeout:4000});
assert.deepEqual(await p.evaluate(()=>window.fixture.saves.find(s=>s[0]==='workspace')[1]),{'morphise.note':'# Goal\\nShip the pill'},'the workspace note saves to the workspace metadata after typing stops');
await dialog.getByRole('button',{name:'Done editing the workspace note'}).click();await dialog.getByTestId('markdown').waitFor();
await dialog.getByRole('radio',{name:'Project'}).click();await dialog.getByText('Morphise',{exact:true}).waitFor();
await dialog.getByRole('button',{name:'Add a project note'}).click();await dialog.getByRole('textbox',{name:'Project note, in Markdown'}).fill('Run with npm test');
await dialog.getByRole('button',{name:'Done editing the project note'}).click();
await p.waitForFunction(()=>window.fixture.saves.some(s=>s[0]==='project'));
assert.deepEqual(await p.evaluate(()=>window.fixture.saves.find(s=>s[0]==='project')[1]),{notes:{p1:'Run with npm test'}},'Done saves the project note to the project notes document, keyed by project');
await dialog.getByRole('button',{name:'Edit the project note'}).click();await dialog.getByRole('textbox',{name:'Project note, in Markdown'}).fill('   ');
await dialog.getByRole('button',{name:'Done editing the project note'}).click();
await p.waitForFunction(()=>window.fixture.saves.filter(s=>s[0]==='project').length===2);
assert.deepEqual(await p.evaluate(()=>window.fixture.saves.filter(s=>s[0]==='project')[1][1]),{notes:{}},'a blank note removes it');
assert.deepEqual(errors,[]);console.log('PASS notes pill')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("shows project, workspace and chat notes as Markdown tabs from the Notes pill and saves each to its own place", { timeout: 60000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "morphise-notes-pill-"));
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  try {
    const bundle = await build({ stdin: { contents: entry(root), loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "host", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
    } }] });
    await writeFile(join(folder, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(folder, "run.cjs"), runner);
    const result = await promisify(execFile)(process.execPath, [join(folder, "run.cjs"), join(folder, "app.js")], { timeout: 50000 });
    expect(result.stdout).toContain("PASS notes pill");
  } finally { await rm(folder, { recursive: true, force: true }); }
});
