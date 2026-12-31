import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { PROVIDER_STACK_CHATS } from "../shared/status-dot";
// The SDK's own query module, which useAgents runs.
import { createCollectionQuery } from "../node_modules/@getpaseo/plugin/dist/client/query.js";

// The provider list under a workspace's source tile comes from Paseo's own collection query: one group per top-level chat,
// titled with its provider, ordered by last activity; the row shows the first three.
it("lists one provider per chat, most recently active first, sub-agents left out", () => {
  const query = createCollectionQuery<{ hostId: string; ref: string; provider: string; lastActivityAt: string; parentAgentId: string | null }>();
  const chats = [
    { hostId: "h", ref: "a", provider: "claude", lastActivityAt: "2026-12-13T10:00:00Z", parentAgentId: null },
    { hostId: "h", ref: "b", provider: "codex", lastActivityAt: "2026-12-13T12:00:00Z", parentAgentId: null },
    { hostId: "h", ref: "c", provider: "claude", lastActivityAt: "2026-12-13T11:00:00Z", parentAgentId: null },
    { hostId: "h", ref: "d", provider: "opencode", lastActivityAt: "2026-12-13T13:00:00Z", parentAgentId: "a" },
  ];
  const groups = query(chats, { where: (chat: { parentAgentId: string | null }) => chat.parentAgentId === null, orderBy: ["lastActivityAt", "desc"], groupBy: (chat: { ref: string; provider: string }) => ({ key: chat.ref, title: chat.provider }) }) as readonly { title: string }[];
  expect(groups.slice(0, PROVIDER_STACK_CHATS).map((group) => group.title)).toEqual(["codex", "claude", "claude"]);
});

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE)("stacks one very small provider icon per chat, overlapping, the latest three; three stack with a round notch", { timeout: 60000 }, async () => {
  const runtime = process.env.MORPHISE_UI_RUNTIME!, temp = await mkdtemp(join(tmpdir(), "morphise-provider-stack-")), root = resolve(__dirname, "..");
  try {
    const entry = `import React from'react';import{createRoot}from'react-dom/client';import{View}from'react-native';import{ProviderStack}from'${root}/client/provider-stack';
const colors=({surface0:'#141414',surface1:'#222',surface2:'#333',foreground:'#eee',foregroundMuted:'#888',border:'#444',accent:'#4c8dff',accentForeground:'#fff',statusSuccess:'#30a46c',statusWarning:'#e0b040',statusDanger:'#e5484d'});
createRoot(document.getElementById('root')).render(<View style={{padding:8,gap:8}}><ProviderStack providers={['claude']} hostId="h" colors={colors} testID="one"/><ProviderStack providers={['codex','claude']} hostId="h" colors={colors} testID="two"/><ProviderStack providers={['codex','claude','claude','pi','omp']} hostId="h" colors={colors} testID="six"/></View>);`;
    const result = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "runtime", setup(b) {
      b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (args) => ({ path: require.resolve(args.path, { paths: [runtime] }) }));
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
      b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
      b.onLoad({ filter: /^ui$/, namespace: "fixture" }, () => ({ contents: `import React from'react';export const ProviderIcon=({provider,size})=>React.createElement('span',{'data-provider':provider,style:{display:'inline-block',width:size,height:size}});`, loader: "tsx" }));
    } }] });
    await writeFile(join(temp, "app.js"), result.outputFiles[0]!.text);
    const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE);const assert=require('node:assert/strict');const fs=require('node:fs');const http=require('node:http');
(async()=>{const server=http.createServer((q,r)=>r.end(q.url==='/app.js'?fs.readFileSync(process.argv[2]):'<!doctype html><body style="background:#141414"><div id="root"></div><script src="/app.js"></script>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();try{const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForSelector('[data-testid="six"]');
const g=await p.evaluate(()=>Object.fromEntries(['one','two','six'].map(id=>{const icons=Array.from(document.querySelectorAll('[data-testid^="'+id+'-"]'));return[id,{label:document.querySelector('[data-testid="'+id+'"]').getAttribute('aria-label'),ids:icons.map(e=>e.getAttribute('data-testid').slice(id.length+1).replace(/^[0-9]+-/,'')),w:icons.map(e=>Math.round(e.getBoundingClientRect().width)),step:icons.length>1?Math.round(icons[1].getBoundingClientRect().left-icons[0].getBoundingClientRect().left):null}]})));
assert.equal(g.one.label,'Provider: claude');assert.deepEqual(g.two.ids,['codex','claude']);assert.equal(g.two.label,'Latest 2 chats: codex, claude');
assert.ok(g.two.w.every(w=>w===12),'very small icons '+JSON.stringify(g.two.w));assert.equal(g.two.step,8,'two provider glyphs visibly overlap');assert.equal(g.six.step,7,'three overlap more, by 5px');const masks=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-testid^="six-"]')).map(e=>getComputedStyle(e).maskImage||getComputedStyle(e).webkitMaskImage));assert.equal(masks[0],'none','the front icon is whole');assert.ok(masks.slice(1).every(m=>/radial-gradient/.test(m)),'each icon behind has a round notch where the one in front sits '+JSON.stringify(masks));assert.equal((await p.evaluate(()=>getComputedStyle(document.querySelector('[data-testid^="two-1-"]')).maskImage||getComputedStyle(document.querySelector('[data-testid^="two-1-"]')).webkitMaskImage)),'none','two icons keep the light overlap, no notch');
assert.deepEqual(g.six.ids,['codex','claude','claude'],'one per chat, the latest three');assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('[data-testid^="six-"]')).map(e=>getComputedStyle(e).backgroundColor)),['rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)'],'no disc behind the provider icons');
assert.deepEqual(errors,[]);console.log('PASS provider stack')}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
    await writeFile(join(temp, "run.cjs"), runner);
    const { stdout } = await promisify(execFile)(process.execPath, [join(temp, "run.cjs"), join(temp, "app.js")], { timeout: 45000, env: process.env });
    expect(stdout).toContain("PASS provider stack");
  } finally { await rm(temp, { recursive: true, force: true }); }
});
