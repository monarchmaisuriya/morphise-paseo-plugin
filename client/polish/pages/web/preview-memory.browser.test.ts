import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("remembers only opted numeric choices and resets them, even across remounts", { timeout: 30000 }, async () => {
  const root = resolve(__dirname, "../../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `import React from 'react'; import {createRoot} from 'react-dom/client';
import {PreviewMemory,memoryScript} from './client/polish/pages/web/preview-memory';
import {previewChannel,previewScript} from './client/polish/pages/web/preview-channel';
const frame = document.querySelector('iframe');
const channel = previewChannel('sample',()=>frame.contentWindow);
window.addEventListener('message', e=>channel.receive(e.source,e.data));
createRoot(document.getElementById('host')).render(<PreviewMemory scope="sample" colors={{foreground:'#333',surface1:'#eee'}} channel={channel}/>);
frame.srcdoc='<script>'+previewScript('sample',[memoryScript])+'</script><input name="size" type="range" value="5"><select name="plan"><option>private</option><option>custom</option></select><input name="enabled" type="checkbox"><input name="text"><input name="password" type="password"><input type="checkbox"><output></output><script>document.onchange=()=>document.querySelector("output").textContent=document.querySelector("select").selectedIndex</script>';
`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
    b.onResolve({ filter: /^(react|react-dom|react-native)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path === "react-native" ? "react-native-web" : a.path, { paths: [runtime] }) }));
  } }] });
  const runner = `const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');
  (async()=>{
    const b=await chromium.launch();
    try {
      const p=await b.newPage();p.setDefaultTimeout(3500);
      const content=fs.readFileSync(0,'utf8');
      await p.route('https://example.test/**',r=>r.fulfill({contentType:'text/html',body:'<div id="host"></div><iframe sandbox="allow-scripts"></iframe>'}));
      const mount=async(source=content)=>{await p.goto('https://example.test/');await p.addScriptTag({content:source})};
      await mount();
      const f=p.frameLocator('iframe'),remember=p.getByRole('button',{name:'Remember choices'}),forget=p.getByRole('button',{name:'Forget choices'});
      await remember.waitFor();
      await f.locator('select').selectOption('custom');
      await f.locator('[name="text"]').fill('sensitive');
      await f.locator('[name=password]').fill('password');
      await f.locator('[name=enabled]').check();
      await f.locator('input:not([name])').check();
      assert.equal(await p.evaluate(()=>localStorage.length),0);
      await remember.click();await forget.waitFor();
      await f.locator('[name=size]').press('ArrowRight');
      await p.waitForFunction(()=>Object.values(localStorage).some(raw=>JSON.parse(raw)[0].values.slice(2).join()==='6,1,1'));
      assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/sensitive|private|custom|password/);
      await mount();
      await f.locator('output').getByText('1').waitFor();
      assert.equal(await f.locator('[name=size]').inputValue(),'6');
      assert.equal(await f.locator('[name=enabled]').isChecked(),true);
      assert.equal(await f.locator('input:not([name])').isChecked(),false);
      await forget.click();await remember.click();await forget.waitFor();
      assert.equal(await p.evaluate(()=>JSON.parse(Object.values(localStorage)[0])[0].values[2]),6,'saving again uses the restored slider');
      await mount(content.replace('<option>custom</option>', '<option>other</option>'));
      await remember.waitFor();
      assert.equal(await f.locator('select').inputValue(),'private','a revised list cannot inherit a selection by index');
      await mount();await forget.waitFor();
      await forget.click();await remember.waitFor();
      await mount();await remember.waitFor();
      assert.equal(await f.locator('select').inputValue(),'private');
      await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota')}});
      await remember.click();
      await p.getByText('Could not save choices. Try again.').waitFor();
      assert.equal(await forget.count(),0);
      console.log('PASS preview memory');
    } finally { await b.close() }
  })()`;
  const output = await new Promise<string>((resolve, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 25000 }, (error, out, err) => error ? reject(new Error(out + err)) : resolve(out)); child.stdin!.on("error", reject); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS preview memory");
});
