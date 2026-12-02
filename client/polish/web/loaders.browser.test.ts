import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
import { NATIVE_CSS } from "./restyle-css";
import { build } from "esbuild";

it.skipIf(!process.env.PLAYWRIGHT_MODULE || !process.env.MORPHISE_UI_RUNTIME)("isolates the actual unsaved loader preview from saved speed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-loader-preview-"));
  try {
    const runtime = process.env.MORPHISE_UI_RUNTIME!;
    const bundle = await build({ stdin: { contents: `import React from 'react';import{createRoot}from'react-dom/client';import{LoaderTile}from'${join(__dirname, "../../forms/previews/web/loader-tile")}';const root=createRoot(document.getElementById('root'));window.preview=(speed)=>root.render(<LoaderTile loader="ring" size="s" tint="#ffffff" speed={speed}/>);window.preview('normal');`, loader: "tsx", resolveDir: __dirname }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "js" }));
    } }] });
    await writeFile(join(dir, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(dir, "style.css"), NATIVE_CSS);
    await writeFile(join(dir, "test.cjs"), `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<div id="root"></div>');await p.addStyleTag({content:fs.readFileSync(process.argv[3],'utf8')});await p.evaluate(()=>document.documentElement.setAttribute('data-cp-rt-loader-speed','fast'));await p.addScriptTag({path:process.argv[2]});await p.locator('[data-cp-tile="ring"]').waitFor();assert.equal(await p.locator('[data-cp-tile="ring"]').evaluate(e=>getComputedStyle(e,'::before').animationDuration),'0.9s','unsaved Normal overrides saved Fast');await p.evaluate(()=>window.preview('slow'));await p.waitForFunction(()=>getComputedStyle(document.querySelector('[data-cp-tile="ring"]'),'::before').animationDuration==='1.8s');console.log('PASS isolated loader preview')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`);
    const result = await promisify(execFile)(process.execPath, [join(dir, "test.cjs"), join(dir, "app.js"), join(dir, "style.css")], { timeout: 30000 });
    expect(result.stdout).toContain("PASS isolated loader preview");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("renders loader variants with customization and reduced motion", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-loader-"));
  try {
    await writeFile(join(dir, "style.css"), NATIVE_CSS);
    await writeFile(join(dir, "test.cjs"), `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<style>:root{--cp-fg:#eee;--cp-accent:#8bf;--cp-muted:#888}</style>'+['ring','dualring','bars','pulse','bounce','sparkle','orb','spokes','dotring','matrix','snake'].map(n=>'<div style="position:relative;width:14px;height:14px;margin:24px"><div id="'+n+'" data-cp-loader data-cp-tile="'+n+'">'+'<i></i>'.repeat(9)+'</div></div>').join(''));await p.addStyleTag({content:fs.readFileSync(process.argv[2],'utf8')});for(const n of ['ring','dualring','pulse'])assert.notEqual(await p.locator('#'+n).evaluate(e=>getComputedStyle(e,'::before').animationName),'none',n+' animates');for(const n of ['bars','bounce'])assert.notEqual(await p.locator('#'+n+' i').first().evaluate(e=>getComputedStyle(e).animationName),'none');await p.evaluate(()=>{const r=document.documentElement;r.setAttribute('data-cp-rt-loader-speed','fast');r.setAttribute('data-cp-rt-loader-direction','reverse');r.setAttribute('data-cp-rt-loader-weight','bold');r.setAttribute('data-cp-rt-loader-color','white')});const a=await p.locator('#ring').evaluate(e=>{const s=getComputedStyle(e,'::before');return{duration:s.animationDuration,direction:s.animationDirection,stroke:s.borderTopWidth,color:s.borderTopColor}});assert.deepEqual(a,{duration:'0.45s',direction:'reverse',stroke:'3px',color:'rgb(255, 255, 255)'});await p.evaluate(()=>{document.documentElement.setAttribute('data-cp-rt-loader-custom','#123456');document.documentElement.style.setProperty('--cp-loader-custom','#123456')});assert.equal(await p.locator('#ring').evaluate(e=>getComputedStyle(e,'::before').borderTopColor),'rgb(18, 52, 86)');await p.evaluate(()=>{document.documentElement.removeAttribute('data-cp-rt-loader-custom');document.documentElement.style.removeProperty('--cp-loader-custom')});assert.equal(await p.locator('#ring').evaluate(e=>getComputedStyle(e,'::before').borderTopColor),'rgb(255, 255, 255)');for(const n of ['sparkle','orb'])assert.equal(await p.locator('#'+n).evaluate(e=>getComputedStyle(e,'::before').animationDuration),'0.45s',n+' follows speed');await p.emulateMedia({reducedMotion:'reduce'});for(const n of ['ring','dualring','pulse','sparkle','orb'])assert.equal(await p.locator('#'+n).evaluate(e=>getComputedStyle(e,'::before').animationName),'none',n+' stops for reduced motion');for(const n of ['bars','bounce','spokes','dotring','matrix','snake'])assert.equal(await p.locator('#'+n+' i').first().evaluate(e=>getComputedStyle(e).animationName),'none',n+' stops for reduced motion');console.log('PASS loader variants')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`);
    const result = await promisify(execFile)(process.execPath, [join(dir, "test.cjs"), join(dir, "style.css")], { timeout: 30000 });
    expect(result.stdout).toContain("PASS loader variants");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
