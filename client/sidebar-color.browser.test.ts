import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("paints the selected sidebar theme without restyling and restores it on theme change or stop", { timeout: 60000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-sidebar-color-")), root = resolve(__dirname, "..");
  try {
    const bundle = await build({ stdin: { contents: `import{paintSidebar}from'${root}/client/polish/web/sidebar';import{selectedSidebarColor}from'${root}/shared/polish/sidebar-color';import{THEME_CATALOG_ID}from'${root}/shared/polish/theme';let color='#000000',selected=THEME_CATALOG_ID,repaint;window.setSidebar=(next,on=true)=>{color=next;selected=on?THEME_CATALOG_ID:'other';repaint()};window.stop=paintSidebar(()=>selectedSidebarColor({sidebar:color},selected),f=>(repaint=f,()=>{}));`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "native", setup(b) { b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" })); b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const Platform={OS:'web'}" })); } }] });
    await writeFile(join(dir, "app.js"), bundle.outputFiles[0]!.text);
    await writeFile(join(dir, "run.cjs"), `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const fs=require('node:fs');const http=require('node:http');const assert=require('node:assert/strict');(async()=>{const s=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><html class="pluginDark"><style>:root.pluginDark{--colors-surface-sidebar:#181818}#sidebar{background:var(--colors-surface-sidebar)}</style><div id="sidebar">Sidebar</div><script src="/app.js"></script>'));await new Promise(r=>s.listen(0,r));const b=await chromium.launch();try{const p=await b.newPage();await p.goto('http://127.0.0.1:'+s.address().port);const color=()=>p.locator('#sidebar').evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(await color(),'rgb(0, 0, 0)','explicit black applies on initial paint without restyle');await p.evaluate(()=>window.setSidebar('#203040'));assert.equal(await color(),'rgb(32, 48, 64)','theme edit updates sidebar');await p.evaluate(()=>window.setSidebar('#000000',false));assert.equal(await color(),'rgb(24, 24, 24)','other theme restores host colour');await p.evaluate(()=>window.setSidebar('#000000'));await p.evaluate(()=>window.stop());assert.equal(await color(),'rgb(24, 24, 24)','stopping restores host colour');console.log('PASS sidebar colour')}finally{await b.close();s.closeAllConnections();await new Promise(r=>s.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});`);
    const result = await promisify(execFile)(process.execPath, [join(dir, "run.cjs"), join(dir, "app.js")], { timeout: 30000 });
    expect(result.stdout).toContain("PASS sidebar colour");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
