import { execFile } from "node:child_process";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo 0.21.1's composer track pill (composer/tracks.tsx): a segment holding a ringMark box with StatusWaitingRing (or
// StatusRing) inside, then the label. The busy ring takes the working indicator's loader and stays in the muted text colour.
const PILL = `<div data-testid="background-work-segment-0" style="display:flex;align-items:center;gap:8px"><div id="mark" style="margin:-1px"><div data-testid="status-waiting-ring" style="width:14px;height:14px;border-radius:50%"><svg id="paseo-ring" width="12" height="12"><circle cx="6" cy="6" r="5" stroke="#5caaf6" fill="none"/></svg></div></div><div>1 background task</div></div>`;
const DOT_PILL = `<div data-testid="subagents-segment-0" style="display:flex"><div id="dot" style="width:6px;height:6px;border-radius:3px;background:#e5484d"></div><div>1 failed</div></div>`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws a track pill's busy ring as the chosen loader (the saved dot ring as the arc), in the muted text colour", { timeout: 40000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!;
  const bundle = await build({ stdin: { contents: `import{installLoaders}from'${__dirname}/loaders';import{setPrefs}from'${__dirname}/../prefs';import{polishPrefs}from'${__dirname}/../../../shared/polish/prefs';setPrefs(polishPrefs({polish:{loader:'dotring',loaderColor:'accent'}}));window.stopLoader=installLoaders();`, loader: "ts", resolveDir: __dirname }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^react$/ }, () => ({ path: require.resolve("react", { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'};", loader: "js" }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),fs=require('node:fs'),assert=require('node:assert/strict');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(4000);p.on('pageerror',e=>console.error('PAGEERROR',e.message));
await p.setContent(${JSON.stringify(`<style>:root{--colors-foreground-muted:rgb(161, 161, 161);--colors-accent:rgb(81, 205, 153)}body{background:#141414}</style>${PILL}${DOT_PILL}`)});
await p.addScriptTag({content:fs.readFileSync(0,'utf8')});await p.locator('#mark > [data-cp-loader]').waitFor();
const g=await p.evaluate(()=>{const o=document.querySelector('#mark > [data-cp-loader]');const a=getComputedStyle(o,'::before');return{ring:getComputedStyle(document.querySelector('[data-testid="status-waiting-ring"]')).visibility,shown:getComputedStyle(o).display,colour:getComputedStyle(o).color,dots:[...o.children].filter(i=>getComputedStyle(i).display!=='none').length,anim:a.animationName,arcTop:a.borderTopColor,arcRight:a.borderRightColor,radius:a.borderRadius}});
assert.equal(g.ring,'hidden','Paseo\\u2019s waiting ring is hidden');assert.equal(g.shown,'block','the loader shows in its place');assert.equal(g.dots,0,'the saved dot ring now draws as the arc, with no dots');assert.equal(g.anim,'cp-spin','turning');assert.equal(g.radius,'50%','a ring');assert.equal(g.arcTop,'rgb(161, 161, 161)','one bright quarter');assert.notEqual(g.arcRight,g.arcTop,'over a faint full ring');
assert.equal(g.colour,'rgb(161, 161, 161)','monochrome: the muted text colour, not the accent loader colour');
assert.equal(await p.locator('#dot > [data-cp-loader]').count(),0,'a plain status dot is left alone');
await p.evaluate(()=>window.stopLoader());assert.equal(await p.locator('#mark > [data-cp-loader]').count(),0);assert.equal(await p.locator('#mark').getAttribute('data-cp-part'),null);
console.log('PASS track loader')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 30000 }, (error, out, err) => (error ? reject(new Error(out + err)) : done(out)));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain("PASS track loader");
});
