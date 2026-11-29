import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("renders fixed-size folder icons and ignores obsolete project responses", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-folder-icon-")), root = resolve(__dirname, ".."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  try {
    const entry = `import React from'react';import{createRoot}from'react-dom/client';import{QueryClient,QueryClientProvider}from'@tanstack/react-query';import{ProjectFolderIcon}from'${root}/client/project-folder-icon';import{Text,View}from'react-native';
window.fixture={id:'a',root:'/synthetic/a',revision:'1',avatar:false,pending:[],reads:[]};const query=new QueryClient();function App(){const[,set]=React.useState(0);window.refresh=()=>set(x=>x+1);const f=window.fixture;const project={id:f.id,hostId:'local',key:'local:'+f.id};return <QueryClientProvider client={query}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><ProjectFolderIcon project={project} githubAvatar={f.avatar} fallback={<Text>F</Text>}/><Text>Folder project</Text></View></QueryClientProvider>}createRoot(document.getElementById('root')).render(<App/>);`;
    const host = `export const useProject=(_ref,select)=>select({rootPath:window.fixture.root,iconRevision:window.fixture.revision});const read=input=>new Promise(resolve=>{window.fixture.reads.push(input);window.fixture.pending.push(resolve)});export const useRpc=()=>read;`;
    const result = await build({ stdin: { contents: entry, resolveDir: root, loader: "tsx" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, args => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "host", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: host, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS folder icon");
  } finally { await rm(temp, { recursive: true, force: true }); }
});

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((req,res)=>res.end(req.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414;color:#eee"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const page=await browser.newPage({viewport:{width:700,height:400}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.fixture.reads.length===1);await page.evaluate(()=>{window.fixture.id='b';window.fixture.root='/synthetic/b';window.refresh()});await page.waitForFunction(()=>window.fixture.reads.length===2);
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/r8AAAAASUVORK5CYII=';
await page.evaluate(uri=>window.fixture.pending[1]({dataUri:uri}),png);await page.waitForFunction(()=>document.querySelector('img')?.complete&&document.querySelector('img')?.naturalWidth>0);assert.equal(await page.locator('img').evaluate(e=>e.getAttribute('src')),png);await page.evaluate(()=>window.fixture.pending[0]({dataUri:null}));await page.evaluate(()=>new Promise(requestAnimationFrame));assert.equal(await page.locator('img').count(),1,'late old response cannot remove current icon');const box=await page.locator('img').boundingBox();assert.equal(box.width,16);assert.equal(box.height,16);const corners=await page.locator('img').evaluate(e=>{let n=e;while(n&&getComputedStyle(n).borderTopLeftRadius==='0px')n=n.parentElement;return n?{radius:getComputedStyle(n).borderTopLeftRadius,overflow:getComputedStyle(n).overflow}:null});assert.deepEqual(corners,{radius:'4px',overflow:'hidden'},'icon slot has rounded, clipped corners');
await page.setViewportSize({width:360,height:640});assert.equal((await page.locator('img').boundingBox()).width,16);await page.evaluate(()=>{document.body.style.background='#fff';document.body.style.color='#111'});assert.equal(await page.locator('img').count(),1);await page.evaluate(()=>{window.fixture.revision='2';window.refresh()});await page.waitForFunction(()=>window.fixture.reads.length===3);await page.evaluate(()=>window.fixture.pending[2]({dataUri:null}));await page.getByText('F',{exact:true}).waitFor();
await page.evaluate(()=>{window.fixture.avatar=true;window.refresh()});await page.waitForFunction(()=>window.fixture.reads.length===4);assert.equal(await page.evaluate(()=>window.fixture.reads[3].githubAvatar),true,'turning GitHub avatars on asks again with the flag');assert.equal(await page.evaluate(()=>'githubAvatar' in window.fixture.reads[2]),false,'the flag is never sent while the setting is off');await page.evaluate(uri=>window.fixture.pending[3]({dataUri:uri}),png);await page.waitForFunction(()=>document.querySelector('img'));await page.evaluate(()=>{window.fixture.avatar=false;window.refresh()});await page.waitForFunction(()=>window.fixture.reads.length===5);await page.evaluate(()=>window.fixture.pending[4]({dataUri:null}));await page.getByText('F',{exact:true}).waitFor();assert.deepEqual(errors,[]);console.log('PASS folder icon: wide/narrow, light/dark, image load, stale response, revision, missing-image fallback and GitHub avatar switching');}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});`;
