import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("pages recorded questions and raw input without permission actions", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{ToolDetail}from'${root}/client/polish/rows/tool-row';const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusSuccess:'#77cc99',statusDanger:'#ff8888'};createRoot(document.getElementById('root')).render(<ToolDetail theme={{colors}} data={{kind:'questions',questions:[{question:'First question?',header:'First',options:['A','B']},{question:'Second question?',header:'Second',options:[]}],raw:'Synthetic raw input',result:'Recorded answer'}}/>);`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `import React from'react';export{TextInput,ScrollView}from'react-native';export const Markdown=({children})=><div>{children}</div>;export const Icon=()=>null;export const copyText=async()=>{};export const useToast=()=>({show(){},error(){}});`, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:390,height:900}});p.setDefaultTimeout(4000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});await p.getByText('First question?',{exact:true}).waitFor();await p.getByRole('button',{name:'Next recorded question',exact:true}).click();await p.getByText('Second question?',{exact:true}).waitFor();await p.getByRole('button',{name:'Show raw question input',exact:true}).click();await p.getByText('Synthetic raw input',{exact:true}).waitFor();await p.getByText('Recorded answer',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/Allow|Deny|Submit answer/}).count(),0);assert.deepEqual(errors,[]);console.log('PASS recorded questions')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((resolve, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : resolve(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS recorded questions");
});
