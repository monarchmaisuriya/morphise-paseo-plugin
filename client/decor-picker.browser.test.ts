import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("offers a project's GitHub avatars as icons, saves the chosen owner and draws its avatar", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const entry = `import React,{useState}from'react';import{createRoot}from'react-dom/client';import{QueryClient,QueryClientProvider}from'@tanstack/react-query';import{DecorPicker,DecorIcon}from'${root}/client/decor-picker';import{tokens}from'${root}/client/ui/kit';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',accentForeground:'#000',statusSuccess:'#6b8',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={saved:[]};const t=tokens({appearance:'dark',colors},false);const project={kind:'project',key:'k',hostId:'h',id:'p'};
function App(){const[value,setValue]=useState({color:null,icon:null});return <div><DecorPicker t={t} value={value} withIcon project={{ref:project,rootPath:'/repo'}} onChange={v=>{window.fixture.saved.push(v);setValue(v)}}/>{value.icon?<div data-testid="drawn"><DecorIcon icon={value.icon} color="#fff" size={14}/></div>:null}</div>}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><App/></QueryClientProvider>);`;
  const client = `export const useRpc=contract=>async input=>{if(contract.name==='project.github.owners')return{owners:[{owner:'acme',dataUri:'${PNG}'},{owner:'nobody',dataUri:null}]};if(contract.name==='project.github.avatar')return{dataUri:input.owner==='acme'?'${PNG}':null};throw new Error('unexpected '+contract.name)};`;
  const ui = `import React from'react';import{View,Text,TextInput}from'react-native';export{TextInput};export const Icon=({name})=><span data-icon={name}/>;export const ProviderIcon=()=>null;export const ProjectIcon=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : a.path === "ui" ? ui : "export const defineSettings=d=>d;export const defineRpc=d=>d;", loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const acme=p.getByRole('button',{name:'Icon: GitHub acme'});await acme.waitFor();assert.equal(await p.getByRole('button',{name:/GitHub nobody/}).count(),0,'an owner without an avatar is not offered');assert.equal(await acme.locator('img').count(),1,'the choice shows the avatar');
await acme.click();assert.deepEqual(await p.evaluate(()=>window.fixture.saved),[{color:null,icon:'github:acme'}],'the chosen owner is saved');
await p.getByTestId('drawn').locator('img').waitFor();
await p.getByRole('button',{name:'Icon: GitHub acme, chosen. Press to remove'}).click();assert.deepEqual((await p.evaluate(()=>window.fixture.saved)).at(-1),{color:null,icon:null},'pressing it again takes it off');
assert.deepEqual(errors,[]);console.log('PASS github avatars')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS github avatars");
});
