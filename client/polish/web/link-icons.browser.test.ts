import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("marks links in replies with a logo, globe or file mark in the link's colour, and removes them when turned off", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A reply drawn the way Paseo's markdown draws links (a plain <a href> inside the message), plus a link outside any reply.
  const entry = `import{installLinkIcons}from'${root}/client/polish/web/link-icons';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';
window.setLinkIcons=on=>setPrefs(polishPrefs({polish:on?{}:{linkIcons:false}}));
window.stop=installLinkIcons();`;
  const bundle = await build({ stdin: { contents: entry, loader: "ts", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "rn", setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "rn", namespace: "fixture" }));
    b.onResolve({ filter: /^react$/ }, () => ({ path: require.resolve("react", { paths: [runtime] }) }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "js" }));
  } }] });
  const page = `<style>body{font:16px system-ui;color:#ddd;background:#111}a{color:rgb(120,200,190)}</style>
<div data-testid="assistant-message"><p>Registry PR: <a id="gh" href="https://github.com/getpaseo/plugins/pull/4456">https://github.com/getpaseo/plugins/pull/4456</a>
and <a id="an" href="https://www.anthropic.com/engineering/agents">agent patterns</a>, <a id="web" href="https://example.com/x">a page</a>,
<a id="file" href="botwise/server/hooks.ts:91-103">hooks.ts</a>, <a id="doc" href="/Users/me/plan.md">plan</a>, <a id="mail" href="mailto:a@b.c">mail</a></p></div>
<p><a id="outside" href="https://github.com/x">not in a reply</a></p>`;
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent(${JSON.stringify(page)});await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const marks=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('a')].map(a=>[a.id,a.getAttribute('data-morphise-link')])));
assert.deepEqual(await marks(),{gh:'github',an:'anthropic',web:'web',file:'code',doc:'file',mail:null,outside:null});
const before=await p.evaluate(()=>{const s=getComputedStyle(document.getElementById('gh'),'::before');return{content:s.content,width:parseFloat(s.width),bg:s.backgroundColor,mask:(s.maskImage||s.webkitMaskImage).slice(0,24)}});
assert.equal(before.content,'""');assert.ok(before.width>10&&before.width<20,'about the text size: '+before.width);assert.equal(before.bg,'rgb(120, 200, 190)','the mark takes the link colour');assert.ok(before.mask.startsWith('url('),before.mask);
assert.equal(await p.evaluate(()=>getComputedStyle(document.getElementById('outside'),'::before').content),'none');
assert.equal(await p.locator('#gh').getAttribute('href'),'https://github.com/getpaseo/plugins/pull/4456','the link itself is unchanged');
await p.evaluate(()=>{const a=document.createElement('a');a.id='late';a.href='https://www.figma.com/file/x';a.textContent='design';document.querySelector('[data-testid="assistant-message"] p').appendChild(a)});
await p.waitForFunction(()=>document.getElementById('late').getAttribute('data-morphise-link')==='figma');
await p.evaluate(()=>document.getElementById('web').setAttribute('href','https://github.com/y'));
await p.waitForFunction(()=>document.getElementById('web').getAttribute('data-morphise-link')==='github',null,{timeout:3000});
await p.evaluate(()=>window.setLinkIcons(false));
assert.deepEqual(Object.values(await marks()).filter(Boolean),[],'turning it off removes every mark');assert.equal(await p.locator('style[data-morphise-link-icons]').count(),0);
await p.evaluate(()=>window.setLinkIcons(true));assert.equal((await marks()).gh,'github');
assert.deepEqual(errors,[]);console.log('PASS link icons')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS link icons");
});
