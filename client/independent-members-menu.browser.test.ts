import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("lists an independent project's repositories with short paths, adds one and removes one after a confirm, and says which workspace kept it", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React,{useState}from'react';import{createRoot}from'react-dom/client';import{Text}from'react-native';import{IndependentMembersPage,useIndependentProject}from'${root}/client/independent-members-menu';import{tokens}from'${root}/client/ui/kit';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',accentForeground:'#000000',statusSuccess:'#77cc99',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={projects:[{id:'a1b2c3d4e5f6',name:'AI Popups',anchor:'/x/anchor',projectId:'prj_ai',members:[{name:'dashboard',kind:'url',source:'git@github.com:acme/dashboard.git'},{name:'mcp',kind:'path',source:'/Users/m/code/mcp'}]}],calls:[],toasts:[]};
function App({projectId}){const t=tokens({appearance:'dark',colors},false);const[found,setFound]=useIndependentProject(projectId,true);const[back,setBack]=useState(false);
if(back)return <Text>Back pressed</Text>;if(!found)return <Text>Not independent</Text>;return <IndependentMembersPage t={t} project={found} onChange={setFound} onBack={()=>setBack(true)}/>}
const app=createRoot(document.getElementById('root'));window.show=(id)=>app.render(<App key={id} projectId={id}/>);window.show('prj_ai');`;
  const client = `export const useRpc=c=>async input=>{const f=window.fixture;f.calls.push([c.name,input]);await new Promise(r=>setTimeout(r,20));
if(c.name.endsWith('.list'))return{projects:f.projects};
const p=f.projects.find(x=>x.id===input.id);
if(c.name.endsWith('.add-member')){const name=input.source.split('/').pop().replace(/\\.git$/,'');if(p.members.some(m=>m.name===name))return{ok:false,error:name+' is already in this project'};p.members=[...p.members,{name,kind:input.source.startsWith('/')?'path':'url',source:input.source}];return{ok:true,project:{...p},skipped:[]}}
p.members=p.members.filter(m=>m.name!==input.name);return{ok:true,project:{...p},kept:['busy-task']}};`;
  const ui = `import React from'react';import{Text,TextInput as T}from'react-native';export const TextInput=T;export const IconProps=null;export const Icon=()=>null;export const copyText=async()=>{};export const useToast=()=>({show:(m)=>window.fixture.toasts.push(m),error:(m)=>window.fixture.toasts.push('error '+m)});`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : ui, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage({viewport:{width:420,height:600}});p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.getByText('dashboard',{exact:true}).waitFor();
const add=p.getByRole('button',{name:'Add',exact:true});assert.equal(await add.isDisabled(),true,'Add waits for a source');
await p.getByLabel('Add a repository to AI Popups',{exact:true}).fill('git@github.com:acme/dashboard.git');await add.click();
await p.getByText('dashboard is already in this project',{exact:true}).waitFor();
await p.getByLabel('Add a repository to AI Popups',{exact:true}).fill('/Users/m/code/owly');await p.getByLabel('Add a repository to AI Popups',{exact:true}).press('Enter');
await p.getByText('owly',{exact:true}).waitFor();assert.equal(await p.getByLabel('Add a repository to AI Popups',{exact:true}).inputValue(),'','field clears after an add');
await p.getByText('~/code/owly',{exact:true}).waitFor();
await p.getByRole('button',{name:'Remove dashboard',exact:true}).click();
await p.getByText(/Its folder leaves every workspace/).waitFor();assert.equal(await p.evaluate(()=>window.fixture.calls.filter(c=>c[0].endsWith('.remove-member')).length),0,'nothing removed before the confirm');
await p.getByRole('button',{name:'Remove',exact:true}).click();
await p.getByText('dashboard',{exact:true}).waitFor({state:'detached'});await p.waitForFunction(()=>window.fixture.toasts.length===2);assert.deepEqual(await p.evaluate(()=>window.fixture.toasts),['Added to AI Popups','error Removed dashboard, but busy-task kept its folder: it has uncommitted changes']);
await p.evaluate(()=>window.show('prj_other'));await p.getByText('Not independent',{exact:true}).waitFor();
assert.deepEqual(errors,[]);console.log('PASS independent members menu')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => (error ? reject(new Error(out + err)) : done(out))); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS independent members menu");
});
