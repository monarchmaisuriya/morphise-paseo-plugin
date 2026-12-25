import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Paseo 0.21.1's docked sidebar (left-sidebar.tsx): the chrome row with Search and New workspace at its right end, the nav
// scroll with plugin header rows, the view slot, then the footer: the footer items the user keeps on in Settings > Sidebar >
// Footer (SidebarFooterRows: one view of items, then a hairline spacer) above the icon line.
const row = (id: string, label: string) => `<div class="outer"><div class="row" style="position:relative;display:flex;align-items:center;min-height:36px"><button role="button" data-testid="${id}" aria-label="${label}" style="position:absolute;inset:0;border:0;background:transparent" onclick="window.pressed='${id}'"></button><div class="face" style="pointer-events:none;position:relative;display:flex;gap:8px;padding:0 8px"><div style="display:contents"><svg width="16" height="16"><rect width="16" height="16"/></svg></div><div class="label">${label}</div></div></div></div>`;
const icon = (id: string, label: string) => `<div role="button" tabindex="0" data-testid="${id}" aria-label="${label}" style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center" onclick="window.pressed='${id}'"><svg width="16" height="16"><circle cx="8" cy="8" r="6" fill="none" stroke="#aaa"/></svg></div>`;
const footerItems = (order: string[]) => order.map((id) => id === "usage" ? `<div id="usage-item" style="padding:0 8px"><button role="button" data-testid="sidebar-usage" aria-label="Usage, Claude 12%" style="width:100%;height:32px" onclick="window.pressed='sidebar-usage'"><span id="usage-text">Claude 12% · Codex 40%</span></button></div>` : id === "status" ? `<div id="status-item"><div id="status-bar" style="height:28px">status bar</div></div>` : id === "empty" ? `<div id="empty-item"></div>` : id.startsWith("btn:") ? `<div class="btn-item"><div data-morphise-rail-button="${id.slice(4)}" style="height:0"></div></div>` : `<div id="${id}-item">${row(`plugin-sidebar-footer-${id}`, id)}</div>`).join("");
const sidebar = (order: string[]) => `<div id="host" style="width:360px;height:640px;display:flex"><div id="border" style="flex:1;display:flex;flex-direction:column;position:relative"><div id="drag" style="position:relative"><div id="chrome" style="height:40px;display:flex;align-items:center;padding:0 8px"><div style="flex:1"></div><div id="top-actions" style="position:relative;display:flex;gap:2px">${icon("sidebar-search", "Search")}${icon("sidebar-global-new-workspace", "New workspace")}</div></div></div><div data-testid="sidebar-nav-scroll" style="flex-grow:0;flex-shrink:1;max-height:50%;overflow:auto"><div id="navgroup" style="display:flex;flex-direction:column;gap:2px">${row("plugin-sidebar-morphise-search", "Search")}${row("plugin-sidebar-morphise-schedules", "Schedules")}${row("plugin-sidebar-morphise-quick-chat", "Quick Chat")}</div></div><div data-testid="sidebar-nav-separator"></div><div id="view" style="flex:1;min-height:0">workspace list</div><div data-testid="sidebar-footer" style="border-top:1px solid #444"><div id="footer-rows" style="padding:6px 8px;display:flex;flex-direction:column;gap:2px">${footerItems(order)}</div><div id="footer-spacer" style="height:1px"></div><div data-testid="sidebar-footer-bottom-line" style="display:flex;align-items:center;min-height:44px;padding:6px 8px">${icon("sidebar-add-project", "Add project")}${order.includes("usage") ? "" : icon("sidebar-usage-icon", "Usage")}${icon("sidebar-hosts-trigger", "Hosts")}${icon("sidebar-schedules", "Schedules")}<div style="flex:1"></div>${icon("sidebar-help", "Help")}${icon("sidebar-settings", "Settings")}</div></div><div data-testid="left-sidebar-resize-handle" style="position:absolute;right:0;top:0;bottom:0;width:4px"></div></div></div>`;

const runner = (pages: Record<string, string>) => `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
const pages=${JSON.stringify(pages)};
const html=k=>'<!doctype html><style>:root{--colors-foreground:#eee;--colors-foreground-muted:#aaa;--colors-border:#444;--colors-surface2:#252525}body{background:#141414;color:#eee;font:14px system-ui;margin:0}</style><div id="slot">'+pages[k]+'</div><script src="/app.js"></script>';
(async()=>{const server=http.createServer((req,res)=>res.end(req.url==='/app.js'?fs.readFileSync(process.argv[2]):html(req.url.slice(1)||'main')));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage({viewport:{width:800,height:700}});const errors=[];p.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port+'/';
await p.goto(base+'main');await p.evaluate(()=>window.rail(true));await p.waitForFunction(()=>document.querySelector('[data-morphise-rail="footer-item"]'));await p.waitForTimeout(150);
const top=async id=>(await p.getByTestId(id).locator('xpath=..').boundingBox());
assert.equal(await p.getByTestId('sidebar-search').isVisible(),false,'Search leaves the top row while the rail shows');
assert.equal(await p.getByTestId('sidebar-global-new-workspace').isVisible(),false,'New workspace leaves the top row while the rail shows');
const usage=await p.getByTestId('sidebar-usage').boundingBox(),tags=await top('plugin-sidebar-footer-tags'),add=await p.getByTestId('sidebar-add-project').boundingBox();
for(const [name,box] of [['usage',usage],['tags',tags]]){assert.ok(box.x>=0&&box.x+box.width<=52,name+' footer item sits in the rail column: '+JSON.stringify(box));assert.ok(box.width<=40,name+' is an icon button')}
assert.ok(usage.y<tags.y,'footer items keep the Settings > Sidebar > Footer order (Usage above Tags)');
assert.ok(tags.y+tags.height<=add.y,'footer items stack above the footer icon line: '+JSON.stringify({usage,tags,add}));
assert.equal(Math.round(Math.abs((usage.x+usage.width/2)-(add.x+add.width/2))),0,'footer items centre on the footer icon column');
assert.ok((await p.locator('#usage-text').boundingBox()).width<=1,'the usage summary is visually hidden in the rail');
for(const [fill,gap] of [['bordered',8],['empty',4],['minimal',2]]){await p.evaluate(f=>window.rail(true,f),fill);await p.waitForTimeout(150);const u=await p.getByTestId('sidebar-usage').boundingBox(),t=await top('plugin-sidebar-footer-tags');assert.equal(Math.round(t.y-(u.y+u.height)),gap,fill+' footer buttons sit as far apart as the header buttons: '+JSON.stringify({u,t}));const n=await p.getByTestId('sidebar-nav-scroll').boundingBox();assert.equal(Math.round(u.y-(n.y+n.height)),gap,fill+': the nav column ends one gap above the footer items: '+JSON.stringify({n,u}))}
assert.ok(await p.getByTestId('sidebar-usage').evaluate(e=>getComputedStyle(e,'::before').content!=='none'),'Usage draws its gauge icon in the rail');
assert.equal(await p.locator('#footer-spacer').isVisible(),false,'the hairline spacer goes with the moved items');
await p.getByTestId('sidebar-usage').click();assert.equal(await p.evaluate(()=>window.pressed),'sidebar-usage','a footer icon still runs its own action');
await p.getByTestId('plugin-sidebar-footer-tags').click();assert.equal(await p.evaluate(()=>window.pressed),'plugin-sidebar-footer-tags');
await p.getByTestId('sidebar-settings').click();assert.equal(await p.evaluate(()=>window.pressed),'sidebar-settings','footer icon line stays pressable');
await p.getByTestId('plugin-sidebar-morphise-search').click();assert.equal(await p.evaluate(()=>window.pressed),'sidebar-search','the rail Search row opens Paseo search');
assert.equal(await p.getByTestId('sidebar-schedules').isVisible(),false,'Schedules leaves the rail footer');const sched=await p.getByTestId('plugin-sidebar-morphise-schedules').locator('xpath=..').boundingBox();assert.ok(sched.x<52&&sched.y<200,'Schedules sits in the rail header: '+JSON.stringify(sched));
await p.getByTestId('plugin-sidebar-morphise-schedules').click();assert.equal(await p.evaluate(()=>window.pressed),'sidebar-schedules','the rail Schedules row opens Paseo Schedules');
await p.goto(base+'reordered');await p.evaluate(()=>window.rail(true));await p.waitForFunction(()=>document.querySelectorAll('[data-morphise-rail="footer-item"]').length===2);await p.waitForTimeout(150);
const u2=await p.getByTestId('sidebar-usage').boundingBox(),t2=await top('plugin-sidebar-footer-tags');assert.ok(t2.y<u2.y,'a reordered footer list reorders the rail (Tags above Usage)');
const status=await p.locator('#status-bar').boundingBox();assert.ok(status.x>=50&&status.width>200,'an item that is not a row (status bar) stays under the list: '+JSON.stringify(status));
assert.equal(await p.locator('#footer-spacer').isVisible(),true,'the spacer stays while an item remains under the list');
await p.goto(base+'none');await p.evaluate(()=>window.rail(true));await p.waitForFunction(()=>document.querySelector('[data-morphise-rail="box"]'));await p.waitForTimeout(150);
assert.equal(await p.locator('[data-morphise-rail="footer-item"]').count(),0,'with every footer item off, the rail has no footer items');assert.equal(await p.getByTestId('sidebar-usage-icon').isVisible(),false,'with Usage off in Settings > Sidebar > Footer, the rail shows no usage icon');
await p.evaluate(()=>window.rail(false));await p.waitForFunction(()=>!document.querySelector('[data-morphise-rail]'));
assert.equal(await p.getByTestId('sidebar-search').isVisible(),true,'rail off restores the top-row Search');
await p.goto(base+'main');await p.evaluate(()=>window.rail(true));await p.waitForFunction(()=>document.querySelector('[data-morphise-rail="footer-item"]'));await p.evaluate(()=>window.rail(false));await p.waitForFunction(()=>!document.querySelector('[data-morphise-rail]'));
assert.ok((await p.getByTestId('sidebar-usage').boundingBox()).width>200,'rail off restores the full-width usage row');
await p.goto(base+'buttons');await p.evaluate(()=>{window.listButtons(true);window.rail(true)});await p.waitForFunction(()=>document.querySelectorAll('[data-morphise-rail="footer-button"]').length===2);await p.waitForTimeout(150);
const vis=id=>p.getByTestId(id).isVisible();
assert.equal(await vis('sidebar-hosts-trigger'),false,'a footer button turned off in Settings > Sidebar > Footer leaves the rail');assert.equal(await vis('sidebar-help'),false,'Help turned off leaves the rail');
const bs=await p.getByTestId('sidebar-settings').boundingBox(),bu=await p.getByTestId('sidebar-usage').boundingBox(),ba=await p.getByTestId('sidebar-add-project').boundingBox();
assert.ok(bs.y<bu.y&&bu.y<ba.y,'footer buttons and items follow one order (Settings, Usage, Add project): '+JSON.stringify({bs,bu,ba}));
assert.equal(await vis('sidebar-schedules'),false,'Schedules never shows in the rail footer');
for(const [n,b] of [['settings',bs],['add',ba]])assert.ok(b.x>=0&&b.x+b.width<=52,n+' sits in the rail column');
assert.equal(Math.round(bs.x+bs.width/2),Math.round(bu.x+bu.width/2),'buttons and items share one centred column');
for(const [fill,past] of [['bordered',0],['minimal',(26-18)/2]]){await p.evaluate(f=>window.rail(true,f),fill);await p.waitForTimeout(150);const b=await p.getByTestId('sidebar-add-project').boundingBox(),f=await p.getByTestId('sidebar-footer').boundingBox();assert.equal(f.y+f.height-b.y-b.height+past,10,fill+': what shows of the last button ends where the last card does, 10px above the foot: '+JSON.stringify({b,f}))}
await p.getByTestId('sidebar-settings').click();assert.equal(await p.evaluate(()=>window.pressed),'sidebar-settings','a placed footer button runs its own action');
await p.evaluate(()=>window.rail(false));await p.waitForFunction(()=>!document.querySelector('[data-morphise-rail]'));assert.equal(await vis('sidebar-hosts-trigger'),true,'rail off restores every footer button');
await p.goto(base+'buttonsOnly');await p.evaluate(()=>{window.listButtons(true);window.rail(true)});await p.waitForFunction(()=>document.querySelector('[data-morphise-rail="footer-button"]'));await p.waitForTimeout(150);
assert.equal(await vis('sidebar-settings'),true,'with Usage off, the footer buttons listed in Settings > Sidebar > Footer still show');assert.equal(await vis('sidebar-add-project'),true,'Add project shows with Usage off');assert.equal(await vis('sidebar-hosts-trigger'),false,'unlisted buttons stay hidden with Usage off');
assert.deepEqual(errors,[]);console.log('PASS rail footer')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("puts the Settings > Sidebar footer items in the app rail in their order, and moves Search into the rail", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "morphise-rail-footer-")), root = resolve(__dirname, "..");
  try {
    const result = await build({ stdin: { contents: `import{installSidebarRail,openSearch,openSchedules,listRailFooterButtons}from'${root}/client/polish/web/sidebar-rail';window.listButtons=listRailFooterButtons;import{setPrefs}from'${root}/client/polish/prefs';import{polishPrefs}from'${root}/shared/polish/prefs';window.rail=(on,fill)=>setPrefs({...polishPrefs(undefined),sidebarRail:false,sidebarRailWidth:52,sidebarRailFill:'empty',sidebarRailStyle:'line',sidebarRailIconSize:18,sidebarRailIconWeight:2.25,sidebarNavigation:true,sidebarNavigationAlignment:'left',sidebarNavigationFill:'empty',sidebarToolbarFill:'empty',sidebarNavigationLayout:'stacked',sidebarNavigationTileHeight:48,headerDivider:true,headerButtons:true,headerHidden:[],headerButtonsTop:2,...{sidebarRail:on,...(fill?{sidebarRailFill:fill}:{})}});window.rail(false);installSidebarRail();document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-testid="plugin-sidebar-morphise-search"]'))openSearch();if(e.target.closest&&e.target.closest('[data-testid="plugin-sidebar-morphise-schedules"]'))openSchedules()});`, resolveDir: root, loader: "ts" }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const Platform={OS:'web'};`, loader: "ts" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    await writeFile(join(temp, "run.cjs"), runner({ main: sidebar(["usage", "tags", "empty"]), reordered: sidebar(["tags", "usage", "status"]), none: sidebar([]), buttons: sidebar(["btn:sidebar-settings", "usage", "btn:sidebar-add-project"]), buttonsOnly: sidebar(["btn:sidebar-settings", "btn:sidebar-add-project"]) }));
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS rail footer");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
