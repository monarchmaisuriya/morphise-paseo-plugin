import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("opens a queued page in the workspace browser, records it and steps aside, or falls back to the system browser", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A launcher panel with a synthetic workspace layout, Recent pages store and browser opener; nothing leaves the page.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{BrowserLaunchPanel,launchBrowser}from'${root}/client/workspace-browser';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={opened:[],external:[],closed:[],saved:[],pages:[{url:'http://old.test/',title:'Old page',openedAt:1,workspaceId:'w'}],tabs:[{id:'b1',panelId:'paseo/browser',title:'Docs'}],focused:[],desktop:true,revision:0};
window.layoutHandle={workspaceId:'w',open:()=>{window.fixture.revision++;window.render()},close:id=>window.fixture.closed.push(id),focus:id=>window.fixture.focused.push(id),get:()=>({tabs:window.fixture.tabs,panes:[],focusedPaneId:null,focusedTabId:null,explorer:{visible:false}})};
window.launch=(url,title)=>launchBrowser(window.layoutHandle,url,title);
const app=createRoot(document.getElementById('root'));
window.render=()=>app.render(<BrowserLaunchPanel workspaceId="w" revision={window.fixture.revision} tab={{id:'launcher',setModified(){},state:undefined,setState(){}}} params={{}} theme={{appearance:'dark',colors}} layout={{compact:false,platform:'web'}} host={{id:'h',label:'h'}} navigation={window.fixture.desktop?{openAgent(){},openWorkspace(){},openBrowser:i=>window.fixture.opened.push(i)}:{openAgent(){},openWorkspace(){}}}/>);window.render();`;
  const client = `import React from'react';export const openExternalUrl=async u=>{window.fixture.external.push(u)};
export const useSettings=()=>({status:'ready',values:{pages:window.fixture.pages},revision:'r',saving:false,saveError:null,save:async v=>{window.fixture.saved.push(v);window.fixture.pages=v.pages;window.render();return true}});
export const useWorkspaceLayout=(id,select)=>select?select(window.layoutHandle.get()):window.layoutHandle;`;
  const ui = `import React from'react';import{View,Text,TextInput}from'react-native';export{TextInput};export const SettingsSection=({title,children})=><View><Text>{title}</Text>{children}</View>;export const SettingsCard=({children})=><View>{children}</View>;export const SettingsRow=({label,hint})=><View><Text>{label}</Text><Text>{hint}</Text></View>;export const SettingsInput=({label,onChangeText})=><TextInput accessibilityLabel={label} onChangeText={onChangeText}/>;export const SettingsAction=({label,hint,actionLabel,onPress,disabled})=><View><Text>{label}</Text>{hint?<Text>{hint}</Text>:null}<button aria-label={actionLabel+' '+label} disabled={disabled} onClick={onPress}>{actionLabel}</button></View>;export const Icon=()=>null;export const ProviderIcon=()=>null;export const Select=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : a.path === "ui" ? ui : "export const defineSettings=d=>d;export const defineRpc=d=>d;", loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});const f=()=>p.evaluate(()=>window.fixture);
await p.getByText('Old page',{exact:true}).waitFor();await p.getByText('Docs',{exact:true}).waitFor();assert.deepEqual((await f()).opened,[],'opening the panel alone opens nothing');
await p.evaluate(()=>window.launch('localhost:3000','web'));await p.waitForFunction(()=>window.fixture.closed.length===1);
let s=await f();assert.deepEqual(s.opened,[{url:'http://localhost:3000/',workspaceId:'w'}]);assert.deepEqual(s.closed,['launcher'],'the launcher steps aside');assert.equal(s.pages[0].url,'http://localhost:3000/');assert.equal(s.pages[0].title,'web');assert.equal(s.pages[1].url,'http://old.test/');
await p.getByRole('button',{name:'Show Docs'}).click();assert.deepEqual((await f()).focused,['b1']);
await p.getByRole('textbox',{name:'Web address'}).fill('javascript:alert(1)');assert.equal(await p.getByRole('button',{name:'Open Not a web address'}).isDisabled(),true);
await p.evaluate(()=>{window.fixture.desktop=false;window.render()});await p.getByText(/system browser/).waitFor();
await p.getByRole('button',{name:'Open Old page'}).click();await p.waitForFunction(()=>window.fixture.external.length===1);s=await f();assert.deepEqual(s.external,['http://old.test/']);assert.equal(s.opened.length,1,'no workspace browser without the desktop app');assert.equal(s.closed.length,1,'the fallback keeps the panel open');
await p.getByRole('button',{name:'Clear Clear recent pages'}).click();await p.getByText('No pages yet',{exact:true}).waitFor();
assert.deepEqual(errors,[]);console.log('PASS workspace browser launcher')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS workspace browser launcher");
});
