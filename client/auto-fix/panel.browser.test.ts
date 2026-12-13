import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("renders explicit agent opt-in, check/off, errors, and settings at phone and desktop sizes", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createAutoFixSurfaces } from '${root}/client/auto-fix/panel';
import { AutofixSettingsScreen } from '${root}/client/auto-fix/settings';
import { createAutoFixState } from '${root}/client/auto-fix/state';
import { WatchStateSchema, PrRefSchema } from '${root}/shared/auto-fix/types';
import { autofixSettings } from '${root}/shared/auto-fix/settings';
const pr = PrRefSchema.parse({owner:'synthetic',repo:'regression',number:17,url:'https://github.com/synthetic/regression/pull/17',headRef:'fix',baseRef:'main'});
const state = WatchStateSchema.parse({agentId:'synthetic-agent',workspaceId:'synthetic-workspace',cwd:'/synthetic/repo',pr,enabled:false,status:'idle',statusDetail:'',pendingEvents:[],handledKeys:[],attempts:{},lastSnapshot:null,lastPolledAt:null,lastError:null,history:[]});
const store = createAutoFixState();
const { Panel } = createAutoFixSurfaces(store);
const listeners = new Set();
window.fixture = { calls:[],toasts:[],saves:[],resets:0,pr,state,store,findMode:'found',failRpc:null,holdRpc:null,release:null,failSave:false,
  settings:{status:'ready',values:autofixSettings.schema.parse({}),revision:'1',saving:false,saveError:null},
  updateSettings(patch){this.settings={...this.settings,...patch};listeners.forEach(fn=>fn())},
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
  async save(value,revision){this.saves.push({value,revision});if(this.failSave){this.updateSettings({saveError:'Synthetic settings save failed'});return false}this.updateSettings({values:autofixSettings.schema.parse(value),revision:String(Number(this.settings.revision)+1),saveError:null});return true},
  async reset(){this.resets++;this.updateSettings({status:'ready',values:autofixSettings.schema.parse({}),revision:'1',saveError:null});return true}
};
const dark={surface0:'#141414',surface1:'#222222',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#aaaaaa',border:'#555555',accent:'#77aaff',accentForeground:'#111111',statusSuccess:'#66bb88',statusDanger:'#ee6666',statusWarning:'#eebb44'};
const light={...dark,surface0:'#ffffff',surface1:'#f4f4f5',surface2:'#e4e4e7',foreground:'#202020',foregroundMuted:'#555555',border:'#cccccc'};
const query=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0},mutations:{retry:false}}});
const app=createRoot(document.getElementById('root'));
window.renderSurface=(surface='panel',isLight=false,agentId='synthetic-agent')=>{
  const colors=isLight?light:dark;document.body.style.background=colors.surface0;document.body.style.color=colors.foreground;
  const props={theme:{colors},layout:{compact:innerWidth<600},params:{agentId},navigation:{}};
  app.render(<QueryClientProvider client={query}>{surface==='settings'?<AutofixSettingsScreen {...props}/>:<Panel key={agentId} {...props}/>}</QueryClientProvider>);
};
window.renderSurface();
`;
  const client = `
import React from 'react';
export function useRpc(contract){return React.useCallback(async input=>{
  const f=window.fixture;contract.input.parse(input);f.calls.push({name:contract.name,input});
  if(f.holdRpc===contract.name)await new Promise(resolve=>f.release=()=>{f.release=null;f.holdRpc=null;resolve()});
  if(f.failRpc===contract.name)throw Error('Synthetic '+contract.name+' failed');
  let result;
  if(contract.name==='autofix.find-pr'){if(f.findMode==='error')throw Error('Synthetic PR discovery failed');result=f.findMode==='missing'?null:f.pr}
  else if(contract.name==='autofix.enable')result={...f.state,agentId:input.agentId,enabled:true,status:'watching',statusDetail:'Watching this pull request'};
  else if(contract.name==='autofix.disable')result={...f.state,agentId:input.agentId,enabled:false,status:'idle',statusDetail:'Stopped watching'};
  else if(contract.name==='autofix.check-now')result={...f.state,agentId:input.agentId,enabled:true,status:'paused',statusDetail:'Waiting for approval',lastError:'Synthetic provider approval required',lastPolledAt:'2026-01-01T00:00:00.000Z',lastSnapshot:{state:'OPEN',isDraft:false,headSha:'synthetic-sha',mergeable:'CONFLICTING',mergeStateStatus:'DIRTY',reviewDecision:'CHANGES_REQUESTED',checks:[{id:'check',name:'Tests',status:'completed',conclusion:'failure',detailsUrl:null}],reviews:[],threads:[],issueComments:[],fetchedAt:'2026-01-01T00:00:00.000Z'},history:[{action:'paused',event:{kind:'ci_failed',key:'failure',detectedAt:'2026-01-01T00:00:00.000Z',headSha:'synthetic-sha',checks:[]},at:'2026-01-01T00:00:00.000Z'}]};
  else throw Error('Unexpected host RPC: '+contract.name);
  const next=contract.output.parse(result);if(contract.name!=='autofix.find-pr')f.state=next;return next;
},[contract])}
export function useSettings(def){const f=window.fixture;const settings=React.useSyncExternalStore(fn=>f.subscribe(fn),()=>f.settings);return {...settings,save:(value,revision)=>f.save(def.schema.parse(value),revision),reset:()=>f.reset()}}
`;
  const host = `
import React from 'react';
import { View,Text,Switch,Pressable,TextInput,ActivityIndicator } from 'react-native';
export { TextInput };
export const Icon=()=>null;
export const ExternalLink=({href,accessibilityLabel,children})=><a href={href} aria-label={accessibilityLabel}>{children}</a>;
export const useToast=()=>({error:message=>window.fixture.toasts.push({message,variant:'error'}),show:(message,options)=>window.fixture.toasts.push({message,...options})});
export const Loading=()=> <ActivityIndicator accessibilityLabel="Loading settings"/>;
export const SettingsSection=({title,children})=><View style={{gap:12,marginBottom:24}}><Text style={{color:'inherit',fontSize:18}}>{title}</Text>{children}</View>;
export const SettingsCard=({children})=><View style={{gap:16}}>{children}</View>;
export const SettingsRow=({label,hint,error,children})=><View style={{gap:8}}><Text style={{color:'inherit'}}>{label}</Text>{hint?<Text style={{color:'inherit'}}>{hint}</Text>:null}{error?<Text accessibilityRole="alert" style={{color:'inherit'}}>{error}</Text>:null}{children}</View>;
export const SettingsSwitch=({label,hint,value,disabled,onValueChange})=><SettingsRow label={label} hint={hint}><Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onValueChange}/></SettingsRow>;
export const SettingsSelect=({label,hint,value,options,disabled,onValueChange})=><SettingsRow label={label} hint={hint}><select aria-label={label} value={value} disabled={disabled} onChange={event=>onValueChange(event.target.value)}>{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></SettingsRow>;
export const SettingsAction=({label,actionLabel,disabled,onPress})=><SettingsRow label={label}><Pressable accessibilityRole="button" accessibilityLabel={actionLabel} disabled={disabled} onPress={onPress} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:'inherit'}}>{actionLabel}</Text></Pressable></SettingsRow>;
export const SettingsInput=React.forwardRef(({label,hint,initialValue,onChangeText,placeholder},ref)=>{const value=React.useRef(initialValue);React.useImperativeHandle(ref,()=>({getText:()=>value.current}));return <SettingsRow label={label} hint={hint}><TextInput accessibilityLabel={label} defaultValue={initialValue} placeholder={placeholder} onChangeText={text=>{value.current=text;onChangeText(text)}} style={{color:'inherit'}}/></SettingsRow>});
`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host-boundary", setup(b) {
    b.onResolve({ filter: /^(react|react-dom|@tanstack\/react-query)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "host", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
  } }] });
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 50000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => error ? reject(new Error(`Browser runner failed (exit ${error.code}):\n${stdout}${stderr}`)) : done(stdout));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain("PASS auto-fix browser");
  console.log(output.trim());
});

const runner = `
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
(async()=>{
  const bundle=fs.readFileSync(0,'utf8');
  const server=http.createServer((request,response)=>{
    response.setHeader('Content-Type',request.url==='/app.js'?'application/javascript':'text/html');
    response.end(request.url==='/app.js'?bundle:'<!doctype html><style>body{margin:0}#root{display:flex;height:100vh}</style><div id="root"></div><script src="/app.js"></script>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    page.setDefaultTimeout(5000);
    const errors=[],external=[];
    page.on('pageerror',error=>errors.push(error.message));
    const origin='http://127.0.0.1:'+server.address().port;
    await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();external.push(route.request().url());return route.abort()});
    await page.addInitScript(()=>{const NativeDate=Date;window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:['2026-01-01T00:00:00.000Z']))}static now(){return 1767225600000}}});
    await page.goto(origin);
    await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).waitFor();
    await page.getByText('Status: off',{exact:true}).waitFor();
    await page.getByText("Opt in for this agent only. PR text and failed logs are sent to this agent's provider. Existing permissions and approvals still apply.",{exact:true}).waitFor();
    assert.equal(await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).isChecked(),false,'detected PR starts opted out');
    assert.equal(await page.getByRole('button',{name:'Check pull request now',exact:true}).count(),0,'off agents have no check action');
    assert.deepEqual(await page.evaluate(()=>window.fixture.calls),[{name:'autofix.find-pr',input:{agentId:'synthetic-agent'}}],'opening only discovers the PR, never enables or sends a prompt');
    assert.equal(await page.getByRole('link',{name:'Open pull request 17 on GitHub',exact:true}).getAttribute('href'),'https://github.com/synthetic/regression/pull/17');

    await page.evaluate(()=>window.renderSurface('settings'));
    await page.getByRole('switch',{name:'Automatic PR detection',exact:true}).waitFor();
    assert.equal(await page.getByRole('switch').count(),1,'settings offer only the detection switch');
    assert.equal(await page.getByRole('combobox').count(),0,'settings offer no selects');
    assert.equal(await page.getByRole('textbox').count(),0,'settings offer no text inputs');
    assert.equal(await page.getByRole('switch',{name:'Automatic PR detection',exact:true}).isChecked(),false,'automatic detection defaults off');
    await page.getByText('Resume detection only for agents already explicitly opted in. Never enables a new agent.',{exact:true}).waitFor();
    await page.getByRole('switch',{name:'Automatic PR detection',exact:true}).click();
    await page.waitForFunction(()=>window.fixture.settings.values.autoEnableOnPrDetected===true);
    assert.equal(await page.evaluate(()=>window.fixture.saves[0].revision),'1','settings patch carries its loaded revision');
    assert.deepEqual(await page.evaluate(()=>window.fixture.calls.map(call=>call.name)),['autofix.find-pr'],'changing detection settings does not opt an agent in');
    assert.deepEqual(await page.evaluate(()=>{const {pollIntervalSeconds,maxAttemptsPerSignature,triggers,customInstructions}=window.fixture.settings.values;return {pollIntervalSeconds,maxAttemptsPerSignature,triggers,customInstructions}}),{pollIntervalSeconds:60,maxAttemptsPerSignature:3,triggers:{ci:true,changesRequested:true,reviewComments:true,issueComments:false,mergeConflicts:true},customInstructions:''},'detection save keeps the fixed watch behaviour');
    await page.evaluate(()=>window.fixture.failSave=true);
    await page.getByRole('switch',{name:'Automatic PR detection',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'Synthetic settings save failed'}).waitFor();
    await page.evaluate(()=>window.fixture.failSave=false);
    await page.evaluate(()=>window.fixture.updateSettings({status:'error',error:'Synthetic settings unavailable'}));
    await page.getByRole('alert').filter({hasText:'Synthetic settings unavailable'}).waitFor();
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.getByRole('switch',{name:'Automatic PR detection',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.fixture.resets),1,'reset recovers unavailable settings');

    await page.evaluate(()=>window.renderSurface('panel'));
    await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.name!=='autofix.find-pr').length),0,'reopening still has no mutating RPC');
    await page.evaluate(()=>window.fixture.failRpc='autofix.enable');
    await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).click();
    await page.waitForFunction(()=>window.fixture.toasts.some(toast=>toast.message==='Synthetic autofix.enable failed'));
    assert.equal(await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).isChecked(),false,'failed opt-in stays off');
    await page.evaluate(()=>{window.fixture.failRpc=null;window.fixture.holdRpc='autofix.enable'});
    await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).click();
    await page.waitForFunction(()=>!!window.fixture.release);
    await page.waitForFunction(()=>document.querySelector('input[aria-label="Turn Auto-fix on"]').disabled);
    assert.equal(await page.getByRole('switch',{name:'Turn Auto-fix on',exact:true}).isDisabled(),true,'pending opt-in disables repeated submission');
    await page.evaluate(()=>window.fixture.release());
    await page.getByText('Status: watching',{exact:true}).waitFor();
    assert.equal(await page.getByRole('switch',{name:'Turn Auto-fix off',exact:true}).isChecked(),true,'successful opt-in updates the real store');
    await page.evaluate(()=>window.fixture.failRpc='autofix.check-now');
    await page.getByRole('button',{name:'Check pull request now',exact:true}).click();
    await page.waitForFunction(()=>window.fixture.toasts.some(toast=>toast.message==='Synthetic autofix.check-now failed'));
    await page.getByText('Status: watching',{exact:true}).waitFor();
    await page.evaluate(()=>window.fixture.failRpc=null);
    await page.getByRole('button',{name:'Check pull request now',exact:true}).click();
    await page.getByText('Status: paused',{exact:true}).waitFor();
    await page.getByRole('alert').filter({hasText:'Last error: Synthetic provider approval required'}).waitFor();
    await page.getByText('Checks: 1 failed, 0 pending, 0 passed',{exact:true}).waitFor();
    await page.getByText('Review: changes requested',{exact:true}).waitFor();
    await page.getByText('Merge: conflicting',{exact:true}).waitFor();
    await page.getByText('paused: ci failed (just now)',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.fixture.toasts.at(-1)),{message:'Checked the pull request',variant:'error'},'snapshot errors reach toast feedback');
    await page.evaluate(()=>window.fixture.failRpc='autofix.disable');
    await page.getByRole('switch',{name:'Turn Auto-fix off',exact:true}).click();
    await page.waitForFunction(()=>window.fixture.toasts.some(toast=>toast.message==='Synthetic autofix.disable failed'));
    assert.equal(await page.getByRole('switch',{name:'Turn Auto-fix off',exact:true}).isChecked(),true,'failed disable retains watched state');
    await page.evaluate(()=>window.fixture.failRpc=null);
    await page.getByRole('switch',{name:'Turn Auto-fix off',exact:true}).click();
    await page.getByText('Status: off',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Check pull request now',exact:true}).count(),0,'successful disable removes check now');
    assert.equal(await page.evaluate(()=>window.fixture.store.get('synthetic-agent').enabled),false,'disable updates the real installation store');
    assert.deepEqual(await page.evaluate(()=>window.fixture.calls.filter(call=>call.name!=='autofix.find-pr').map(call=>call.input)),[{agentId:'synthetic-agent'},{agentId:'synthetic-agent'},{agentId:'synthetic-agent'},{agentId:'synthetic-agent'},{agentId:'synthetic-agent'},{agentId:'synthetic-agent'}],'every explicit action targets only the displayed agent');

    await page.evaluate(()=>{window.fixture.findMode='error';window.renderSurface('panel',false,'discovery-agent')});
    await page.getByRole('alert').filter({hasText:'Synthetic PR discovery failed'}).waitFor();
    assert.equal(await page.getByRole('switch').count(),0,'failed discovery offers no opt-in for an unknown PR');
    await page.evaluate(()=>window.fixture.findMode='missing');
    await page.getByRole('button',{name:'Retry finding pull request',exact:true}).click();
    await page.getByText('No pull request for this branch. Open one, or use /autofix with a GitHub PR URL.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('switch').count(),0,'missing PR offers no opt-in');
    assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.input.agentId==='discovery-agent'&&call.name!=='autofix.find-pr').length),0,'discovery retry cannot enable the other agent');

    for(const surface of ['panel','settings'])for(const light of [false,true])for(const width of [390,1280]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(({surface,light})=>window.renderSurface(surface,light),{surface,light});
      await (surface==='panel'?page.getByText('Status: off',{exact:true}):page.getByRole('switch',{name:'Automatic PR detection',exact:true})).waitFor();
      await page.waitForFunction(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,surface+' document fits '+width+' light='+light);
      assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('#root *')).filter(element=>{const box=element.getBoundingClientRect();return box.width>0&&(box.left < -1 || box.right>innerWidth+1)}).map(element=>element.getAttribute('aria-label')||element.tagName)),[],surface+' descendants stay in viewport '+width+' light='+light);
      assert.equal(await page.locator('body').evaluate(element=>getComputedStyle(element).backgroundColor),light?'rgb(255, 255, 255)':'rgb(20, 20, 20)','theme actually changes');
    }
    assert.deepEqual(external,[],'synthetic harness makes no external requests');
    assert.deepEqual(errors,[],'real rendered components have no uncaught browser errors');
    console.log('PASS auto-fix browser: deliberate opt-in, pending/error/check/off, isolated agent, PR retry/empty, settings save/reset, 390/1280 dark/light, no external requests');
  }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
`;
