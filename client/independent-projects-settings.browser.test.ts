import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("creates an independent project, adds and removes repositories, and shows each state", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{IndependentProjectsSettings}from'${root}/client/independent-projects-settings';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={projects:[],calls:[]};
createRoot(document.getElementById('root')).render(<IndependentProjectsSettings theme={{appearance:'dark',colors}} layout={{compact:false,platform:'web'}}/>);`;
  // A synthetic daemon: create adds a project, add refuses a duplicate name and accepts others, remove drops a member.
  const client = `export const useRpc=c=>async input=>{const f=window.fixture;f.calls.push([c.name,input]);await new Promise(r=>setTimeout(r,20));
if(c.name.endsWith('.list'))return{projects:f.projects};
if(c.name.endsWith('.create')){const p={id:'a1b2c3d4e5f6',name:input.name.trim(),anchor:'/x/anchor',projectId:'prj_1',members:[]};f.projects.push(p);return{ok:true,project:p}}
const p=f.projects.find(x=>x.id===input.id);
if(c.name.endsWith('.add-member')){const name=input.source.split('/').pop().replace(/\\.git$/,'');if(p.members.some(m=>m.name===name))return{ok:false,error:name+' is already in this project'};p.members=[...p.members,{name,kind:'url',source:input.source}];return{ok:true,project:p}}
p.members=p.members.filter(m=>m.name!==input.name);return{ok:true,project:p}};`;
  const ui = `import React from'react';import{View,Text,TextInput}from'react-native';export{TextInput};export const SettingsSection=({title,info,children})=><View><Text>{title}</Text><Text>{info}</Text>{children}</View>;export const SettingsCard=({children,testID})=><View testID={testID}>{children}</View>;export const SettingsRow=({label,hint})=><View accessibilityLabel={label}><Text>{label}</Text><Text>{hint}</Text></View>;export const SettingsInput=({label,hint,initialValue,onChangeText,disabled})=><View><Text>{label}</Text><TextInput accessibilityLabel={label} defaultValue={initialValue} onChangeText={onChangeText} editable={!disabled}/><Text>{hint}</Text></View>;export const SettingsAction=({label,hint,actionLabel,onPress,disabled})=><View accessibilityLabel={label}><Text>{label}</Text><Text>{hint}</Text><button aria-label={actionLabel+' '+label} disabled={disabled} onClick={onPress}>{actionLabel}</button></View>;export const Icon=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : ui, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.getByText('No independent projects yet',{exact:true}).waitFor();
assert.equal(await p.getByRole('button',{name:'Create Create project'}).isDisabled(),true,'Create waits for a name');
await p.getByLabel('New project',{exact:true}).fill('  Checkout ');
await p.getByRole('button',{name:'Create Create project'}).click();
await p.getByText('Checkout',{exact:true}).waitFor();
assert.equal(await p.getByText('No repositories yet',{exact:true}).count(),1,'An empty project says so');
assert.equal(await p.getByLabel('New project',{exact:true}).inputValue(),'','The name field clears after Create');
const add=async source=>{await p.getByLabel('Add a repository to Checkout',{exact:true}).fill(source);await p.getByRole('button',{name:'Add Add repository'}).click();await p.waitForFunction(()=>!document.body.innerText.includes('Adding...'))};
await add('git@github.com:acme/web.git');await p.getByText('web',{exact:true}).waitFor();
await add('git@github.com:acme/web.git');await p.getByRole('alert').waitFor();
assert.equal(await p.getByRole('alert').innerText(),'web is already in this project','A refused add shows the reason');
await add('/Users/me/code/api');await p.getByText('api',{exact:true}).waitFor();
assert.equal(await p.getByRole('alert').count(),0,'A successful action clears the error');
assert.equal(await p.getByText('2 repositories',{exact:true}).count(),1);
await p.getByRole('button',{name:'Remove web'}).click();await p.waitForFunction(()=>!document.body.innerText.includes('git@github.com:acme/web.git'));
assert.equal(await p.getByText('1 repository',{exact:true}).count(),1);
assert.deepEqual(await p.evaluate(()=>window.fixture.calls.filter(c=>!c[0].endsWith('.list')).map(c=>c[0].split('.').pop())),['create','add-member','add-member','add-member','remove-member']);
assert.deepEqual(errors,[]);console.log('PASS independent projects settings')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS independent projects settings");
});
