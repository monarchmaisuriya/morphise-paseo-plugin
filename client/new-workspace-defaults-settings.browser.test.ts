import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("lists what each project's New workspace starts with and resets a saved choice", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // Three synthetic projects: a Git project with a saved base, a Git project on the defaults, and a plain folder.
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{NewWorkspaceDefaultsSettings}from'${root}/client/new-workspace-defaults-settings';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
window.fixture={saved:{web:{isolation:'worktree',baseRef:'refs/remotes/origin/release'}},resets:[],lists:[]};
createRoot(document.getElementById('root')).render(<NewWorkspaceDefaultsSettings theme={{appearance:'dark',colors}} layout={{compact:false,platform:'web'}}/>);`;
  const client = `export const usePaseo=()=>({projects:{list:async()=>({projects:[{projectId:'web',projectDisplayName:'web-app',projectKind:'git'},{projectId:'api',projectDisplayName:'api',projectCustomName:'API server',projectKind:'git'},{projectId:'notes',projectDisplayName:'notes',projectKind:'directory'}]})}});
export const useRpc=c=>async input=>{const f=window.fixture;if(c.name==='new-workspace-defaults.list'){f.lists.push(input.projectIds);return{saved:input.projectIds.filter(id=>f.saved[id]).map(id=>({projectId:id,...f.saved[id]}))}}f.resets.push(input.projectId);delete f.saved[input.projectId];return{ok:true}};`;
  const ui = `import React from'react';import{View,Text,TextInput}from'react-native';export{TextInput};export const SettingsSection=({title,children})=><View><Text>{title}</Text>{children}</View>;export const SettingsCard=({children})=><View>{children}</View>;export const SettingsRow=({label,hint})=><View accessibilityLabel={label}><Text>{label}</Text><Text>{hint}</Text></View>;export const SettingsAction=({label,hint,actionLabel,onPress,disabled})=><View accessibilityLabel={label}><Text>{label}</Text><Text>{hint}</Text><button aria-label={actionLabel+' '+label} disabled={disabled} onClick={onPress}>{actionLabel}</button></View>;export const Icon=()=>null;export const ProviderIcon=()=>null;export const Select=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : ui, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.getByText('New worktree off origin/release (saved)',{exact:true}).waitFor();
assert.equal(await p.getByLabel('API server',{exact:true}).innerText(),'API server\\nNew worktree off the primary branch','a custom project name and the default');
assert.equal(await p.getByLabel('notes',{exact:true}).innerText(),'notes\\nProject directory','a plain folder');
assert.deepEqual(await p.evaluate(()=>window.fixture.lists[0]),['web','api','notes']);
assert.equal(await p.getByRole('button',{name:/^Reset /}).count(),1,'only a saved choice can be reset');
await p.getByRole('button',{name:'Reset web-app'}).click();await p.getByText('New worktree off the primary branch',{exact:true}).first().waitFor();
await p.waitForFunction(()=>!document.body.innerText.includes('(saved)'));
assert.deepEqual(await p.evaluate(()=>window.fixture.resets),['web']);assert.equal(await p.getByRole('button',{name:/^Reset /}).count(),0);
assert.deepEqual(errors,[]);console.log('PASS new workspace defaults settings')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS new workspace defaults settings");
});
