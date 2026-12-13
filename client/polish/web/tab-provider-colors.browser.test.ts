import { execFile } from "node:child_process";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { providerIconColor } from "../../provider-icons";

// Supply an existing Playwright installation explicitly; this optional test installs nothing.
const enabled = process.env.MORPHISE_BROWSER_TESTS === "1" && !!process.env.PLAYWRIGHT_MODULE;

it.skipIf(!enabled)("colours a rendered agent tab's provider icon and keeps the status dot and other tabs as Paseo drew them", { timeout: 30000 }, async () => {
  // Paseo's tab as its source renders it on web: the tab, its handle, the icon slot, the status wrapper holding the
  // provider SVG and a separate status dot, then the label. A built-in icon (ClaudeIcon) gets the theme colour as its
  // fill attribute; a provider's own snapshot icon (SvgIcon) gets it as a color attribute over paths filled with currentColor.
  const path = '<path d="M0 0h12v12H0z"/>';
  const builtin = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#888888" fill-rule="evenodd">${path}</svg>`;
  const snapshot = `<svg width="14" height="14" viewBox="0 0 24 24" color="#888888">${path.replace("<path ", '<path fill="currentColor" ')}</svg>`;
  const tab = (id: string, svg: string) => `<div data-testid="workspace-tab-${id}" role="button" style="color:#888;display:flex;gap:6px"><div><div style="position:relative">${svg}<span class="dot" style="position:absolute;width:6px;height:6px;background:#3fb950"></span></div></div><span>label</span></div>`;
  const html = `<div data-testid="workspace-tabs-row">${tab("agent_a1", builtin)}${tab("agent_a2", builtin)}${tab("terminal_t1", builtin)}${tab("agent_a3", snapshot)}</div>`;
  const entry = `import { paintTabs, clearTabColors } from ${JSON.stringify(`${__dirname}/tab-provider-colors`)};
document.body.innerHTML = ${JSON.stringify(html)};
const read = () => Array.from(document.querySelectorAll('[data-testid^="workspace-tab-"]')).map((t) => ({ id: t.getAttribute("data-testid"), icon: getComputedStyle(t.querySelector("svg")).color, path: getComputedStyle(t.querySelector("svg path")).fill, dot: getComputedStyle(t.querySelector(".dot")).backgroundColor }));
paintTabs(document, (id) => ({ a1: "claude", a2: "something-custom", a3: "codex" })[id]);
const painted = read();
clearTabColors(document);
window.result = { painted, cleared: read() };`;
  const bundle = await build({ stdin: { contents: entry, loader: "ts", resolveDir: __dirname }, bundle: true, write: false, format: "iife", platform: "browser", plugins: [{ name: "rn", setup(b) { b.onResolve({ filter: /^(react-native|@getpaseo\/plugin\/client)$/ }, () => ({ path: "stub", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const Platform = { OS: 'web' }; export {};", loader: "js" })); } }] });
  const runner = `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<body></body>');await p.addScriptTag({content:fs.readFileSync(0,'utf8')});console.log(JSON.stringify(await p.evaluate(()=>window.result)))}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 20000 }, (error, out, err) => (error ? reject(new Error(out + err)) : done(out)));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  const { painted, cleared } = JSON.parse(output.trim());
  const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
  const claudeColor = rgb(providerIconColor("claude", ""));
  const grey = "rgb(136, 136, 136)";
  // What the reader sees is the path's fill.
  expect(painted[0]).toMatchObject({ id: "workspace-tab-agent_a1", path: claudeColor, dot: "rgb(63, 185, 80)" });
  expect(painted[1].path).toBe(grey);
  expect(painted[2].path).toBe(grey);
  // Codex's logo is monochrome: it takes the theme's text colour (white here, with no theme variable set), not a tint.
  expect(painted[3]).toMatchObject({ id: "workspace-tab-agent_a3", path: "rgb(255, 255, 255)" });
  expect(cleared.map((tab: { path: string }) => tab.path)).toEqual([grey, grey, grey, grey]);
});
