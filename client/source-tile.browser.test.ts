import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws a source tile with the status dot on its corner, and reads the source from the first message when the title has none", { timeout: 60000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, temp = await mkdtemp(join(tmpdir(), "morphise-source-tile-")), root = resolve(__dirname, "..");
  try {
    const entry = `import React from'react';import{createRoot}from'react-dom/client';import{View,Text}from'react-native';import{SourceTile,useChatSource,setSourceClient}from'${root}/client/source-tile';import{installStatusDots}from'${root}/client/polish/web/status-dots';installStatusDots();
window.asked=[];setSourceClient({rpc:async(contract,input)=>{window.asked.push(input.agentId);return{text:input.agentId==='a2'?'please look at https://acme.slack.com/archives/C1/p2':null}}});
const colors={surface0:'#141414',surface1:'#222',surface2:'#333333',foreground:'#eee',foregroundMuted:'#888888',border:'#444',accent:'#4c8dff',accentForeground:'#fff',statusSuccess:'#30a46c',statusWarning:'#e0b040',statusDanger:'#e5484d'};
function Row({id,title,bot=false,ownBranch=false,status}){const source=useChatSource({key:'h:'+id,id},{title,bot,ownBranch});return <View testID={'row-'+id}><SourceTile source={source} status={status} colors={colors}/></View>;}
createRoot(document.getElementById('root')).render(<View style={{gap:8,padding:8}}>
<Row id="a1" title="Scan Jira PO-753 and write RCA" status={{indicator:'running',pullRequest:null}}/>
<Row id="a2" title="Explain simply how the recovery will work" status={{indicator:'done',pullRequest:'open'}}/>
<Row id="a3" title="Stage Klaviyo to Brevo branches" ownBranch status={{indicator:'needs_input',pullRequest:null}}/>
<Row id="a4" title="Nightly triage" bot status={null}/>
<View testID="chat-row"><SourceTile source="slack" size={18} status={{indicator:'running',pullRequest:null}} provider={{provider:'codex',hostId:'h'}} colors={colors}/></View>
<View testID="reminder-row"><SourceTile source="branch" status={{indicator:'done',pullRequest:'open'}} reminder={{due:false,text:'Reminder: Mon 09:00. Follow up on staging'}} colors={colors}/></View>
<View testID="due-row"><SourceTile source="branch" size={18} reminder={{due:true,text:'Reminder due 5m ago'}} colors={colors}/></View>
</View>);`;
    const result = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
      b.onLoad({ filter: /^ui$/, namespace: "fixture" }, () => ({ contents: `import React from'react';export const Icon=({name,size,color})=>React.createElement('span',{'data-icon':name,style:{display:'inline-block',width:size,height:size,background:color}});export const TextInput=()=>null;export const ProviderIcon=({provider,size,color})=>React.createElement('span',{'data-provider':provider,style:{display:'inline-block',width:size,height:size,background:color}});`, loader: "tsx" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForSelector('[data-testid="row-a4"] [data-icon]');await p.waitForFunction(()=>document.querySelector('[data-testid="row-a2"] [data-icon]').getAttribute('data-icon')==='MessageSquareShare');
const g=await p.evaluate(()=>['a1','a2','a3','a4'].map(id=>{const row=document.querySelector('[data-testid="row-'+id+'"]');const tile=row.querySelector('[data-testid^="morphise-source-tile-"]'),dot=row.querySelector('[data-status-dot]');const t=tile.getBoundingClientRect(),d=dot&&dot.getBoundingClientRect();return{icon:row.querySelector('[data-icon]').getAttribute('data-icon'),tile:Math.round(t.width),dot:dot?dot.getAttribute('data-status-dot'):null,corner:d?[Math.round(t.right-d.right),Math.round(t.bottom-d.bottom)]:null,overlap:d?(()=>{const i=row.querySelector('[data-icon]').getBoundingClientRect();return[Math.round(i.right-(d.left+2)),Math.round(i.bottom-(d.top+2))]})():null,dotSize:d?Math.round(d.width):null,iconColor:getComputedStyle(row.querySelector('[data-icon]')).backgroundColor,dotColor:dot?getComputedStyle(dot).backgroundColor:null}}));
assert.deepEqual(g.map(r=>r.icon),['Ticket','MessageSquareShare','GitBranch','Bot'],'Jira from the title, Slack from the first message, a branch task, a bot run '+JSON.stringify(g));
assert.deepEqual(await p.evaluate(()=>window.asked.sort()),['a2','a3'],'only chats whose title names no source ask for their first message (not Jira by title, not a bot run)');
assert.deepEqual(g.map(r=>r.dot),['running','done_pr_open','waiting_on_you',null],'the status dot sits on the tile, none without a status');
assert.ok(g.slice(0,3).every(r=>r.corner[0]>=0&&r.corner[1]>=0),'the dot stays inside the tile '+JSON.stringify(g.map(r=>r.corner)));assert.ok(g.slice(0,3).every(r=>r.overlap[0]>=1&&r.overlap[0]<=4&&r.overlap[1]>=1&&r.overlap[1]<=4),'the dot slightly overlaps the source icon\\u2019s lower-right corner '+JSON.stringify(g.map(r=>r.overlap)));
assert.ok(g.every(r=>r.tile===24),'tiles are 24px');
const rm=await p.evaluate(()=>['reminder-row','due-row','chat-row'].map(id=>{const row=document.querySelector('[data-testid="'+id+'"]'),t=row.querySelector('[data-testid^="morphise-source-tile-"]').getBoundingClientRect(),b=row.querySelector('[data-testid="morphise-reminder-badge"]');if(!b)return null;const r=b.getBoundingClientRect();return{over:[Math.round(r.right-t.right),Math.round(t.top-r.top)],inTile:[Math.round(t.right-r.left),Math.round(r.bottom-t.top)],icon:getComputedStyle(b.querySelector('[data-icon]')).backgroundColor,label:b.getAttribute('aria-label'),w:Math.round(r.width)}}));
assert.equal(rm[2],null,'no badge without a reminder');
assert.ok(rm[0].over.every(v=>v>=1&&v<=4)&&rm[0].inTile.every(v=>v>=4),'the reminder badge sits on the tile\u2019s top-right corner, slightly overlapping '+JSON.stringify(rm));
assert.equal(rm[0].icon,'rgb(136, 136, 136)','a reminder not yet due is muted');assert.equal(rm[1].icon,'rgb(224, 176, 64)','a due reminder is amber');
assert.equal(rm[0].label,'Reminder: Mon 09:00. Follow up on staging','its details are the hover text');assert.deepEqual(g.slice(0,3).map(r=>r.dotSize),[10,10,10],'a 6px dot with its 2px ring');
assert.ok(g.every(r=>r.iconColor==='rgb(238, 238, 238)'),'the source icon is monochrome white whatever the status '+JSON.stringify(g.map(r=>r.iconColor)));
const c=await p.evaluate(()=>{const row=document.querySelector('[data-testid="chat-row"]'),t=row.querySelector('[data-testid^="morphise-source-tile-"]').getBoundingClientRect(),pv=row.querySelector('[data-testid="morphise-source-provider-codex"]').getBoundingClientRect(),d=row.querySelector('[data-status-dot]').getBoundingClientRect();return{tile:Math.round(t.width),provider:[Math.round(t.left-pv.left),Math.round(pv.bottom-t.bottom)],dot:[Math.round(t.right-d.right),Math.round(t.bottom-d.bottom)],state:row.querySelector('[data-status-dot]').getAttribute('data-status-dot')}});
assert.equal(c.tile,18,'a chat row\u2019s tile is 18px');assert.equal(c.state,'running','the chat\u2019s own status dot');
assert.ok(c.provider.every(v=>v>=1&&v<=4)&&c.dot.every(v=>v>=0&&v<=4),'provider on the lower-left corner, status on the lower-right '+JSON.stringify(c));
assert.deepEqual(errors,[]);console.log('PASS source tile')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS source tile");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
