import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("folds a workspace's chats into a card of provider marks ringed by status, and unfolds it into the chat rows", { timeout: 60000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, temp = await mkdtemp(join(tmpdir(), "morphise-chats-card-")), root = resolve(__dirname, "..");
  try {
    const entry = `import React,{useState}from'react';import{createRoot}from'react-dom/client';import{View,Text}from'react-native';import{ChatsCard}from'${root}/client/chats-card';import{installStatusDots}from'${root}/client/polish/web/status-dots';installStatusDots();
const colors={surface0:'#141414',surface1:'#222',surface2:'#333333',foreground:'#eee',foregroundMuted:'#888888',border:'#444444',accent:'#4c8dff',accentForeground:'#fff',statusSuccess:'#30a46c',statusWarning:'#e0b040',statusDanger:'#e5484d'};
const chats=['c1','c2','c3','c4','c5','c6'].map(id=>({kind:'agent',key:'h:'+id,hostId:'h',id}));
function App(){const[open,setOpen]=useState(false);return <View style={{width:300,padding:8}}><ChatsCard workspaceKey="h:w" chats={chats} open={open} onToggle={()=>setOpen(!open)} attention={new Map([['c2',{reason:'permission'}]])} colors={colors}><Text testID="body">chat rows</Text></ChatsCard></View>;}
createRoot(document.getElementById('root')).render(<App/>);`;
    const result = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client(\/ui)?$/ }, (args) => ({ path: args.path, namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path.endsWith("/ui")
        ? `import React from'react';export const Icon=({name,size,color})=>React.createElement('span',{'data-icon':name,style:{display:'inline-block',width:size,height:size,background:color}});export const ProviderIcon=({provider,size})=>React.createElement('span',{'data-provider':provider,style:{display:'inline-block',width:size,height:size}});export const TextInput=()=>null;`
        : `const agents={c1:{provider:'claude',status:'running'},c2:{provider:'codex',status:'idle'},c3:{provider:'claude',status:'idle',requiresAttention:true,attentionReason:'finished'},c4:{provider:'claude',status:'idle',requiresAttention:true,attentionReason:'error'},c5:{provider:'claude',status:'idle'},c6:{provider:'claude',status:'idle'}};export const useAgent=(ref,select)=>{const a=agents[ref.id];return a?select({...a,id:ref.id,parentAgentId:null,requiresAttention:!!a.requiresAttention,attentionReason:a.attentionReason??null,labels:{}}):null};`, loader: "tsx" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForSelector('[data-testid^="morphise-chats-card-mark-"]');
const marks=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-testid^="morphise-chats-card-mark-"]')).map(m=>({id:m.getAttribute('data-testid').split(':').pop(),provider:m.querySelector('[data-provider]')?.getAttribute('data-provider'),ring:m.querySelector('[data-status-dot]')?.getAttribute('data-status-dot'),x:Math.round(m.getBoundingClientRect().left)})));
assert.deepEqual(marks.map(m=>m.id),['c1','c2','c3','c4'],'four marks, then a count');assert.equal(await p.getByText('+2',{exact:true}).count(),1);
assert.deepEqual(marks.map(m=>m.provider),['claude','codex','claude','claude']);
assert.deepEqual(marks.map(m=>m.ring),['running','waiting_on_you','done_nothing','failed'],'each ring takes its chat status, a pending permission as waiting on you');
assert.ok(marks[1].x-marks[0].x<22,'marks overlap');
assert.equal(await p.getByTestId('body').count(),0,'folded: no chat rows');assert.equal(await p.getByRole('button',{name:'Show 6 chats'}).getAttribute('aria-expanded'),'false');
await p.getByRole('button',{name:'Show 6 chats'}).click();await p.getByTestId('body').waitFor();assert.equal(await p.getByRole('button',{name:'Hide 6 chats'}).getAttribute('aria-expanded'),'true');assert.equal(await p.locator('[data-icon="ChevronDown"]').count(),1,'the chevron turns down');
await p.getByRole('button',{name:'Hide 6 chats'}).click();await p.getByTestId('body').waitFor({state:'detached'});
assert.deepEqual(errors,[]);console.log('PASS chats card')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS chats card");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
