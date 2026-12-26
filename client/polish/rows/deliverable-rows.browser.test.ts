import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE).each([
  { width: 1280, mode: "dark" },
  { width: 390, mode: "dark" },
  { width: 1280, mode: "light" },
  { width: 390, mode: "light" },
])("moves deliverables only into mounted answers without crossing agents at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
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
  const items = [
    { type: 'user_message', text: 'Make a page and an image.' },
    page,
    tool('mcp__morphise_pages__html_preview', 'same-preview-call', { html: '<p>Preview only</p>' }),
    { type: 'assistant_message', messageId: 'same-preview', text: '![Preview screenshot](' + image + ')' },
    { type: 'assistant_message', messageId: 'same-image', text: '![' + label + ' output](' + image + ')' },
    answer,
  ];
  let ready;
  const readiness = new Promise(resolve => { ready = resolve; });
  const listeners = new Set();
  const agent = { status: 'idle', activeTurn: null, workspaceId: 'shared', showAnswer: false, reads: 0, ready,
    page: { ...htmlRowData(page), sourceCallId: page.callId },
    image: items[4],
    followup: null,
    emit(event) { listeners.forEach(listener => listener({ agentId: label === 'Alpha' ? 'agent-a' : 'agent-b', event })); },
    entries: items.map(item => ({ item, turnId: 'same-turn' })),
    timeline: {
      subscribe(listener) { listeners.add(listener); return Object.assign(() => listeners.delete(listener), { ready: readiness }); },
      async refetch() { agent.reads++; return { entries: agent.entries, agent: { status: agent.status, activeTurn: agent.activeTurn } }; },
    },
  };
  return agent;
};
window.fixture = { agents: { 'agent-a': makeAgent('Alpha'), 'agent-b': makeAgent('Beta') }, image };
const paseo = { agents: { ref: agentId => {
  const agent = window.fixture.agents[agentId];
  if (!agent) throw Error('Unexpected agent ' + agentId);
  return agent;
} } };
window.fixture.paseo = paseo;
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
    <div data-answer="">{agent.showAnswer ? <Answer {...props(agentId)} item={{ type: 'plugin', kind: 'polish-answer', version: 1, data: answer }} /> : null}</div>
    <div data-followup="">{agent.showAnswer && agent.followup ? <Answer {...props(agentId)} item={{ type: 'plugin', kind: 'polish-answer', version: 1, data: agent.followup }} /> : null}</div>
  </section>)}
</main>);
window.render();`;
  const host = `import React from 'react';export { TextInput } from 'react-native';export const HtmlFrame = () => null;export const copyText = async () => {};export const useToast = () => ({ show: () => {}, error: () => {} });export const Markdown = ({children}) => <div data-prose="" style={{overflowWrap:'anywhere'}}>{children}</div>;export const Icon = ({size=14,color}) => <svg width={size} height={size}><circle cx="7" cy="7" r="5" stroke={color}/></svg>;`;
  const client = `export const usePaseo = () => window.fixture.paseo;export const useAgent = (agentId, select) => select(window.fixture.agents[agentId]);export const openExternalUrl = async () => {};const rpc = async () => { throw Error('Unexpected RPC: synthetic pages and data images need no server'); };export const useRpc = () => rpc;`;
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
    assert.equal(await page.evaluate(() => window.fixture.agents['agent-a'].reads), 0, 'history waits for asynchronous subscription readiness');
    await page.evaluate(() => { window.fixture.agents['agent-a'].ready(); window.fixture.agents['agent-b'].ready(); });
    await page.waitForFunction(() => window.fixture.agents['agent-a'].reads === 1 && window.fixture.agents['agent-b'].reads === 1);
    assert.equal(await a.locator('[data-source] iframe').count(), 1, 'loaded history alone must not hide Alpha source');
    assert.equal(await b.locator('[data-source] iframe').count(), 1, 'loaded history alone must not hide Beta source');
    const action = (root, name) => root.getByRole('button', { name, exact: true });
    await a.frameLocator('iframe').locator('[name=seats]').press('ArrowRight');
    await action(a, 'Remember choices').waitFor();
    const reviewBox = await action(a, 'Review').boundingBox();
    const memoryBox = await action(a, 'Remember choices').boundingBox();
    assert.equal(reviewBox.y, memoryBox.y, 'preview actions share a row');
    await action(a, 'Remember choices').click();
    await action(a, 'Forget choices').waitFor();
    await page.evaluate(() => { window.fixture.agents['agent-a'].showAnswer = true; window.render(); });
    await a.locator('[data-answer] iframe').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-agent="agent-a"] [data-source]').childElementCount === 0);
    await a.locator('[data-answer]').getByLabel('Open Alpha output', { exact: true }).waitFor();
    assert.equal(await a.locator('[data-answer]').getByLabel(/Preview screenshot/).count(), 0, 'preview screenshot is not a final deliverable');
    assert.equal(await a.locator('[data-answer]').getByLabel(/Beta output/).count(), 0, 'Alpha never receives Beta images');
    assert.equal(await b.locator('[data-source] iframe').count(), 1, 'Alpha claim cannot hide the identical Beta source call');
    assert.equal(await b.locator('[data-answer] iframe').count(), 0, 'unmounted Beta answer does not render deliverables');
    const positions = await a.locator('[data-answer]').evaluate(element => ({ text: element.querySelector('[data-prose]').getBoundingClientRect().bottom, page: element.querySelector('iframe').getBoundingClientRect().top }));
    assert.ok(positions.page >= positions.text, 'published page must appear after the answer text');
    await a.frameLocator('iframe').getByRole('heading', { name: 'Alpha content', exact: true }).waitFor();
    await page.evaluate(() => { window.fixture.agents['agent-b'].showAnswer = true; window.render(); });
    await b.locator('[data-answer] iframe').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-agent="agent-b"] [data-source]').childElementCount === 0);
    await b.locator('[data-answer]').getByLabel('Open Beta output', { exact: true }).waitFor();
    await b.frameLocator('iframe').getByRole('heading', { name: 'Beta content', exact: true }).waitFor();
    assert.equal(await a.locator('iframe').count(), 1, 'mounting identical Beta answer leaves one Alpha page');
    assert.equal(await b.locator('iframe').count(), 1, 'Beta owns exactly one page');
    await action(a, 'Forget choices').waitFor();
    await action(b, 'Remember choices').waitFor();
    const seats = root => root.frameLocator('iframe').locator('[name=seats]');
    const content = await (await a.locator('iframe').elementHandle()).contentFrame();
    await content.waitForFunction(() => document.querySelector('[name=seats]').value === '6');
    assert.equal(await seats(a).inputValue(), '6', 'chosen value survives handoff into the completed reply');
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
    await a.frameLocator('[data-answer] iframe').getByLabel('Page notes').fill('Keep my first-turn edits');
    await a.locator('[data-answer] iframe').evaluate(frame => { window.firstFrame = frame; });
    await a.locator('[data-answer]').getByLabel('Open Alpha output', { exact: true }).evaluate(image => { window.firstImage = image; });
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.entries.push({ item: { type: 'user_message', text: 'Make another image.' }, turnId: 'second-turn' });
      agent.emit({ type: 'timeline', item: agent.entries.at(-1).item });
    });
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.status = 'running';
      agent.activeTurn = { turnId: 'second-turn' };
      agent.emit({ type: 'turn_started', turnId: 'second-turn' });
      window.render();
    });
    await a.locator(':scope[data-status="running"]').waitFor();
    assert.equal(await a.locator('[data-answer] iframe').count(), 1, 'completed first-turn page stays in its answer while the next turn runs');
    assert.equal(await a.locator('[data-answer]').getByLabel('Open Alpha output', { exact: true }).count(), 1, 'completed first-turn image stays in its answer while the next turn runs');
    assert.equal(await a.locator('[data-source] iframe').count(), 0, 'claimed page source stays hidden while the next turn runs');
    assert.equal(await a.locator('[data-image-source]').textContent(), '', 'claimed image source stays hidden while the next turn runs');
    assert.equal(await a.frameLocator('[data-answer] iframe').getByLabel('Page notes').inputValue(), 'Keep my first-turn edits', 'starting a follow-up preserves page input');
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.followup = { type: 'assistant_message', messageId: 'second-answer', text: 'The second image is ready.' };
      agent.entries.push({ item: { type: 'assistant_message', messageId: 'second-image', text: '![Second output](' + window.fixture.image + ')' }, turnId: 'second-turn' }, { item: agent.followup, turnId: 'second-turn' });
      agent.status = 'idle';
      agent.activeTurn = null;
      agent.emit({ type: 'turn_completed', turnId: 'second-turn' });
      window.render();
    });
    await a.locator('[data-followup]').getByLabel('Open Second output', { exact: true }).waitFor();
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.entries.push({ item: { type: 'user_message', text: 'Now explain both results.' }, turnId: 'third-turn' });
      agent.emit({ type: 'timeline', item: agent.entries.at(-1).item });
    });
    await page.evaluate(() => {
      const agent = window.fixture.agents['agent-a'];
      agent.status = 'running';
      agent.activeTurn = { turnId: 'third-turn' };
      agent.emit({ type: 'turn_started', turnId: 'third-turn' });
      window.render();
    });
    await a.locator(':scope[data-status="running"]').waitFor();
    assert.equal(await a.locator('[data-answer]').getByLabel('Open Alpha output', { exact: true }).count(), 1, 'first-turn image remains during a repeated follow-up');
    assert.equal(await a.locator('[data-followup]').getByLabel('Open Second output', { exact: true }).count(), 1, 'second-turn image remains while a third turn runs');
    assert.equal(await a.locator('[data-answer]').getByLabel('Open Second output', { exact: true }).count(), 0, 'second-turn media never moves into the first answer');
    assert.equal(await a.locator('[data-followup]').getByLabel('Open Alpha output', { exact: true }).count(), 0, 'first-turn media never moves into the second answer');
    assert.equal(await a.frameLocator('[data-answer] iframe').getByLabel('Page notes').inputValue(), 'Keep my first-turn edits', 'repeated follow-ups preserve page input');
    assert.equal(await page.evaluate(() => window.firstFrame === document.querySelector('[data-agent="agent-a"] [data-answer] iframe') && window.firstImage.isConnected), true, 'original page and image viewers remain mounted across follow-ups');
    await page.evaluate(() => { window.fixture.agents['agent-a'].showAnswer = false; window.render(); });
    await a.locator('[data-source] iframe').waitFor();
    assert.equal(await a.locator('[data-answer]').textContent(), '', 'unmount removes Alpha answer');
    assert.equal(await b.locator('[data-source] iframe').count(), 0, 'unmounting Alpha cannot release Beta ownership');
    assert.equal(await b.locator('[data-answer] iframe').count(), 1, 'Beta deliverable remains mounted');
    await page.evaluate(() => { window.fixture.agents['agent-b'].showAnswer = false; window.render(); });
    await b.locator('[data-source] iframe').waitFor();
    assert.equal(await a.locator('[data-source] iframe').count(), 1, 'Alpha source stays restored');
    assert.deepEqual(requests, [], 'synthetic fixtures must not access a network service');
    assert.deepEqual(errors, [], 'actual row and viewer rendering has no browser errors');
    console.log('PASS actual deliverable rows ${width} ${mode}');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => { const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out)); child.stdin!.end(bundle.outputFiles[0]!.text); });
  expect(output).toContain(`PASS actual deliverable rows ${width} ${mode}`);
});
