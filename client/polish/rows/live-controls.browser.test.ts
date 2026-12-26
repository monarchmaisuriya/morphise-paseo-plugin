import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("retains early selections through streaming, remount and opt-in reload, isolated by chat and version", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createDeliverableRows } from './client/polish/rows/deliverable-rows';
const {Answer}=createDeliverableRows({});
const app=createRoot(document.getElementById('root'));
const colors={surface0:'#141414',surface1:'#222225',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#b2b2bb',border:'#424247',accent:'#80daca',accentForeground:'#111111',statusSuccess:'#77cc99',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
const range={type:'range',id:'n',label:'Seats',min:1,max:20,step:1,value:5};
const choice={type:'choice',id:'period',label:'Billing period',options:['Monthly','Annual'],value:0};
const bars={type:'bars',id:'chart',label:'Monthly cost',input:'n',series:[{label:'Basic',rate:4},{label:'Pro',rate:9}]};
const fence=String.fromCharCode(96).repeat(3);
window.render=(phase=0,agentId='provider:a',messageId='one',changed=false,host='host')=>{
  const items=phase===0?[range]:phase===1?[range,choice,bars]:[choice,range,bars];
  const text=['Compare plans as your team grows.',fence+'morphise-live',...items.map(x=>JSON.stringify(x)),phase<2?'':fence+'\\n'+(changed?'Revised.':'Choose the plan that fits.')].join('\\n');
  app.render(<Answer key={messageId && phase===2?'completed':'stream'} host={{id:host}} layout={{compact:true,platform:'web'}} theme={{colors}} agentId={agentId} timestamp={new Date(0)} item={{data:{messageId,text,streaming:phase<2}}}/>);
};
window.render();
`;
  const host = `import React from 'react';export {TextInput} from 'react-native';export const HtmlFrame=()=>null;export const copyText=async()=>{};export const useToast=()=>({});export const Markdown=({children})=><div>{children}</div>;export const Icon=()=>null;`;
  const client = `export const usePaseo=()=>null;export const useAgent=()=>null;export const openExternalUrl=async()=>{};export const useRpc=()=>()=>{};`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /pages\/html-item$/ }, () => ({ path: "page", namespace: "separate" }));
    b.onLoad({ filter: /.*/, namespace: "separate" }, () => ({ contents: "export const createHtmlItem=()=>()=>null" }));
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `
const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:360,height:700}});
    page.setDefaultTimeout(3000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('http://localhost/',route=>route.fulfill({contentType:'text/html',body:'<body style="background:#141414;color:#eee;font:14px system-ui"><div id="root"></div></body>'}));
    const script=fs.readFileSync(0,'utf8');
    const mount=async()=>{await page.goto('http://localhost/');await page.addScriptTag({content:script})};
    const render=async(...args)=>page.evaluate(args=>{window.render(...args);return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))},args);
    const slider=page.getByRole('slider',{name:'Seats'}),select=page.getByRole('combobox',{name:'Billing period'});
    const values=async(n,period)=>{assert.equal(await slider.inputValue(),n);assert.equal(await select.inputValue(),period)};
    await mount();
    await slider.press('ArrowRight');
    await render(1);
    await values('6','0');
    assert.match(await page.locator('body').innerText(),/Basic\\s+24/);
    await select.selectOption('1');
    await render(2);
    await values('6','1');
    assert.match(await page.locator('body').innerText(),/Choose the plan/);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await page.getByRole('button',{name:'Remember choices'}).click();
    await slider.press('ArrowRight');
    await mount();
    await render(2);
    await values('7','1');
    await render(2,'provider:b');await values('5','0');
    await render(2,'provider:a','other');await values('5','0');
    await render(2,'provider:a','one',false,'other');await values('5','0');
    await render(2,'provider:a','one',true);await values('5','0');
    await render(2);await values('7','1');
    await page.evaluate(()=>localStorage.clear());
    await slider.press('ArrowRight');
    assert.equal(await page.evaluate(()=>localStorage.length),0,'a stale view cannot recreate a forgotten entry');
    await page.getByRole('button',{name:'Remember choices'}).click();
    await page.getByRole('button',{name:'Forget choices'}).click();
    await mount();await render(2);await values('5','0');
    await render(0,'provider:a',null);
    await slider.press('ArrowRight');
    await render(2,'provider:a',null);
    await values('6','0');
    assert.equal(await page.getByRole('button',{name:'Remember choices'}).count(),0);
    await render(2,'provider:b',null);
    await values('5','0');
    assert.deepEqual(errors,[]);
    console.log('PASS interactive reply');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS interactive reply");
});
