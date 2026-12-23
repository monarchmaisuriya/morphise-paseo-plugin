import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The Notes pill with Paseo's host stubbed: one chat in a workspace of project "p1". The chat already has a note (as
// written by the older Notes panel); the workspace and project have none. Saves land in window.fixture, with their time.
const entry = (root: string) => `import React from'react';import{createRoot}from'react-dom/client';import{NotesPill}from'${root}/client/notes-pill';
const colors={surface0:'#141414',surface1:'#222',surface2:'#333',foreground:'#eee',foregroundMuted:'#aaa',border:'#555',accent:'#7af',accentForeground:'#111',statusSuccess:'#6b8',statusDanger:'#e66',statusWarning:'#eb4'};
function App(){const props={theme:{colors,fontSize:{sm:12,base:14,lg:16,xl:18,'2xl':20,'3xl':22,'4xl':24,content:14,code:12}},layout:{compact:false,platform:'web'},host:{id:'h',label:'h'},workspaceId:'w1',agentId:'a1'};
return React.createElement(NotesPill,{...props,openScreen(){},openPopover(){}})}
createRoot(document.getElementById('root')).render(React.createElement(App));`;

const client = `import React from'react';window.fixture={agentMeta:{'morphise.note':'**Fix** the flaky test'},workspaceMeta:{},saves:[]};const subs=new Set();const bump=()=>subs.forEach(f=>f());
export function useAgent(id,select){const[,r]=React.useState(0);React.useEffect(()=>{subs.add(()=>r(n=>n+1));},[]);return select({metadata:window.fixture.agentMeta})}
export function useWorkspace(id,select){return select({projectId:'p1',projectDisplayName:'Morphise'})}
export function usePaseo(){return React.useMemo(()=>({agents:{ref:()=>({setMetadata:async p=>{window.fixture.saves.push(['chat',p,Date.now()]);Object.assign(window.fixture.agentMeta,p);bump()}})},workspaces:{ref:()=>({get metadata(){return window.fixture.workspaceMeta},refresh:async()=>null,setMetadata:async p=>{await new Promise(r=>setTimeout(r,5));window.fixture.saves.push(['workspace',p,Date.now()]);window.fixture.workspaceMeta={...window.fixture.workspaceMeta,...p}}})}}),[])}
let doc={notes:{}},rev=1;export function useSettings(def){const[,r]=React.useState(0);React.useEffect(()=>{subs.add(()=>r(n=>n+1));},[]);return{status:'ready',values:def.schema.parse(doc),revision:String(rev),saving:false,save:async v=>{window.fixture.saves.push(['project',v,Date.now()]);doc=v;rev++;bump();return true}}}
export const defineRpc=x=>x;`;
const host = `import React from'react';export{TextInput,ScrollView}from'react-native';export const Icon=()=>null;
export const ComposerPill=({label,title,onPress})=>React.createElement('button',{'aria-label':title,onClick:onPress},label);
export const Markdown=({children})=>React.createElement('div',{'data-testid':'markdown'},children.replace(/\\*\\*(.+?)\\*\\*/g,'[b]$1[/b]'));
export function Modal({open,title,icon,onOpenChange,children}){return open?React.createElement('div',{role:'dialog','aria-label':title||undefined,style:{position:'fixed',inset:0,background:'#0009',display:'flex',alignItems:'center',justifyContent:'center'}},React.createElement('div',{style:{width:'100%',maxWidth:520,height:'85vh',display:'flex',flexDirection:'column',background:'#181818',borderRadius:16,overflow:'hidden'}},React.createElement('header',{style:{display:'flex',alignItems:'center',gap:8,padding:'16px 20px',minHeight:64,boxSizing:'border-box',borderBottom:'1px solid #333',color:'#eee',font:'500 14px system-ui'}},icon,React.createElement('span',{style:{flex:1}},title),React.createElement('button',{onClick:()=>onOpenChange(false)},'Close dialog')),children)):null}
Modal.Content=({children})=>React.createElement('div',{style:{display:'flex',flexDirection:'column',flex:1,minHeight:0}},children);`;

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414;color:#eee"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:1280,height:820}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');
const pill=p.locator('button',{hasText:/^Notes/});await pill.waitFor();assert.equal(await pill.innerText(),'Notes · 1','the pill counts the one note that has text');
await pill.click();const dialog=p.getByRole('dialog').filter({has:p.getByRole('button',{name:/^Notes for: /})});await dialog.waitFor();
await p.waitForFunction(()=>document.querySelector('[data-morphise-notes-wide]'));const body=await dialog.locator('[data-testid="morphise-notes"]').boundingBox();assert.ok(body.width>700&&body.width<=760,'the dialog card is widened to a reading width, past the usual 520 px: '+body.width);assert.ok(Math.abs(body.x+body.width/2-640)<4,'and stays centred: '+JSON.stringify(body));assert.equal(await p.locator('[data-morphise-notes-wide]').count(),1,'only the card is widened, not the overlay around it');
const picker=dialog.getByRole('button',{name:/^Notes for: /});assert.equal(await picker.getAttribute('aria-label'),'Notes for: Chat, This chat. Change','the scope is a dropdown in the header, beside the title, opening on the chat (the narrowest scope with a note)');
assert.equal(await dialog.getByRole('tab').count(),0,'there are no scope tabs');
const pick=async name=>{await dialog.getByRole('button',{name:/^Notes for: /}).click();const item=p.getByRole('radio',{name:new RegExp('^'+name+' note')});await item.waitFor();await item.click();await p.getByRole('radio').first().waitFor({state:'detached'})};
await dialog.getByRole('button',{name:/^Notes for: /}).click();await p.getByRole('radio').first().waitFor();assert.deepEqual(await p.getByRole('radio').evaluateAll(r=>r.map(e=>e.getAttribute('aria-label'))),['Project note, Empty','Workspace note, Empty','Chat note, Has a note'],'the menu lists Project, Workspace and Chat, and which have a note');await p.getByRole('radio',{name:/^Chat note/}).click();

assert.equal(await dialog.getByRole('textbox').count(),0,'a note with text opens fully rendered, with no line being edited');
if(!process.env.SHOT){assert.equal(await dialog.getByTestId('markdown').innerText(),'[b]Fix[/b] the flaky test','the chat note written before shows, rendered as Markdown');const align=await dialog.getByTestId('markdown').evaluate(e=>getComputedStyle(e).textAlign);assert.ok(align==='start'||align==='left','the rendered note reads left-aligned, not centred: '+align);}
await pick('Workspace');
const line=n=>dialog.getByRole('textbox',{name:'Workspace note, line '+n+', in Markdown'});
await line(1).waitFor();assert.equal(await dialog.getByRole('textbox').count(),1,'an empty note opens with its one line ready to type');
const typedAt=await p.evaluate(()=>Date.now());await line(1).pressSequentially('# Goal');await line(1).press('Enter');
await line(2).waitFor();
if(!process.env.SHOT)assert.equal(await dialog.getByTestId('markdown').first().innerText(),'# Goal','Enter leaves the line above rendered and moves the cursor to a new line');
await line(2).pressSequentially('- [ ] write tests');await line(2).press('Enter');
assert.equal(await line(3).inputValue(),'- [ ] ','Enter on a task continues the list with a new open task');
await line(3).pressSequentially('ship');
await p.waitForFunction(()=>window.fixture.saves.some(s=>s[0]==='workspace'),null,{timeout:3000});
const first=await p.evaluate(()=>window.fixture.saves.find(s=>s[0]==='workspace'));
assert.ok(first[2]-typedAt<=2500,'the note saves shortly after typing pauses: '+(first[2]-typedAt)+' ms');
await p.waitForFunction(()=>window.fixture.workspaceMeta['morphise.note']==='# Goal\\n- [ ] write tests\\n- [ ] ship',null,{timeout:3000});
assert.equal(await dialog.getByRole('textbox').count(),1,'only the line being typed in is a text box; the rest stays rendered');
await line(3).press('ArrowUp');await line(2).waitFor();assert.equal(await line(2).inputValue(),'- [ ] write tests','Up moves the editing line to the line above');
await line(2).press('Escape');await p.waitForFunction(()=>!document.querySelector('[role=dialog] textarea'));
assert.equal(await dialog.count(),1,'Escape leaves editing without closing the dialog');
const box=dialog.getByRole('checkbox',{name:'write tests'});assert.equal(await box.getAttribute('aria-checked'),'false','a task shows a real checkbox');
await box.click();
await p.waitForFunction(()=>window.fixture.workspaceMeta['morphise.note']==='# Goal\\n- [x] write tests\\n- [ ] ship',null,{timeout:3000});
assert.equal(await dialog.getByRole('checkbox',{name:'write tests'}).getAttribute('aria-checked'),'true','one click ticks the task and saves it');
await dialog.getByRole('button',{name:'Edit: - [ ] ship'}).click();
assert.equal(await line(3).inputValue(),'- [ ] ship','clicking a rendered line turns that line, and only it, into Markdown text');assert.equal(await line(3).evaluate(e=>getComputedStyle(e).fontSize),'14px','the edited line follows the content text size chosen in Paseo, as the rendered lines do');
await line(3).press('End');await line(3).pressSequentially(' it');
const long=' and then '+'a long sentence that keeps going '.repeat(8);await line(3).pressSequentially(long);await p.waitForFunction(v=>document.activeElement&&document.activeElement.value===v,'- [ ] ship it'+long,{timeout:3000});
const fit=await line(3).evaluate(e=>({client:e.clientHeight,scroll:e.scrollHeight,top:e.scrollTop}));assert.ok(fit.client>=fit.scroll-1&&fit.client>60&&fit.top===0,'the edited line grows to show all its wrapped text, nothing cut off or scrolled: '+JSON.stringify(fit));
for(let i=0;i<long.length;i++)await line(3).press('Backspace');await p.waitForFunction(()=>document.activeElement&&document.activeElement.value==='- [ ] ship it');
const shrunk=await line(3).evaluate(e=>e.clientHeight);assert.ok(shrunk<40,'and shrinks again when the text is deleted: '+shrunk);
await pick('Project');
await p.waitForFunction(()=>window.fixture.workspaceMeta['morphise.note']==='# Goal\\n- [x] write tests\\n- [ ] ship it',null,{timeout:2500});
assert.equal(await dialog.getByRole('button',{name:/^Notes for: /}).getAttribute('aria-label'),'Notes for: Project, Morphise. Change','the picker names the project the note belongs to');
const projectLine=dialog.getByRole('textbox',{name:'Project note, line 1, in Markdown'});await projectLine.pressSequentially('Run with npm test');
await p.waitForFunction(()=>window.fixture.saves.some(s=>s[0]==='project'),null,{timeout:3000});
assert.deepEqual(await p.evaluate(()=>window.fixture.saves.filter(s=>s[0]==='project').at(-1)[1]),{notes:{p1:'Run with npm test'}},'the project note saves to the project notes document, keyed by project');
await projectLine.fill('');
await p.waitForFunction(()=>{const s=window.fixture.saves.filter(s=>s[0]==='project').at(-1);return s&&Object.keys(s[1].notes).length===0},null,{timeout:3000});
await projectLine.pressSequentially('one');await p.keyboard.insertText('\\ntwo');await p.waitForFunction(()=>{const s=window.fixture.saves.filter(s=>s[0]==='project').at(-1);return s&&s[1].notes.p1==='one\\ntwo'},null,{timeout:3000});assert.equal(await dialog.getByRole('textbox',{name:'Project note, line 2, in Markdown'}).inputValue(),'two','a newline typed into a line (a phone keyboard Return) splits it into two lines, editing the second');
if(process.env.SHOT){await p.evaluate(t=>{window.fixture.workspaceMeta={'morphise.note':t}},require('fs').readFileSync(process.env.SHOT+'.md','utf8'));await dialog.getByRole('button',{name:'Close dialog'}).click();await pill.click();await pick('Workspace');await dialog.getByRole('button',{name:/^Edit: Notes for/}).click();await p.waitForTimeout(300);await p.screenshot({path:process.env.SHOT});await dialog.getByRole('button',{name:/^Notes for: /}).click();await p.getByRole('radio').first().waitFor();await p.waitForTimeout(200);await p.screenshot({path:process.env.SHOT.replace('.png','-menu.png')});await p.keyboard.press('Escape').catch(()=>{});await p.mouse.click(5,5)}
await dialog.getByRole('button',{name:'Close dialog'}).click();await dialog.waitFor({state:'detached'});
assert.deepEqual(errors,[]);console.log('PASS notes pill')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("shows project, workspace and chat notes as Markdown tabs from the Notes pill and saves each to its own place", { timeout: 60000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "morphise-notes-pill-"));
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  try {
    const bundle = await build({ stdin: { contents: entry(root), loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "host", namespace: "fixture" }));
      // For a screenshot, a real Markdown renderer stands in for Paseo's (the assertions read the stub's plain output).
      if (process.env.SHOT) b.onResolve({ filter: /^react-markdown$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ contents: args.path === "client" ? client : process.env.SHOT ? host.replace(/export const Markdown=[^;]*;/, "import ReactMarkdown from'react-markdown';export const Markdown=({children})=>React.createElement('div',{'data-testid':'markdown',style:{color:'#ddd',font:'14px system-ui',lineHeight:1.5}},React.createElement(ReactMarkdown,null,children));") : host, loader: "tsx", resolveDir: root }));
    } }] });
    await writeFile(join(folder, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(folder, "run.cjs"), runner);
    const result = await promisify(execFile)(process.execPath, [join(folder, "run.cjs"), join(folder, "app.js")], { timeout: 50000 });
    expect(result.stdout).toContain("PASS notes pill");
  } finally { await rm(folder, { recursive: true, force: true }); }
});
