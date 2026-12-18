import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo hands a plugin popover a bare canvas (at most 420 wide and 440 tall, no padding, no scroll). The popover body
// must inset its content on every side and scroll when the content is taller than the popover.
it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("insets a popover's content and scrolls it within Paseo's popover height", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from'react';import{createRoot}from'react-dom/client';import{Text,View}from'react-native';import{PopoverBody,tokens}from'${root}/client/ui/kit';
const colors={surface0:'#141414',surface1:'#242424',surface2:'#333333',foreground:'#eeeeee',foregroundMuted:'#bbbbbb',border:'#666666',accent:'#88bbff',accentForeground:'#000',statusSuccess:'#6b8',statusWarning:'#ffcc66',statusDanger:'#ff8888'};
const t=tokens({appearance:'dark',colors},false);
const Surface=({id,rows})=><View testID={id} style={{maxWidth:420,maxHeight:440,overflow:'hidden'}}><PopoverBody t={t} width={420}>{Array.from({length:rows},(_,i)=><View key={i} testID={id+'-row'} style={{height:40}}><Text>Row {i}</Text></View>)}</PopoverBody></View>;
createRoot(document.getElementById('root')).render(<View style={{gap:20,alignItems:'flex-start'}}><Surface id="short" rows={2}/><Surface id="tall" rows={30}/></View>);`;
  const ui = `import React from'react';import{TextInput}from'react-native';export{TextInput};export const Icon=({name})=><span data-icon={name}/>;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin(\/client)?$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "ui" ? ui : "export const defineSettings=d=>d;export const defineRpc=d=>d;", loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent('<div id="root"></div>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.getByTestId('short-row').first().waitFor();
const box=id=>p.getByTestId(id).boundingBox(),first=id=>p.getByTestId(id+'-row').first().boundingBox();
const short=await box('short'),row=await first('short');
assert.equal(row.x-short.x,16,'content starts 16 from the left edge');assert.equal(row.y-short.y,16,'and 16 from the top');assert.equal(short.x+short.width-(row.x+row.width),16,'and ends 16 from the right edge');assert.equal(short.height,2*40+12+32,'a short popover is as tall as its content');
const tall=await box('tall');assert.equal(tall.height,440,'a tall popover stops at Paseo\\'s height');
const last=p.getByTestId('tall-row').last();await last.scrollIntoViewIfNeeded();const lastBox=await last.boundingBox();assert.ok(lastBox.y+lastBox.height<=tall.y+tall.height,'its last row scrolls into view');
assert.deepEqual(errors,[]);console.log('PASS popover body')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS popover body");
});
