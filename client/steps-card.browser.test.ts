import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("shows when each finished task in the plan card was ticked off, on its right", { timeout: 40000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A plan as the chat's updates leave it: one task seen running and finished, two ticked off together without a seen start,
  // one finished on an earlier day, one in progress and one pending.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{FooterPlan}from'${root}/client/steps-card';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#9a9a9a',border:'#333333',accent:'#4ade80',statusSuccess:'#4ade80'};
const today=new Date();today.setHours(22,0,0,0);const at=(h,m)=>{const d=new Date(today);d.setHours(h,m,0,0);return +d};const yesterday=at(9,15)-86400000;
const steps=[{text:'Trace the new faults in the 25 new templates',status:'completed'},{text:'Pick and copy 25 new Klaviyo library designs',status:'completed'},{text:'Convert the 25 new designs',status:'completed'},{text:'Write the plan file',status:'completed'},{text:'Fixing the traced rules',status:'in_progress'},{text:'Create the 25 new templates in Brevo',status:'pending'}];
const times=[{startedAt:at(22,21),endedAt:at(22,31),doneAt:at(22,31)},{startedAt:null,endedAt:null,doneAt:at(22,14)},{startedAt:null,endedAt:null,doneAt:at(22,14)},{startedAt:null,endedAt:null,doneAt:yesterday},{startedAt:at(22,41),endedAt:null,doneAt:null},{startedAt:null,endedAt:null,doneAt:null}];
window.expected={yesterday};
createRoot(document.getElementById('root')).render(<div style={{width:760,padding:20,background:'#141414'}}><FooterPlan steps={steps} times={times} facts={{postedAt:at(22,0),changedAt:at(22,41),updates:3}} theme={{appearance:'dark',colors}} startFolded={false}/></div>);`;
  const fixture = (name: string) => name === "ui" ? `import React from'react';export{TextInput,ScrollView}from'react-native';export const Icon=({name,size=16,color})=><svg data-icon={name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}><path d="M5 12l4 4 10-10"/></svg>;export const ProviderIcon=()=>null;export const Markdown=()=>null;export const copyText=async()=>{};export const useToast=()=>({show(){},error(){}});`
    : `import React from'react';export const useAgent=()=>null;export const getPaseoClient=()=>null;export const useSettings=()=>({status:'loading'});export const usePaseo=()=>({});export const useRpc=()=>async()=>({});`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: fixture(a.path), loader: "tsx", resolveDir: root }));
  } }] });
  const shot = process.env.MORPHISE_SCREENSHOTS ? `${process.env.MORPHISE_SCREENSHOTS}/plan-finished-at.png` : "";
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:820,height:420}});p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<body style="margin:0;background:#141414"><div id="root"></div></body>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.getByText('Trace the new faults in the 25 new templates',{exact:true}).waitFor();
const clock=await p.evaluate(()=>{const f=h=>{const d=new Date();d.setHours(h[0],h[1],0,0);return d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})};return{t2231:f([22,31]),t2214:f([22,14]),t2241:f([22,41]),y:new Date(window.expected.yesterday).toLocaleDateString(undefined,{day:'numeric',month:'short'})+' '+new Date(window.expected.yesterday).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}});
const meta=async text=>p.getByText(text,{exact:true}).evaluate(e=>e.nextElementSibling?.textContent??null);
assert.equal(await meta('Trace the new faults in the 25 new templates'),'10m 00s \\u00b7 '+clock.t2231,'A task seen running shows how long it took, then when it finished');
assert.equal(await meta('Pick and copy 25 new Klaviyo library designs'),clock.t2214,'A task ticked off without a seen start still shows when it finished');
assert.equal(await meta('Convert the 25 new designs'),clock.t2214);
assert.equal(await meta('Write the plan file'),clock.y,'A task finished on another day shows the day');
assert.equal(await meta('Fixing the traced rules'),'since '+clock.t2241,'The task in progress keeps its start');
assert.equal(await meta('Create the 25 new templates in Brevo'),null,'A pending task shows nothing');
const mark=async text=>p.getByText(text,{exact:true}).evaluate(e=>{const box=e.previousElementSibling;const dot=box.firstElementChild;const cs=dot?getComputedStyle(dot):null;return{icon:!!box.querySelector('svg'),color:cs?.backgroundColor??null,border:cs?.borderTopColor??null,round:cs?.borderTopLeftRadius??null}});
const done=await mark('Write the plan file');assert.equal(done.icon,false,'A finished task has no tick icon');assert.equal(done.color,'rgb(74, 222, 128)','A finished task has a green dot');
const active=await mark('Fixing the traced rules');assert.equal(active.icon,false);assert.equal(active.color,'rgb(92, 170, 246)','The task in progress has the running blue dot');
const o1=await p.getByText('Fixing the traced rules',{exact:true}).evaluate(e=>getComputedStyle(e.previousElementSibling.firstElementChild).opacity);const pulsed=await p.getByText('Fixing the traced rules',{exact:true}).evaluate((e,first)=>new Promise(done=>{const dot=e.previousElementSibling.firstElementChild,until=performance.now()+3000;(function look(){const now=getComputedStyle(dot).opacity;if(now!==first)return done(true);if(performance.now()>until)return done(false);requestAnimationFrame(look)})()}),o1);assert.equal(pulsed,true,'The blue dot pulses: its opacity changes within two pulse periods');
const pending=await mark('Create the 25 new templates in Brevo');assert.equal(pending.color,'rgba(0, 0, 0, 0)','A pending task keeps its hollow ring');assert.equal(pending.border,'rgb(154, 154, 154)');
const rows=await p.getByText(clock.t2214,{exact:true}).evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().right)));
assert.equal(new Set(rows).size,1,'Finish times line up on the right');
${shot ? `await p.screenshot({path:'${shot}'});` : ""}
assert.deepEqual(errors,[]);console.log('PASS plan finished at')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 35000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS plan finished at");
});
