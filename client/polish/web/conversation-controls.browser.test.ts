import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("pins the visible turn, scopes rewind protection and stages only the native archive command", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import{installConversationControls}from'${root}/client/polish/web/conversation-controls';import{archiveAndNew}from'${root}/client/polish/web/archive-new';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';
window.enable=(on)=>setPrefs(polishPrefs({polish:{stickyQuestions:on,protectSentMessages:on}}));window.stopControls=installConversationControls();window.selected=true;window.sent=[];window.run=()=>{const field=document.querySelector('textarea');return archiveAndNew({get prompt(){return field.value},attachments:[],focus:async()=>field.focus(),setPrompt:text=>{field.value=text}},()=>window.selected)};document.querySelector('[aria-label="Send message"]').onclick=()=>window.sent.push(document.querySelector('textarea').value);`;
  const bundle = await build({ stdin: { contents: entry, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "fixture", setup(b) {
    b.onResolve({ filter: /^react(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: 'export const Platform={OS:"web"};' }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<div data-testid="agent-chat-scroll" style="height:180px;overflow:auto"><div data-testid="user-message">First prompt</div><div style="height:800px"></div><div data-testid="user-message">Second prompt</div><div style="height:800px"></div></div><div data-testid="user-message-trailing-row"><button data-testid="rewind-menu-trigger">Rewind</button></div><button id="unrelated" data-testid="rewind-menu-trigger">Other</button><div data-testid="message-input-root"><textarea></textarea><button aria-label="Send message">Send</button></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.evaluate(()=>{window.enable(true);document.querySelector('[data-testid="agent-chat-scroll"]').scrollTop=300});await p.getByText('You asked: First prompt',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Rewind'}).isVisible(),false);assert.equal(await p.locator('#unrelated').isVisible(),true);
await p.evaluate(()=>window.enable(false));await p.getByRole('button',{name:'Rewind'}).waitFor();assert.equal(await p.locator('[data-morphise-sticky-question]').count(),0);
await p.locator('textarea').fill('keep this draft');await assert.rejects(p.evaluate(()=>window.run()));assert.equal(await p.locator('textarea').inputValue(),'keep this draft');assert.deepEqual(await p.evaluate(()=>window.sent),[]);
await p.locator('textarea').fill('');await p.evaluate(()=>document.querySelector('textarea').parentElement.insertAdjacentHTML('beforeend','<div data-testid="composer-image-attachment-pill"></div>'));await assert.rejects(p.evaluate(()=>window.run()));assert.equal(await p.locator('textarea').inputValue(),'');assert.deepEqual(await p.evaluate(()=>window.sent),[]);await p.getByTestId('composer-image-attachment-pill').evaluate(el=>el.remove());
await p.evaluate(()=>window.run());assert.deepEqual(await p.evaluate(()=>window.sent),['/clear']);await p.evaluate(()=>window.stopControls());console.log('PASS conversation controls')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 24000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS conversation controls");
});
