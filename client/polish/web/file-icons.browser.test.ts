import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { iconTheme } from "../../../server/file-icons";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("draws Material Icon Theme icons for files, closed and open folders and file tabs, and puts Paseo's back when stopped", { timeout: 60000 }, async () => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  // The daemon's real answers, so the page shows the theme's own SVGs.
  const entries = [["package.json", "file"], ["app.test.ts", "file"], ["main.py", "file"], ["src", "folder"], ["src", "folder-open"], ["docs", "folder"], ["docs", "folder-open"], ["notes.md", "file"]] as const;
  const answer = await iconTheme(entries.map(([name, kind]) => ({ name, kind })));
  const byKey = Object.fromEntries(entries.map(([name, kind], index) => [`${kind}\t${name}`, answer.icons[index] === null ? null : answer.svgs[answer.icons[index]!]]));
  const entry = `import{installFileIcons}from'${root}/client/polish/web/file-icons';
const byKey=${JSON.stringify(byKey)};window.asked=[];
window.stop=installFileIcons({rpc:async(contract,input)=>{window.asked.push(...input.entries.map(e=>e.kind+' '+e.name));const svgs=[];const icons=input.entries.map(e=>{const svg=byKey[e.kind+'\\t'+e.name.toLowerCase()];if(!svg)return null;svgs.push(svg);return svgs.length-1});return{svgs,icons}}});`;
  const bundle = await build({ stdin: { contents: entry, loader: "ts", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "rn", setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: "rn", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "plugin", namespace: "fixture" }));
    b.onResolve({ filter: /^react$/ }, () => ({ path: require.resolve("react", { paths: [runtime] }) }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "rn" ? "export const Platform={OS:'web'};" : "export const defineRpc=d=>d;", loader: "js" }));
  } }] });
  // Rows as Paseo's TreeRowItem draws them: [icon box][name], the name tagged <row>-name. A folder's box holds a chevron in a box that turns.
  const chevron = '<div class="turn" style="width:16px;height:16px"><svg viewBox="0 0 24 24" width="16" height="16"><path d="m9 18 6-6-6-6"/></svg></div>';
  const file = '<svg viewBox="0 0 16 16" width="16" height="16"><path fill="#999" d="m8.668 6h3.6641"/></svg>';
  const row = (index: number, name: string, icon: string, open = false) => `<div data-testid="file-explorer-row-${index}"><div style="display:flex"><div class="box" style="width:16px;height:16px">${open ? icon.replace('class="turn" style="', 'class="turn" style="transform:rotate(90deg);') : icon}</div><div data-testid="file-explorer-row-${index}-name">${name}</div></div></div>`;
  const page = `<div id="files">${row(0, "src", chevron, true)}${row(1, "docs", chevron)}${row(2, "package.json", file)}${row(3, "app.test.ts", file)}${row(4, "main.py", file)}</div>
<div data-testid="workspace-tab-file_/Users/me/notes.md"><span><svg viewBox="0 0 16 16"><path d="M0 0"/></svg></span><span>notes.md</span></div>`;
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setContent(${JSON.stringify(page)});await p.addScriptTag({content:fs.readFileSync(0,'utf8')});
await p.waitForFunction(()=>document.querySelectorAll('[data-morphise-file-icon]').length===6,null,{timeout:5000});
const shown=await p.evaluate(()=>[...document.querySelectorAll('[data-morphise-file-icon]')].map(el=>({key:el.getAttribute('data-morphise-file-icon'),svg:el.querySelector('svg')!==null,size:el.getBoundingClientRect().width,colours:new Set([...el.querySelectorAll('[fill]')].map(n=>n.getAttribute('fill'))).size})));
assert.deepEqual(shown.map(s=>s.key),['folder-open:src','folder:docs','file:package.json','file:app.test.ts','file:main.py','file:notes.md'],'each row and the tab get the icon for their name and state');
for(const s of shown){assert.ok(s.svg,'an SVG is drawn');assert.equal(s.size,16,'16px, the size of Paseo\\'s');}
const svgs=await p.evaluate(()=>[...document.querySelectorAll('[data-morphise-file-icon]')].map(el=>el.innerHTML));assert.equal(new Set(svgs).size,6,'every name and state has its own icon (an open folder differs from a closed one)');
assert.equal(await p.evaluate(()=>[...document.querySelectorAll('.box')].filter(b=>getComputedStyle(b).visibility==='hidden').length),5,'Paseo\\'s own icons are hidden, not removed');
assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('[data-testid$="-name"]')].map(n=>n.textContent)),['src','docs','package.json','app.test.ts','main.py'],'names untouched');
const asked=await p.evaluate(()=>window.asked.length);await p.evaluate(()=>{const r=document.querySelector('[data-testid="file-explorer-row-2"]');r.parentElement.appendChild(r.cloneNode(true))});await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>window.asked.length),asked,'a name already known is not asked again');
await p.evaluate(()=>{document.querySelector('[data-testid="file-explorer-row-1"] .turn').style.transform='rotate(90deg)'});await p.waitForFunction(()=>document.querySelector('[data-testid="file-explorer-row-1"] [data-morphise-file-icon]').getAttribute('data-morphise-file-icon')==='folder-open:docs',null,{timeout:3000});assert.equal(await p.evaluate(()=>window.asked.length),asked,'opening a folder needs no new request');
await p.evaluate(()=>window.stop());assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-morphise-file-icon]').length),0);assert.equal(await p.evaluate(()=>[...document.querySelectorAll('.box')].filter(b=>getComputedStyle(b).visibility==='hidden').length),0,'stopping puts Paseo\\'s icons back');
assert.deepEqual(errors,[]);console.log('PASS file icons')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain("PASS file icons");
});
