import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE).each([
  { width: 1280, mode: "dark" },
  { width: 390, mode: "dark" },
  { width: 1280, mode: "light" },
  { width: 390, mode: "light" },
])("keeps pages and images in source order without crossing agents at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
  const root = resolve(__dirname, "../../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createDeliverableRows } from '${root}/client/polish/rows/deliverable-rows';
import { htmlRowData } from '${root}/client/polish/pages/html-rows';
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const answer = { type: 'assistant_message', text: 'Your finished deliverables are ready.', messageId: 'same-answer' };
const tool = (name, callId, input) => ({ type: 'tool_call', name, callId, status: 'completed', detail: { input, output: {} } });
const makeAgent = (label) => {
  const page = tool('mcp__morphise_pages__html_render', 'same-page-call', { title: label + ' page', html: '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;padding:16px;overflow-wrap:anywhere}button,input{max-width:100%}</style></head><body><h1>' + label + ' content</h1><input name="seats" type="range" min="1" max="100" value="5"><input aria-label="Page notes"><button>Local action</button></body></html>' });
  page.detail.output = { text: 'Page id: ' + 'a'.repeat(64) + ' Page resource policy: self-contained-v1' };
  return { status: 'running', workspaceId: 'shared', showAnswer: false,
    page: { ...htmlRowData(page), sourceCallId: page.callId },
    image: { type: 'assistant_message', messageId: 'same-image', text: '![' + label + ' output](' + image + ')' },
  };
};
window.fixture = { agents: { 'agent-a': makeAgent('Alpha'), 'agent-b': makeAgent('Beta') } };
const colors = ${JSON.stringify(mode === "dark" ? { surface0: "#141414", surface1: "#242424", surface2: "#333333", foreground: "#eeeeee", foregroundMuted: "#bbbbbb", border: "#666666", accent: "#88bbff", accentForeground: "#111111", statusSuccess: "#77cc99", statusWarning: "#ffcc66", statusDanger: "#ff8888" } : { surface0: "#ffffff", surface1: "#f5f5f5", surface2: "#eeeeee", foreground: "#111111", foregroundMuted: "#555555", border: "#cccccc", accent: "#2255aa", accentForeground: "#ffffff", statusSuccess: "#227744", statusWarning: "#996600", statusDanger: "#aa2222" })};
const composers = ({agentId}) => [{
  prompt: 'Existing draft',
  setPrompt: text => {window.fixture.draft={agentId,text}},
  focus: async () => {},
}];
const { Answer, PageSource } = createDeliverableRows({ composers, bookmarkPage: async () => {} });
const app = createRoot(document.getElementById('root'));
const props = agentId => ({ agentId, timestamp: new Date(0), host: { id: 'synthetic', label: 'Synthetic' }, theme: { colors }, layout: { compact: innerWidth < 600, platform: 'web' } });
window.render = () => app.render(<main style={{ background: colors.surface0, color: colors.foreground, padding: 12, minWidth: 0 }}>
  {Object.entries(window.fixture.agents).map(([agentId, agent]) => <section key={agentId} data-agent={agentId} data-status={agent.status} style={{ minWidth: 0 }}>
    <div data-source=""><PageSource {...props(agentId)} item={{ type: 'plugin', kind: 'polish-html', version: 1, data: agent.page }} /></div>
    <div data-image-source=""><Answer {...props(agentId)} item={{ type: 'plugin', kind: 'polish-answer', version: 1, data: agent.image }} /></div>
    <div data-answer="">{agent.showAnswer ? <Answer {...props(agentId)} item={{ type: 'plugin', kind: 'polish-answer', version: 1, data: { ...answer, streaming: agent.status === 'running' } }} /> : null}</div>
    <div data-followup="">{agent.showAnswer && agent.followup ? <Answer {...props(agentId)} item={{ type: 'plugin', kind: 'polish-answer', version: 1, data: agent.followup }} /> : null}</div>
  </section>)}
</main>);
window.render();`;
  const host = `import React from 'react';export { TextInput } from 'react-native';export const HtmlFrame = () => null;export const copyText = async () => {};export const useToast = () => ({ show: () => {}, error: () => {} });export const Markdown = ({children}) => <div data-prose="" style={{overflowWrap:'anywhere'}}>{children}</div>;export const Icon = ({size=14,color}) => <svg width={size} height={size}><circle cx="7" cy="7" r="5" stroke={color}/></svg>;`;
  const client = `export const usePaseo = () => { throw Error("Chat outputs must render without a second timeline subscription"); };export const useAgent = (agentId, select) => select(window.fixture.agents[agentId]);export const openExternalUrl = async () => {};const rpc = async () => { throw Error('Unexpected RPC: synthetic pages and data images need no server'); };export const useRpc = () => rpc;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `
const { chromium } = require(process.env.PLAYWRIGHT_MODULE), assert = require('node:assert/strict'), fs = require('node:fs');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: ${width}, height: 900 }, colorScheme: '${mode}' });
    page.setDefaultTimeout(5000);
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
    await page.route('https://chat.test/', route => route.fulfill({ contentType: 'text/html', body: '<style>body{margin:0}*{box-sizing:border-box}</style><div id="root"></div>' }));
    await page.goto('https://chat.test/');
    await page.addScriptTag({ content: fs.readFileSync(0, 'utf8') });
    const a = page.locator('[data-agent="agent-a"]'), b = page.locator('[data-agent="agent-b"]');
    await a.locator('[data-source] iframe').waitFor();
    await b.locator('[data-source] iframe').waitFor();
    await a.locator('[data-image-source]').getByLabel('Open Alpha output').waitFor();
    await a.locator('[data-source] iframe').evaluate(frame => { window.firstFrame = frame; });
    const action = (root, name) => root.getByRole('button', { name, exact: true });
    await a.frameLocator('iframe').locator('[name=seats]').press('ArrowRight');
    await action(a, 'Remember choices').waitFor();
    const reviewBox = await action(a, 'Review').boundingBox();
    const memoryBox = await action(a, 'Remember choices').boundingBox();
    assert.equal(reviewBox.y, memoryBox.y, 'preview actions share a row');
    await action(a, 'Remember choices').click();
    await action(a, 'Forget choices').waitFor();
    await page.evaluate(() => { window.fixture.agents['agent-a'].showAnswer = true; window.render(); });
    await a.locator('[data-answer] [data-prose]').waitFor();
    await page.evaluate(() => { for (const agent of Object.values(window.fixture.agents)) { agent.status = 'idle'; agent.showAnswer = true; } window.render(); });
    await b.locator('[data-answer] [data-prose]').waitFor();
    for (const [root, label] of [[a, 'Alpha'], [b, 'Beta']]) {
      assert.equal(await root.locator('iframe').count(), 1);
      await root.frameLocator('[data-source] iframe').getByRole('heading', { name: label + ' content' }).waitFor();
      assert.equal(await root.getByLabel('Open ' + label + ' output', { exact: true }).count(), 1);
      const positions = await root.evaluate(e => ['[data-source] iframe','[data-image-source]','[data-answer] [data-prose]'].map(s => e.querySelector(s).getBoundingClientRect().top));
      assert.ok(positions[0] < positions[1] && positions[1] < positions[2], 'answer follows the original sources');
    }
    assert.ok(await page.evaluate(() => window.firstFrame.isConnected), 'completion preserves original iframe');
    await action(a, 'Forget choices').waitFor();
    await action(b, 'Remember choices').waitFor();
    const seats = root => root.frameLocator('iframe').locator('[name=seats]');
    const content = await (await a.locator('iframe').elementHandle()).contentFrame();
    await content.waitForFunction(() => document.querySelector('[name=seats]').value === '6');
    assert.equal(await seats(a).inputValue(), '6', 'chosen value survives reply completion');
    assert.equal(await seats(b).inputValue(), '5', 'the same page and call in a different chat remain separate');
    await action(a, 'Review').click();
    const preview = a.frameLocator('iframe');
    await preview.locator('[data-review-mode=pin]').waitFor();
    const heading = await preview.getByRole('heading').boundingBox();
    await page.mouse.click(heading.x+10, heading.y+10);
    await a.getByRole('textbox', {name:'Note 1'}).fill('Tighten heading');
    assert.equal(await page.evaluate(() => window.fixture.draft), undefined);
    await action(a,'Add to draft').click();
    const draft = await page.evaluate(() => window.fixture.draft);
    assert.equal(draft.agentId,'agent-a');
    assert.match(draft.text,/^Existing draft/);
    assert.match(draft.text,/Tighten heading/);
    await action(a,'Done').click();
    const bounds = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, frames: [...document.querySelectorAll('iframe')].map(frame => ({ left: frame.getBoundingClientRect().left, right: frame.getBoundingClientRect().right })) }));
    assert.ok(bounds.document <= bounds.viewport, 'deliverable rows must not cause horizontal document overflow at ${width}px in ${mode} mode: ' + JSON.stringify(bounds));
    assert.ok(bounds.frames.every(frame => frame.left >= 0 && frame.right <= bounds.viewport + 1), 'real HTML viewers fit the viewport');
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'deliverable-rows-${width}-${mode}.png'), fullPage: true });
    await a.frameLocator('[data-source] iframe').getByLabel('Page notes').fill('Keep my first-turn edits');
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.followup = { type: 'assistant_message', messageId: 'second-answer', text: 'Another reply.' };
      agent.status = 'running';
      window.render();
    });
    await a.locator('[data-followup] [data-prose]').waitFor();
    await page.evaluate(() => { window.fixture.agents['agent-a'].showAnswer = false; window.render(); });
    await a.locator('[data-answer] [data-prose]').waitFor({state:'detached'});
    assert.equal(await a.frameLocator('[data-source] iframe').getByLabel('Page notes').inputValue(), 'Keep my first-turn edits');
    assert.ok(await page.evaluate(() => window.firstFrame.isConnected));
    assert.equal(await b.locator('[data-source] iframe').count(), 1);
    assert.deepEqual(requests, [], 'synthetic fixtures must not access a network service');
    assert.deepEqual(errors, [], 'actual row and viewer rendering has no browser errors');
    console.log('PASS actual deliverable rows ${width} ${mode}');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain(`PASS actual deliverable rows ${width} ${mode}`);
});
