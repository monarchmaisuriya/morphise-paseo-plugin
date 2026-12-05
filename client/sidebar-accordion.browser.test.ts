import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws a section's title and count like every other bottom sidebar section, and can keep a section open", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{SidebarAccordion,SectionTitle,SectionCount}from'${root}/client/sidebar-accordion';import{tokens}from'${root}/client/ui/kit';
const t=tokens({appearance:'dark',colors:{surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff'}},false);
createRoot(document.getElementById('root')).render(<div style={{width:300}}><SidebarAccordion title="Reminders" count={1} t={t}><span>row</span></SidebarAccordion><SidebarAccordion title="Pinned" count={2} t={t} collapsible={false}><span>always shown</span></SidebarAccordion><div data-reference><SectionTitle t={t} title="Quick Chats"/><SectionCount t={t} count={8}/></div></div>);`;
  const host = `import React from'react';import{TextInput}from'react-native';export{TextInput};export const Icon=({size=12})=><svg width={size} height={size}/>;export const ProviderIcon=()=>null;export const Select=()=>null;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: host, loader: "tsx", resolveDir: root }));
  } }] });
  // The count sits beside the title in a pill, as the Quick Chats header draws it, not alone at the row's far end.
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
const header=p.getByRole('button',{name:'Expand Reminders'});await header.waitFor();
const look=(el)=>{const s=getComputedStyle(el);return{size:s.fontSize,weight:s.fontWeight,color:s.color}};
const title=await header.getByText('Reminders',{exact:true}).evaluate(look),ref=await p.locator('[data-reference]').getByText('Quick Chats',{exact:true}).evaluate(look);
assert.deepEqual(title,ref,'the title matches the Quick Chats title');
const count=header.getByText('1',{exact:true});const pill=await count.evaluate(e=>{const box=e.parentElement.getBoundingClientRect();return{bg:getComputedStyle(e.parentElement).backgroundColor,height:box.height,size:getComputedStyle(e).fontSize}});
const refPill=await p.locator('[data-reference]').getByText('8',{exact:true}).evaluate(e=>({bg:getComputedStyle(e.parentElement).backgroundColor,height:e.parentElement.getBoundingClientRect().height,size:getComputedStyle(e).fontSize}));
assert.deepEqual(pill,refPill,'the count is the same pill');
const tb=await header.getByText('Reminders',{exact:true}).boundingBox(),cb=await count.evaluate(e=>{const r=e.parentElement.getBoundingClientRect();return{x:r.left}});const gap=cb.x-(tb.x+tb.width);
assert.ok(gap>=0&&gap<16,'the count sits beside the title, gap '+gap);
assert.equal(await p.getByText('row',{exact:true}).count(),0,'a collapsible section starts folded');
await p.getByText('always shown',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/Pinned/}).count(),0,'a section that cannot fold has no fold button');
assert.equal(await p.getByRole('heading',{name:'Pinned'}).count(),1);
assert.deepEqual(errors,[]);console.log('PASS sidebar section header')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS sidebar section header");
});
