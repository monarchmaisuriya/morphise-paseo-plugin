import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("balances grouped commands between replies with and without reply styling", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // Paseo gives plugin items a 16px gap. Morphise can independently restyle the preceding reply.
  const entry = `import React from 'react';
import {createRoot} from 'react-dom/client';
import {MergedSteps} from './client/polish/rows/steps-row';
import {currentPrefs,setPrefs} from './client/polish/prefs';
import {currentRowSetup,setRowSetup} from './client/polish/rows/look';
import {NATIVE_CSS} from './client/polish/web/restyle-css';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusSuccess:'#77cc99',statusDanger:'#ff8888'};
const steps=Array.from({length:6},(_,i)=>({item:{type:'tool_call',callId:String(i),name:i===5?'mcp__paseo__browser_click':'Bash',status:'completed',error:null,detail:{type:'shell',command:'echo ok',output:'ok'}},phase:'complete'}));
const app=createRoot(document.getElementById('root'));
window.demo=(density='normal',style='compact',styled=false)=>{
setPrefs({...currentPrefs(),density});setRowSetup({look:{...currentRowSetup().look,style},actions:null});
document.documentElement.dataset.cpRtDensity=density;
app.render(<><style>{styled?NATIVE_CSS:''}</style><div data-cp-part="msg-item" style={{marginBottom:16}}><div data-testid="assistant-message" style={{paddingBlock:12}}><div id="a">Before</div></div></div><div style={{marginBottom:16,display:'flex',flexDirection:'column'}}><MergedSteps item={{data:{}}} layout={{compact:false}} theme={{colors}} steps={steps} ms={21000} growing={false} timestamp={new Date(2026,11,26,9,9)}/></div><div data-testid="assistant-message" style={{paddingBlock:12}}><div id="b">After</div></div></>)
};

`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client(\/react-native)?$/ }, () => ({ path: "host", namespace: "fixture" }));
    b.onLoad({ filter: /^host$/, namespace: "fixture" }, () => ({ contents: "export {ScrollView} from 'react-native';export const useRevealedText=t=>t;export const useAgent=()=>null;export const openExternalUrl=()=>{};export const useRpc=()=>()=>{}", resolveDir: root }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `import React from'react';export{TextInput,ScrollView}from'react-native';export const Markdown=({children})=><div>{children}</div>;export const Icon=()=>null;export const copyText=async()=>{};export const useToast=()=>({show(){},error(){}});`, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');
  (async()=>{
    const b=await chromium.launch();
    try {
      const p=await b.newPage({reducedMotion:'reduce'});
      p.setDefaultTimeout(3000);p.on('pageerror',e=>console.error(e.message));await p.setContent('<div id="root" style="display:flex;flex-direction:column"></div>');
      await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
      for(const styled of [false,true]) for(const style of ['compact','cards']) for(const density of ['compact','normal','spacious']){
        await p.evaluate(args=>window.demo(...args),[density,style,styled]);
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const row=p.locator('[data-cp-row]').first();
        assert.match(await row.innerText(),/Ran 5 commands/);
        for(const expanded of [false,true]){
          if(expanded) await row.click();
          assert.equal(await p.locator('[data-cp-row]').count(),expanded ? 7 : 1,'the six commands only appear when expanded');
          const [top,bottom,height]=await row.evaluate(el=>{
            const group=el.parentElement.getBoundingClientRect();
            return [group.top-document.getElementById('a').getBoundingClientRect().bottom,document.getElementById('b').getBoundingClientRect().top-group.bottom,el.getBoundingClientRect().height];
          });
          assert.ok(top>0 && Math.abs(top-bottom)<=1 && height>=24,JSON.stringify({styled,style,density,expanded,top,bottom,height}));
        }
        await row.click();
      }
      console.log('PASS spacing');
    }finally{await b.close()}
  })()`;
  const output = await new Promise<string>((resolve, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : resolve(out)); child.stdin!.on('error', reject); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS spacing");
});
