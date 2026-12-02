import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("keeps tiles around empty Botwise anchors without accepting populated unknown slots", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-botwise-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installSidebarNavigation}from'${root}/client/polish/web/sidebar-navigation';import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';setPrefs(polishPrefs({polish:{sidebarNavigation:true,sidebarNavigationLayout:'tiles'}}));window.removeNavigation=installSidebarNavigation();`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};` }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner.replace("'empty registration takes no grid slot');", "'empty registration takes no grid slot');assert.equal(await page.locator('#slot').evaluate(e=>e.getBoundingClientRect().height),0,'nested empty registration has zero layout height');assert.equal(await page.locator('#slot').evaluate(e=>getComputedStyle(e).display),'none','no implicit grid item from nested wrappers');"));
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS Botwise anchors");
  } finally { await rm(temp, { recursive: true, force: true }); }
});

const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');
(async()=>{const browser=await chromium.launch();try{const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setContent('<div data-testid="sidebar-nav-scroll"><div id="nav"><div><div><button role="button" data-testid="sidebar-search">Search</button></div></div><div><div><button role="button" data-testid="sidebar-global-new-workspace">New</button></div></div><div id="slot" style="display:contents"><div data-testid="plugin-sidebar-botwise-chats"><div id="anchor"></div></div></div></div></div><div data-testid="sidebar-nav-separator"></div>');await page.addScriptTag({content:fs.readFileSync(process.argv[2],'utf8')});assert.equal(await page.locator('#nav').getAttribute('data-morphise-nav-layout'),'tiles','old Botwise empty registration keeps tiles');assert.equal(await page.locator('#slot').getAttribute('data-morphise-nav-slot'),null,'empty registration takes no grid slot');await page.evaluate(()=>{document.querySelector('#anchor').setAttribute('data-botwise-anchor','');document.querySelector('[data-testid="plugin-sidebar-botwise-chats"]').removeAttribute('data-testid');window.removeNavigation();});await page.addScriptTag({content:fs.readFileSync(process.argv[2],'utf8')});assert.equal(await page.locator('#nav').getAttribute('data-morphise-nav-layout'),'tiles','explicit empty anchor keeps tiles with an overridden installation ID');await page.evaluate(()=>{document.querySelector('#anchor').textContent='Unmanaged content';window.removeNavigation();});await page.addScriptTag({content:fs.readFileSync(process.argv[2],'utf8')});assert.equal(await page.locator('#nav').getAttribute('data-morphise-nav-layout'),null,'populated unknown slot is not silently accepted');assert.deepEqual(errors,[]);console.log('PASS Botwise anchors');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});`;
