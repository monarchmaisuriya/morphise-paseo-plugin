import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";

it.skipIf(!process.env.PLAYWRIGHT_MODULE)("keeps Copy and Run apart through copied, translated and confirmation states", async () => {
  const dir = await mkdtemp(join(tmpdir(), "morphise-code-controls-"));
  try {
    const source = await readFile(join(__dirname, "run-buttons.ts"), "utf8");
    const css = source.split("export const RUN_BUTTON_CSS = `")[1]!.split("`;", 1)[0]!.replaceAll("${RUN}", "data-morphise-run").replaceAll("${CODE_BLOCK}", '[data-paseo-markdown-tag="pre"]').replace("${PANEL_CSS}", "");
    await writeFile(join(dir, "style.css"), css);
    await writeFile(join(dir, "test.cjs"), `const{chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict'),fs=require('node:fs');(async()=>{const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<style>[data-paseo-markdown-tag="pre"]{position:relative;padding:16px;background:#222;color:white;width:320px;box-sizing:border-box}button{position:absolute;top:8px;right:8px;padding:4px;width:24px;height:24px}button[data-state="confirm"]{width:auto;height:auto}</style><div data-paseo-markdown-tag="pre"><code>echo synthetic</code><div data-paseo-markdown-ignore="true" style="position:absolute;top:4px;right:4px"><button role="button" aria-label="Copy code" style="position:relative;top:0;right:0;width:32px;height:32px">C</button></div><button data-morphise-run data-state="idle">R</button></div>');await p.addStyleTag({content:fs.readFileSync(process.argv[2],'utf8')});for(const label of ['Copy code','Copied','Code kopieren']){await p.locator('button:not([data-morphise-run])').evaluate((e,label)=>e.setAttribute('aria-label',label),label);const c=await p.locator('button:not([data-morphise-run])').boundingBox(),r=await p.locator('[data-morphise-run]').boundingBox();assert.ok(c.x+c.width+4<=r.x,'separate Copy/Run hit regions for '+label)}await p.locator('[data-morphise-run]').evaluate(e=>{e.dataset.state='confirm';e.textContent='Run anyway? It modifies files'});const c=await p.locator('button:not([data-morphise-run])').boundingBox(),r=await p.locator('[data-morphise-run]').boundingBox();assert.ok(c.y+c.height<=r.y,'confirmation must not cover Copy');console.log('PASS code controls')}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});`);
    const result = await promisify(execFile)(process.execPath, [join(dir, "test.cjs"), join(dir, "style.css")], { timeout: 30000 });
    expect(result.stdout).toContain("PASS code controls");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
