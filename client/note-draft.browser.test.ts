import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// The race that lost notes: a slow save, then a stale copy of the note arriving from the host while the person keeps
// typing. The draft hook is mounted with a store whose saves take 300 ms and which, after each save, hands the editor an
// older value as its "stored" text, as a late read did.
const entry = (root: string) => `import React from'react';import{createRoot}from'react-dom/client';import{useNoteDraft,SAVE_DELAY_MS}from'${root}/client/note-draft';
window.fixture={saved:[],stored:'',running:0,maxRunning:0};
function Editor({stored}){const d=useNoteDraft(stored,true,async t=>{window.fixture.running++;window.fixture.maxRunning=Math.max(window.fixture.maxRunning,window.fixture.running);await new Promise(r=>setTimeout(r,300));window.fixture.saved.push({text:t,at:Date.now()});window.fixture.running--;window.setStored(window.fixture.saved.length>1?window.fixture.saved[window.fixture.saved.length-2].text:'')},()=>{});
return React.createElement('div',null,React.createElement('textarea',{'aria-label':'note',value:d.text,onChange:e=>d.change(e.target.value)}),React.createElement('output',null,d.status.kind))}
function App(){const[stored,setStored]=React.useState('');const[open,setOpen]=React.useState(true);window.setStored=setStored;window.close=()=>setOpen(false);window.delay=SAVE_DELAY_MS;return open?React.createElement(Editor,{stored}):null}
createRoot(document.getElementById('root')).render(React.createElement(App));`;

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');const box=p.getByRole('textbox',{name:'note'});await box.waitFor();
const words='Add features of openclip, freefall and opendive to Misa';
for(const ch of words){await box.press(ch===' '?'Space':ch);await p.waitForTimeout(ch===' '?500:30)}
assert.equal(await box.inputValue(),words,'every keystroke is still in the editor while saves and stale reads come back');
await p.waitForFunction(w=>window.fixture.saved.at(-1)?.text===w,words,{timeout:4000});
assert.equal(await p.evaluate(()=>window.fixture.maxRunning),1,'saves never overlap');
const before=await p.evaluate(()=>window.fixture.saved.length);await p.waitForTimeout(1500);
assert.equal(await p.evaluate(()=>window.fixture.saved.length),before,'nothing is saved while no one types');
assert.equal(await box.inputValue(),words,'a stale stored value never replaces the text');
await box.press('End');await box.pressSequentially('!');await p.evaluate(()=>window.close());
await p.waitForFunction(w=>window.fixture.saved.at(-1)?.text===w+'!',words,{timeout:2000});
assert.deepEqual(errors,[]);console.log('PASS note draft')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("keeps every keystroke and saves the newest text when saves are slow and stale reads come back", { timeout: 60000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "morphise-note-draft-"));
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  try {
    const bundle = await build({ stdin: { contents: entry(root), loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"' }, plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
    } }] });
    await writeFile(join(folder, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(folder, "run.cjs"), runner);
    const result = await promisify(execFile)(process.execPath, [join(folder, "run.cjs"), join(folder, "app.js")], { timeout: 50000 });
    expect(result.stdout).toContain("PASS note draft");
  } finally { await rm(folder, { recursive: true, force: true }); }
});
