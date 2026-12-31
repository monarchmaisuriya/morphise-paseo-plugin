import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("balances mixed command rows between replies and beside native rows", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // Paseo 0.23 gives consecutive work rows zero gap and puts 4px at a native reply boundary.
  const entry = `import React from 'react';
import {createRoot} from 'react-dom/client';
import {MergedSteps} from './client/polish/rows/steps-row';
import {createChatStepsRow} from './client/steps-card';
import {currentPrefs,setPrefs} from './client/polish/prefs';
import {currentRowSetup,setRowSetup} from './client/polish/rows/look';
import {NATIVE_CSS,WORK_ROW_SPACING_CSS} from './client/polish/web/restyle-css';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusSuccess:'#77cc99',statusDanger:'#ff8888'};
const steps=Array.from({length:6},(_,i)=>({item:{type:'tool_call',callId:String(i),name:i===5?'mcp__paseo__browser_click':'Bash',status:'completed',error:null,detail:{type:'shell',command:'echo ok',output:'ok'}},phase:'complete'}));
import {createDeliverableRows} from './client/polish/rows/deliverable-rows';
import {createHtmlItem} from './client/polish/pages/html-item';
import {tagParts} from './client/polish/web/parts';
const {Answer}=createDeliverableRows({});
const Page=createHtmlItem({});
const Progress=createChatStepsRow({agents:{ref:()=>({timeline:{fetchAll:async()=>({entries:[]}),subscribe:()=>()=>{}}})}},()=>({position:'activities'}));
const app=createRoot(document.getElementById('root'));
window.demo=(density='normal',style='compact',styled=false,lastGroup=false)=>{
setPrefs({...currentPrefs(),density});setRowSetup({look:{...currentRowSetup().look,style},actions:null});
document.documentElement.dataset.cpRtDensity=density;
const run=(id,entries,gap=0)=><div id={id} data-history-row-id={id} data-plugin-row="true"><div style={{marginBottom:gap,display:'flex',flexDirection:'column'}}>
  <div style={{display:'contents'}}><MergedSteps item={{data:{}}} layout={{compact:false}} theme={{colors}} steps={entries} ms={21000} growing={false} timestamp={new Date(2026,11,26,9,9)}/></div>
</div></div>;
const reply=(id,text)=><div key={id+lastGroup} style={{marginBottom:id==='a'?(lastGroup?16:4):16}}>{lastGroup
  ? <div style={{display:'contents'}}><Answer agentId="provider:preview" item={{data:{text}}} layout={{compact:false}} theme={{colors}}/></div>
  : <div data-testid="assistant-message" style={{paddingBlock:12}}><div id={id}>{text}</div></div>}</div>;
const single=steps.slice(0,1);
app.render(<><style>{WORK_ROW_SPACING_CSS}{styled?NATIVE_CSS:''}</style><div data-testid="agent-chat-scroll" style={{display:'flex',flexDirection:'column'}}>
  {reply('a','Before')}
  {run('first',steps,16)}
  <div id="progress" data-history-row-id="progress" data-plugin-row="true"><div style={{display:'flex',flexDirection:'column',marginBottom:16}}><Progress agentId="demo" host={{id:'local'}} item={{data:{steps:[{text:'Check spacing',status:'in_progress'}]}}} timestamp={new Date(2026,11,26,9,9)} layout={{compact:false}} theme={{colors}} /></div></div>
  {run('second',steps)}
  {run('third',steps)}
  {run('single',single)}
  {run('next',[{item:{type:'reasoning',text:'Checking the result'},phase:'complete'}],lastGroup?16:4)}
  {reply('b','After')}
  <div id="agents" style={{height:96,marginBottom:16}}>Subagents</div>
  {run('last',lastGroup?steps:single)}
  <div id="footer" data-cp-part="footer-gap" style={{marginTop:16}}>Working</div>
  <Page agentId="demo" host={{id:'local'}} item={{data:{title:'Preview page',html:'<p>Sample content</p>'}}} layout={{compact:false}} theme={{colors}} />
  {run('after-page',single)}
</div></>)
requestAnimationFrame(()=>tagParts([document.getElementById('root')]));
};

`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client(\/react-native)?$/ }, () => ({ path: "host", namespace: "fixture" }));
    b.onLoad({ filter: /^host$/, namespace: "fixture" }, () => ({ contents: "export {ScrollView} from 'react-native';export const useRevealedText=t=>t;export const usePaseo=()=>null;export const useAgent=()=>null;export const openExternalUrl=()=>{};export const useRpc=()=>()=>{};export const getPaseoClient=()=>{throw Error('fixture uses fallback')}", resolveDir: root }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `import React from'react';export{TextInput,ScrollView}from'react-native';export const Markdown=({children})=><div id={children==='Before'?'a':'b'}>{children}</div>;export const HtmlFrame=()=>null;export const Icon=()=>null;export const copyText=async()=>{};export const useToast=()=>({show(){},error(){}});`, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');
  (async()=>{
    const b=await chromium.launch();
    try {
      const p=await b.newPage({reducedMotion:'reduce'});
      p.setDefaultTimeout(3000);p.on('pageerror',e=>console.error(e.message));await p.setContent('<div id="root" style="display:flex;flex-direction:column"></div>');
      await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
      for(const lastGroup of [false,true]) for(const styled of [false,true]) for(const style of ['compact','cards']) for(const density of ['compact','normal','spacious']){
        await p.evaluate(args=>window.demo(...args),[density,style,styled,lastGroup]);
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const row=p.locator('[data-cp-row]').first();
        assert.match(await row.innerText(),/Ran 5 commands/);
        for(const expanded of [false,true]){
          if(expanded) await row.click();
          assert.equal(await p.locator('[data-cp-row]').count(),expanded ? 14 : 8,'the six commands only appear when expanded');
          const gaps=await p.evaluate(()=>{
            const box=id=>document.querySelector('#'+id+' [data-cp-row]').parentElement.getBoundingClientRect();
            const rect=id=>document.getElementById(id).getBoundingClientRect();
            const page=document.querySelector('[data-testid="morphise-chat-page"] iframe').getBoundingClientRect();
            return [box('progress').top-box('first').bottom,box('second').top-box('progress').bottom,box('third').top-box('second').bottom,box('single').top-box('third').bottom,box('next').top-box('single').bottom,box('last').top-rect('agents').bottom,rect('footer').top-box('last').bottom,box('after-page').top-page.bottom];
          });
          assert.ok(Math.min(...gaps.slice(0,5))>=2 && Math.max(...gaps.slice(0,5))-Math.min(...gaps.slice(0,5))<=1 && gaps[7]>=8,JSON.stringify({styled,style,density,expanded,lastGroup,gaps}));
          assert.equal(await p.locator('[data-cp-step-row]').count(),8,'nested steps stay flush');
          const [top,bottom,height]=await row.evaluate(el=>{
            const group=el.parentElement.getBoundingClientRect();
            return [group.top-document.getElementById('a').getBoundingClientRect().bottom,document.getElementById('b').getBoundingClientRect().top-document.querySelector('#next [data-cp-row]').parentElement.getBoundingClientRect().bottom,el.getBoundingClientRect().height];
          });
          assert.ok(top>0 && bottom>0 && height>=24,JSON.stringify({styled,style,density,expanded,top,bottom,height}));
        }
        await row.click();
      }
      console.log('PASS spacing');
    }finally{await b.close()}
  })()`;
  const output = await new Promise<string>((resolve, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : resolve(out)); child.stdin!.on('error', reject); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS spacing");
});
