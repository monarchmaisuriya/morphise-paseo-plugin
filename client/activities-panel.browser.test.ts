import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The checks the page runs, in the browser; `p` is the Playwright page.
const checks = String.raw`
const render=async(name,compact)=>{await p.evaluate(([n,c])=>window.render(n,c),[name,compact]);};
const noOverflow=async(label)=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'No sideways overflow: '+label);
for(const [width,compact] of [[390,true],[300,false],[1280,false]]){
  await p.setViewportSize({width,height:1100});
  await render('slack',compact);await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor();
  for(const text of ['Needs you · 1','Steps · 1 of 3 done','Pull requests · 1','Ready to paste · 1','Started from','Recent turns · 1','Fix (running)','web #42','Slack reply','Fix login']) await p.getByText(text,{exact:true}).waitFor();assert.equal(await p.getByText('Fixed it',{exact:true}).count(),0,'recent turns start folded');await p.getByRole('button',{name:'Show Recent turns · 1',exact:true}).click();await p.getByText('Fixed it',{exact:true}).waitFor();
  assert.equal(await p.getByText(/acme\.slack\.com/).count(),0,'Started from starts folded');await p.getByRole('button',{name:'Show Started from',exact:true}).click();await p.getByText(/acme\.slack\.com/).first().waitFor();
  await p.getByRole('button',{name:'Open acme/web pull request 42',exact:true}).click();assert.deepEqual(await p.evaluate(()=>window.fixture.links.slice(-1)),['https://github.com/acme/web/pull/42']);
  assert.equal(await p.getByText('Failed commands',{exact:false}).count(),0,'no Failed commands block without failures');
  await noOverflow('slack '+width);
  await render('prompt',compact);await p.getByText(/your prompt · /).waitFor();assert.equal(await p.getByText(/^Pull requests/).count(),0);assert.equal(await p.getByText(/^Needs you/).count(),0,'no Needs you block when nothing needs you');await noOverflow('prompt '+width);
  await render('readonly',compact);await p.getByText(/Read only/).waitFor();await p.getByText('RCA',{exact:true}).waitFor();assert.equal(await p.getByText(/^Pull requests/).count(),0);
  await render('quickfix',compact);await p.getByText('npm run lint',{exact:true}).waitFor();await p.getByText('exit 2',{exact:true}).waitFor();assert.equal(await p.getByText(/^Steps/).count(),0);await noOverflow('quickfix '+width);
  await render('question',compact);await p.getByText('Want a write-up?',{exact:true}).waitFor();for(const gone of [/^Steps/,/^Pull requests/,/^Failed commands/,/^Ready to paste/]) assert.equal(await p.getByText(gone).count(),0,String(gone));
  await render('working',compact);await p.getByText('Working',{exact:true}).waitFor();await p.getByText('Build (running)',{exact:true}).waitFor();assert.equal(await p.getByText(/^Needs you/).count(),0);
  await render('empty',compact);await p.getByText('No messages yet. This fills in after the first turn.',{exact:true}).waitFor();
  await render('lead',compact);await p.getByText('Proposed swarm · 2 agents',{exact:true}).waitFor();await p.getByText(/^Overlap: server\/api\.ts is in API and UI\./).waitFor();await p.getByText('Members · 2',{exact:true}).waitFor();await p.getByText(/Waiting on you · 1 needs you · Add the button/).waitFor();await p.getByText(/on claude\/opus-4 in bypassPermissions mode/).waitFor();await p.getByText(/runs tools without asking, so every part will too/).waitFor();await p.getByText(/branches from the repository's default branch/).waitFor();await noOverflow('lead '+width);
  await render('sidebar',compact);await p.getByText('Fix leftover failed job rows (running)',{exact:true}).waitFor();assert.equal(await p.getByText('Step 3',{exact:true}).count(),0,'a long plan shows the steps around the one under way');await p.getByText('Steps · 115 of 118 done',{exact:true}).waitFor();assert.equal(await p.getByText('1-a, 2-a, 3-a, 4-b',{exact:true}).count(),0,'the first message is not shown as the goal');await noOverflow('sidebar '+width);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#root > *')).backgroundColor),'rgba(0, 0, 0, 0)','the panel shows the background of the sidebar or tab it sits in');
  if(process.env.MORPHISE_SCREENSHOTS)await p.screenshot({path:process.env.MORPHISE_SCREENSHOTS+'/activities-'+width+'.png',fullPage:true});
}
await render('slack',false);await p.waitForFunction(()=>window.fixture.title==='Activities · 1');await p.getByRole('button',{name:'Answer Yes',exact:true}).click();await p.waitForFunction(()=>window.fixture.sent.length===1);assert.deepEqual(await p.evaluate(()=>window.fixture.sent),['Yes']);
await p.getByRole('button',{name:'Dismiss',exact:true}).first().click();await p.waitForFunction(()=>window.fixture.dismissed.includes('q1'));await p.getByText('Remove worktrees after merge?',{exact:true}).waitFor({state:'detached'});await p.waitForFunction(()=>window.fixture.title===null);
await render('quickfix',false);await p.getByRole('button',{name:'Ask the agent to fix',exact:true}).click();await p.waitForFunction(()=>window.fixture.sent.length===2);assert.match(await p.evaluate(()=>window.fixture.sent[1]),/npm run lint/);
await render('lead',false);await p.waitForFunction(()=>window.fixture.title==='Activities · 1');await p.getByRole('checkbox').click();await p.getByRole('button',{name:'Start 2 agents',exact:true}).click();await p.waitForFunction(()=>window.fixture.started.length===1);assert.deepEqual(await p.evaluate(()=>window.fixture.started[0]),{leadId:'chat',ownWorktrees:false});
await p.getByText('1 of 2 parts reported. Results go to this chat when all have.',{exact:true}).waitFor();await p.getByText('Working',{exact:true}).first().waitFor();
assert.equal(await p.getByRole('button',{name:'Open API part',exact:true}).count(),2,'the swarm block and Members both list it');await p.getByRole('button',{name:'Open API part',exact:true}).first().click();assert.deepEqual(await p.evaluate(()=>window.fixture.opened),['kid-1']);await p.getByRole('button',{name:/^Finish now/}).click();await p.waitForFunction(()=>window.fixture.finished===true);await p.getByText('Results were sent to this chat.',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/^Finish now/}).count(),0);
await render('working',false);await p.getByText('Build (running)',{exact:true}).waitFor();await p.evaluate(()=>{window.fixture.rebuilds=0;window.fixture.emit({event:{type:'timeline',item:{type:'assistant_message'}}});window.fixture.emit({event:{type:'timeline',item:{type:'todo',items:[]}}});window.fixture.emit({event:{type:'timeline',item:{type:'tool_call',status:'failed'}}})});await p.clock.runFor(3100);await p.waitForFunction(()=>window.fixture.rebuilds===1);assert.deepEqual(errors,[]);console.log('PASS activities panel');`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws each Activities situation at phone and desktop width, and its buttons send, dismiss and start", { timeout: 90000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, root = resolve(__dirname, "..");
  const bundle = await build({ entryPoints: [resolve(root, "client/activities-panel.fixture.tsx")], bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "ui"
      ? "import React from'react';export{TextInput}from'react-native';export const ComposerPill=()=>null;export const copyText=async()=>{};export const useToast=()=>({show:()=>{},error:(m)=>{throw new Error(m)}});export const Icon=({size=16,color})=>React.createElement('div',{style:{width:size,height:size,borderRadius:3,border:'1.5px solid '+(color||'#888'),boxSizing:'border-box'}});"
      : "export const useSubscription=()=>({status:'live'});export const useRpc=()=>async()=>null;export const openExternalUrl=async(url)=>{window.fixture.links.push(url)};export const useWorkspaceLayout=()=>null;", loader: "tsx", resolveDir: root }));
  } }] });
  const script = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:390,height:1100}});p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-12-25T09:05:00Z')});await p.setContent('<style>body{margin:0;background:#0e0e0e}#root{height:100vh;display:flex}*{box-sizing:border-box}</style><div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});${checks}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", script], { timeout: 80000, env: process.env }, (error, out, err) => (error ? reject(new Error(out + err)) : done(out))); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS activities panel");
});
