import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("marks links in replies with the site's own icon (a logo or globe until it arrives) or a file mark, and removes them when turned off", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // A reply drawn the way Paseo's markdown draws links (a plain <a href> inside the message), plus a link outside any reply.
  const entry = `import{installLinkIcons}from'${root}/client/polish/web/link-icons';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';
window.setLinkIcons=(on,style)=>setPrefs({...polishPrefs({polish:on?{}:{linkIcons:false}}),...(style?{linkIconStyle:style}:{})});
window.asked=[];window.answer=null;window.answers=[];
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
window.stop=installLinkIcons({rpc:(contract,input)=>{window.asked.push(input.host);return new Promise(done=>window.answers.push(()=>done({dataUri:input.host==='example.com'?null:PNG})))}});
window.answerAll=()=>{const pending=window.answers.splice(0);pending.forEach(f=>f())};`;
  const bundle = await build({ stdin: { contents: entry, loader: "ts", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "rn", setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "rn", namespace: "fixture" }));
    b.onResolve({ filter: /^react$/ }, () => ({ path: require.resolve("react", { paths: [runtime] }) }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "js" }));
  } }] });
  const page = `<style>body{font:16px system-ui;color:#ddd;background:#111}a{color:rgb(120,200,190)}</style>
<div data-testid="assistant-message"><p>Registry PR: <a id="gh" href="https://github.com/getpaseo/plugins/pull/4456">https://github.com/getpaseo/plugins/pull/4456</a>
and <a id="an" href="https://www.anthropic.com/engineering/agents">agent patterns</a>, <a id="web" href="https://example.com/x">a page</a>, <a id="blog" href="https://blog.example.net/post">a blog</a>,
<a id="file" href="botwise/server/hooks.ts:91-103">hooks.ts</a>, <a id="doc" href="/Users/me/plan.md">plan</a>, <a id="json" href="automations.json"><code>automations.json</code></a>, <a id="mail" href="mailto:a@b.c">mail</a></p></div>
<p><a id="outside" href="https://github.com/x">not in a reply</a></p>`;
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent(${JSON.stringify(page)});await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const marks=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('a')].map(a=>[a.id,a.getAttribute('data-morphise-link')])));
assert.deepEqual(await marks(),{gh:'github',an:'anthropic',web:'web',blog:'web',file:'code',doc:'text',json:'config',mail:null,outside:null});
const chip=await p.evaluate(()=>{const a=document.getElementById('json'),c=a.querySelector('code');const m=getComputedStyle(c,'::before');return{onLink:getComputedStyle(a,'::before').content,inChip:m.content,w:parseFloat(m.width)}});
assert.equal(chip.onLink,'none','a code-chip link draws no mark outside the chip');assert.equal(chip.inChip,'""','the mark sits inside the code chip');assert.ok(chip.w>8&&chip.w<20,'chip mark is text sized: '+chip.w);
const before=await p.evaluate(()=>{const s=getComputedStyle(document.getElementById('gh'),'::before');return{content:s.content,width:parseFloat(s.width),height:parseFloat(s.height),bg:s.backgroundColor,mask:(s.maskImage||s.webkitMaskImage).slice(0,24)}});
assert.equal(before.content,'""');assert.equal(before.width,16,'one em wide');assert.equal(before.height,16,'one em high');assert.equal(before.bg,'rgb(120, 200, 190)','the mark takes the link colour');assert.ok(before.mask.startsWith('url('),before.mask);
assert.equal(await p.evaluate(()=>getComputedStyle(document.getElementById('outside'),'::before').content),'none');
assert.equal(await p.locator('#gh').getAttribute('href'),'https://github.com/getpaseo/plugins/pull/4456','the link itself is unchanged');
const asked=await p.evaluate(()=>[...new Set(window.asked)].sort());assert.deepEqual(asked,['blog.example.net','example.com','github.com','www.anthropic.com'],'each website is asked once, files and mail never');
assert.equal(await p.locator('#blog').getAttribute('data-morphise-site-icon'),null,'the globe shows until the site icon arrives');
await p.evaluate(()=>window.answerAll());await p.waitForFunction(()=>document.getElementById('blog').hasAttribute('data-morphise-site-icon'));
await p.waitForFunction(()=>document.getElementById('gh').hasAttribute('data-morphise-site-icon'));
const site=await p.evaluate(()=>{const s=getComputedStyle(document.getElementById('blog'),'::before');return{bg:s.backgroundImage.slice(0,15),mask:s.maskImage||s.webkitMaskImage}});
assert.equal(site.bg,'url("data:image');assert.equal(site.mask,'none','the site icon is drawn in its own colours, not as a mask');
assert.equal(await p.locator('#web').getAttribute('data-morphise-site-icon'),null,'a site with no icon keeps the globe');
assert.equal(await p.locator('#file').getAttribute('data-morphise-site-icon'),null);
await p.evaluate(()=>{const a=document.createElement('a');a.id='blog2';a.href='https://blog.example.net/other';a.textContent='again';document.querySelector('[data-testid="assistant-message"] p').appendChild(a)});
await p.waitForFunction(()=>document.getElementById('blog2').hasAttribute('data-morphise-site-icon'));assert.equal(await p.evaluate(()=>window.asked.filter(h=>h==='blog.example.net').length),1,'a known icon is reused, not asked for again');
await p.evaluate(()=>{const a=document.createElement('a');a.id='late';a.href='https://www.figma.com/file/x';a.textContent='design';document.querySelector('[data-testid="assistant-message"] p').appendChild(a)});
await p.waitForFunction(()=>document.getElementById('late').getAttribute('data-morphise-link')==='figma');await p.evaluate(()=>window.answerAll());
await p.evaluate(()=>document.getElementById('web').setAttribute('href','https://github.com/y'));
await p.waitForFunction(()=>document.getElementById('web').getAttribute('data-morphise-link')==='github',null,{timeout:3000});
await p.evaluate(()=>window.setLinkIcons(false));
assert.deepEqual(Object.values(await marks()).filter(Boolean),[],'turning it off removes every mark');assert.equal(await p.locator('[data-morphise-site-icon]').count(),0);assert.equal(await p.locator('style[data-morphise-link-icons]').count(),0);
await p.evaluate(()=>window.setLinkIcons(true));assert.equal((await marks()).gh,'github');
await p.evaluate(()=>window.setLinkIcons(true,'text'));assert.equal(await p.locator('html[data-morphise-link-style="text"]').count(),1);
assert.equal(await p.evaluate(()=>{const s=getComputedStyle(document.getElementById('blog'),'::before');return s.maskImage||s.webkitMaskImage}).then(m=>m.startsWith('url(')),true,'matching text draws a globe mask, not the site icon');assert.equal(await p.locator('[data-morphise-site-icon]').count(),0);
await p.evaluate(()=>window.setLinkIcons(false));assert.equal(await p.locator('html[data-morphise-link-style]').count(),0);
assert.deepEqual(errors,[]);console.log('PASS link icons')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS link icons");
});
