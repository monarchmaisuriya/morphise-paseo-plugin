import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { buildSwarmSnapshot } from "../../server/team/swarm-engine";
import { COORDINATOR, newMember, Swarm } from "../../server/team/store";

const host = `
import {useEffect} from "react";
export const defineTranslations=({resources})=>({message:key=>key, en:resources.en});
export const useTranslation=({en})=>({locale:"en", t:(key,args={})=>{
  const get=k=>k.split(".").reduce((v,part)=>v?.[part],en);
  return (get(key+(args.count===1?"_one":"_other"))??get(key)??key).replace(/{{(.*?)}}/g,(_,k)=>args[k]);
}});
const live={status:"live"}, settings={status:"loading"}, paseo={agents:{list:async()=>({entries:[]})}};
export const useSettings=()=>window.settings??settings, useComposers=()=>[], useComposer=()=>window.mockComposer, usePaseo=()=>paseo;
export const useAgent=()=>false;
export const useSubscription=(contract,input,receive)=>{
  useEffect(()=>{ if(contract.name==="team.watch"){window.update=receive;queueMicrotask(()=>receive(window.snapshot))} },[contract.name]);
  return live;
};
const raw=async()=>({members:"sample roster",board:"",plan:"",view:""});
export const useRpc=contract=>contract.name==="team.raw"?raw:async input=>{window.calls.push([contract.name,input]);return {archived:["author"]}};
`;

const ui = `
import React from "react";
import {icons} from "lucide-react";
export {ScrollView,FlatList,TextInput} from "react-native";
export const SettingsSwitch=({label,value,onValueChange})=>React.createElement("input",{type:"checkbox","aria-label":label,checked:value,onChange:()=>onValueChange(!value)});
export const Icon=({name,size,color})=>React.createElement(icons[name],{size,color});
export const useToast=()=>({show:()=>{},error:m=>{throw Error(m)}});
export const Modal=({open,children})=>open?children:null;
Modal.Content=({children})=>children;
export const SettingsAction=()=>null,SettingsCard=({children})=>children,SettingsSection=({children})=>children,SettingsRow=()=>null,SettingsSelect=()=>null,AgentChat=()=>null, Markdown=()=>null, WorkspaceRowBadge=()=>null, Loading=()=>null, copyText=()=>{};
`;

const entry = `
import {createRoot} from 'react-dom/client';
import {SwarmPanel} from './client/team/components/SwarmPanel';
import {addSwarmCommand} from './client/team/start';
import {SettingsScreen} from './client/team/SettingsScreen';
import {SWARM_SETTINGS_SCHEMA} from './shared/team/settings';
const colors={surface0:"#141414",surface1:"#222222",surface2:"#2d2d2d",foreground:"#ededed",foregroundMuted:"#aaaaaa",accent:"#82dabb",accentForeground:"#121212",statusSuccess:"#8dc990",statusDanger:"#fa857f",statusWarning:"#e5bc85",border:"#444"};
window.calls=[];
const noop=()=>()=>{};
window.disposed=[];
try {
  addSwarmCommand({
    addComposerItem:()=>()=>window.disposed.push("composer"),
    addScreen:()=>()=>window.disposed.push("screen"),
    addSlashCommand:()=>{throw Error("command unavailable")},
  });
} catch (error) { window.registrationError=error.message }
let DraftSetup, StartScreen;
window.mockComposer={context:"draft",prompt:"Unrelated draft",agent:{provider:"test",metadata:{},options:{}}};
addSwarmCommand({i18n:{t:(_,key)=>key},rpc:async()=>{throw Error("wrong draft")},openScreen:({screenId,params})=>{window.screenId=screenId;window.params=params},addScreen:item=>{StartScreen=item.Component;return noop()},addComposerItem:item=>{DraftSetup=item.Component;return noop()},addSlashCommand:cmd=>{window.command=cmd.name;window.submit=cmd.onSubmit;return noop()}});
const app=createRoot(document.getElementById("root"));
window.openStart=()=>app.render(<StartScreen params={window.params} theme={{colors}} layout={{compact:true}}/>);
window.openSettings=()=>{
  window.settings={status:"ready",values:SWARM_SETTINGS_SCHEMA.parse({}),revision:1,save:async values=>{window.saved=values;window.settings={...window.settings,values,revision:window.settings.revision+1};app.render(<SettingsScreen theme={{colors}}/>);return true}};
  app.render(<SettingsScreen theme={{colors}}/>);
};
app.render(<><DraftSetup/><SwarmPanel workspaceId="project" params={{agentId:window.snapshot.swarmId}} theme={{colors}} layout={{compact:innerWidth<480}} tab={{state:{activeTab:"board"},setState:()=>{}}}/></>);
`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("registers the Morphise command, searches the board, opens replay and retries only unarchived Paseo workers", { timeout: 60000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, root = resolve(__dirname, "../..");
  const dir = mkdtempSync(join(tmpdir(), "morphise-team-panel-"));
  try {
    const id = "11111111-1111-4111-8111-111111111111";
    const swarm = Swarm.create(id, newMember({ conversation_id: id, role: COORDINATOR, model: "codex" }), dir);
    swarm.members.author = newMember({ conversation_id: "22222222-2222-4222-8222-222222222222", role: "worker", model: "codex" });
    swarm.title = "Review the release";
    swarm.saveMembers();
    swarm.append({ agent: COORDINATOR, kind: "brief", text: "@author check the release notes", mentions: ["author"] });
    swarm.append({ agent: "author", text: "@coordinator checked the changelog", mentions: [COORDINATOR] });
    const snapshot = buildSwarmSnapshot(dir, id, { viewerMember: COORDINATOR });
    const bundle = await build({
      stdin: { contents: entry, resolveDir: root, loader: "tsx" }, bundle: true, write: false, jsx: "automatic",
      define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" },
      plugins: [{ name: "host", setup(b) {
        b.onResolve({ filter: /^(react|react-dom|lucide-react)(\/.*)?$/ }, a => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
        b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
        b.onResolve({ filter: /^@getpaseo\/plugin\/client(\/ui)?$/ }, a => ({ path: a.path, namespace: "host" }));
        b.onLoad({ filter: /.*/, namespace: "host" }, a => ({ contents: a.path.endsWith("/ui") ? ui : host }));
      } }],
    });
    const html = `<!doctype html><style>body{margin:0;background:#141414;color:white}#root{display:flex;height:100vh}</style><div id="root"></div><script>window.snapshot=${JSON.stringify(snapshot)};${bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>`;
    if (process.env.MORPHISE_TEAM_PREVIEW) writeFileSync(process.env.MORPHISE_TEAM_PREVIEW, html);
    const script = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch();try{
const p=await b.newPage({viewport:{width:360,height:840}});p.setDefaultTimeout(3500);
p.on("pageerror",err=>console.error(err));await p.setContent(require('node:fs').readFileSync(0,'utf8'));
assert.equal(await p.evaluate(()=>window.registrationError),"command unavailable");
assert.deepEqual(await p.evaluate(()=>window.disposed),["screen","composer"]);
assert.equal(await p.evaluate(()=>window.command),"morphise-swarm");
const post=p.getByText(/checked the changelog/).first();
await post.waitFor();
await p.evaluate(()=>window.submit({args:"Check task",workspace:{id:"target"},workspaceLayout:{get:()=>({tabs:[{id:"draft",panelId:"paseo/draft",params:{}}],focusedTabId:"draft"})}}));
assert.equal(await p.evaluate(()=>window.screenId),"morphise-swarm-start");
await p.getByPlaceholder(/Search board posts/).fill("release notes");
await post.waitFor({state:"hidden"});
await p.getByText("Raw",{exact:true}).click();
await p.getByText("sample roster",{exact:true}).waitFor();
await p.getByText("Graph",{exact:true}).click();
const member=p.getByRole("button",{name:/@author/}).first();
await member.waitFor();
assert.equal(await member.locator("img").count(),0,"task map uses initials");
assert.match(await member.innerText(),/^A/);
await p.getByText("Mentions",{exact:true}).click();
assert.equal(await p.locator("svg image").count(),0,"mentions use text and status marks");
await p.getByText("Map",{exact:true}).click();
const exportMap=p.getByRole("button",{name:/Export task map/});
assert.ok(await exportMap.evaluate(el=>el.getBoundingClientRect().right<=innerWidth),"export fits narrow pane");
await exportMap.click();
const preview=p.getByAltText("Exported swarm graph replay");
await preview.waitFor({timeout:15000});
assert.ok(await preview.evaluate(async el=>{await el.decode();return el.naturalWidth>0 && (await fetch(el.src)).headers.get("content-type")==="image/gif"}));
await p.getByRole("button",{name:"Play replay"}).click();
await p.evaluate(()=>window.update({...window.snapshot,state:"stopped"}));
const retry=p.getByRole("button",{name:"Retry stop"});
await retry.click();
assert.equal(await p.evaluate(()=>window.calls.length),0);
await p.getByText("Stop swarm",{exact:true}).click();
assert.deepEqual(await p.evaluate(()=>window.calls),[["team.stop",{swarmId:"${id}"}]]);
await p.evaluate(()=>window.update({...window.snapshot,state:"stopped",backend:"agy"}));
await retry.waitFor({state:"hidden"});
await p.evaluate(()=>window.update({...window.snapshot,state:"stopped",members:[]}));
await retry.waitFor({state:"hidden"});
await p.evaluate(()=>window.openStart());
await p.getByText("Check task",{exact:true}).waitFor();
await p.evaluate(()=>window.openSettings());
const mixed=p.getByRole("checkbox",{name:"Allow other providers"});
const history=p.getByRole("checkbox",{name:"Show Antigravity swarms"});
assert.equal(await mixed.isChecked(),false);
assert.equal(await history.isChecked(),false);
await mixed.click();
assert.deepEqual(await p.evaluate(()=>[window.saved.mixedProviders,window.saved.externalHistory]),[true,false]);
await history.click();
assert.deepEqual(await p.evaluate(()=>[window.saved.mixedProviders,window.saved.externalHistory]),[true,true]);
console.log('PASS team panel');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    const output = await new Promise<string>((done, reject) => {
      const child = execFile(process.execPath, ["-e", script], { timeout: 40000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
      child.stdin!.end(html);
    });
    expect(output).toContain("PASS team panel");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
