import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("groups settings into six tabs, switches pages inside a tab and opens any page by its id", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // Paseo's settings host reduced to its tab strip: one button per registered screen, showing the selected one.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{Text}from'react-native';
import{registerSettingsTabs}from'${root}/client/settings-pages';import{provideSettingsPage,openSettingsPage}from'${root}/client/settings-navigation';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
const screens=[];window.fixture={opened:null};const client={addSettingsScreen:s=>{screens.push(s);return()=>screens.splice(screens.indexOf(s),1)},openSettings:id=>{window.fixture.opened=id;window.render()}};
registerSettingsTabs(client);
for(const id of ['general','layouts','connections','new-workspace-defaults','branch-cleanup','profile','sidebar','status-bar','chat','messages','pages','quick-chat','agents','auto-fix','look','buttons','commands','prompts'])provideSettingsPage(id,()=><Text>{'Page '+id}</Text>);
window.openPage=id=>openSettingsPage(client,id);
const app=createRoot(document.getElementById('root'));
window.render=()=>{const tab=screens.find(s=>s.id===(window.fixture.opened??screens[0].id));const T=tab.Component;app.render(<div><nav>{screens.map(s=><button key={s.id} onClick={()=>client.openSettings(s.id)}>{'Tab '+s.title}</button>)}</nav><T theme={{appearance:'dark',colors}} layout={{compact:false,platform:'web'}}/></div>)};window.render();`;
  const host = `import React from'react';import{View,Text,TextInput}from'react-native';export const Loading=()=><Text>Loading</Text>;export const SettingsSection=({title,children})=><View><Text>{title}</Text>{children}</View>;export const SettingsCard=({children})=><View>{children}</View>;export const SettingsInput=({label,onChangeText})=><TextInput accessibilityLabel={label} onChangeText={onChangeText}/>;export const SettingsAction=({label,actionLabel,onPress})=><button aria-label={actionLabel} onClick={onPress}>{label}</button>;export const Icon=()=>null;export{TextInput};export const ProviderIcon=()=>null;export const Select=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: host, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
assert.deepEqual(await p.getByRole('button',{name:/^Tab /}).allTextContents(),['Tab General','Tab Sidebar','Tab Chat','Tab Agents','Tab Look','Tab Controls'],'six tabs, General first');
await p.getByText('Page general',{exact:true}).waitFor();await p.getByRole('textbox',{name:'Search Morphise settings'}).waitFor();
assert.deepEqual(await p.getByRole('radio').allTextContents(),['General','Layouts','Connections','New workspace','Branch cleanup','Advanced']);
await p.getByRole('radio',{name:'Connections'}).click();await p.getByText('Page connections',{exact:true}).waitFor();assert.equal(await p.getByRole('textbox',{name:'Search Morphise settings'}).count(),0,'search sits on the General page only');
await p.evaluate(()=>window.openPage('status-bar'));await p.getByText('Page status-bar',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.fixture.opened),'sidebar');assert.equal(await p.getByRole('radio',{name:'Status bar'}).isChecked(),true);
await p.getByRole('button',{name:'Tab Look'}).click();await p.getByText('Page look',{exact:true}).waitFor();assert.equal(await p.getByRole('radio').count(),0,'a one-page tab shows no page switch');
await p.getByRole('button',{name:'Tab General'}).click();await p.getByRole('radio',{name:'General'}).click();await p.getByRole('textbox',{name:'Search Morphise settings'}).fill('autofix');await p.getByRole('button',{name:'Open Auto-fix settings'}).waitFor();assert.equal(await p.getByRole('button',{name:'Open Auto-fix settings'}).textContent(),'Agents › Auto-fix');
await p.getByRole('button',{name:'Open Auto-fix settings'}).click();await p.getByText('Page auto-fix',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.fixture.opened),'agents');
await p.getByRole('button',{name:'Tab Sidebar'}).click();await p.getByText('Page status-bar',{exact:true}).waitFor();
assert.deepEqual(errors,[]);console.log('PASS settings tabs')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS settings tabs");
});
