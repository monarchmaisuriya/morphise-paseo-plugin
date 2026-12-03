import { execFile } from "node:child_process";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("copies a selected table image through its live menu without copying HTML", { timeout: 30000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!;
  const bundle = await build({ stdin: { contents: `import{watchTables}from'${__dirname}/tables';import{setPrefs}from'${__dirname}/../prefs';import{polishPrefs}from'${__dirname}/../../../shared/polish/prefs';setPrefs(polishPrefs({polish:{tableCopy:true}}));window.stopTables=watchTables({composers:()=>[]});`, loader: "ts", resolveDir: __dirname }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^react$/ }, () => ({ path: require.resolve("react", { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "native" ? 'export const Platform={OS:"web"};' : 'export const copyText=async text=>{window.copiedText=text};' }));
  } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();p.setDefaultTimeout(4000);await p.setContent('<div data-testid="assistant-message"><table><thead><tr><th>Name</th><th>Count</th></tr></thead><tbody><tr><td id="cell">River</td><td>42</td></tr></tbody></table></div>');await p.evaluate(()=>{window.ClipboardItem=class{constructor(data){this.data=data}};Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{const blob=await items[0].data['image/png'];window.copiedImage={type:blob.type,size:blob.size}}},configurable:true})});await p.addScriptTag({content:fs.readFileSync(0,'utf8')});await p.locator('#cell').dblclick();await p.getByRole('button',{name:'Copy image',exact:true}).click();await p.waitForFunction(()=>!!window.copiedImage);assert.equal(await p.evaluate(()=>window.copiedImage.type),'image/png');assert.ok(await p.evaluate(()=>window.copiedImage.size>50));assert.equal(await p.evaluate(()=>window.copiedText),undefined);await p.evaluate(()=>window.stopTables());assert.equal(await p.getByRole('button',{name:'Copy image',exact:true}).count(),0);console.log('PASS live table image menu')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((resolve, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : resolve(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS live table image menu");
});
