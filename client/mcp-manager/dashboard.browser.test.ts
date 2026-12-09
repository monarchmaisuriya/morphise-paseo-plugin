import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

const browserTest = it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE);

async function runBrowser(checks: string, width = 390, mode = "dark") {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerMcpManagerClient } from '${root}/client/mcp-manager/register';
import { mcpInventorySchema } from '${root}/shared/mcp-inventory';
const fixture = window.fixture = {
  host: 'host-a', opened: null, failInventory: false, holdInventory: false, calls: [],
  inventory: {
    'host-a': { scannedAt: 'synthetic-scan-a', notices: ['Synthetic inventory scope notice'], providers: [
      { id: 'claude', label: 'Claude Code', available: true, coverage: 'inspected', notices: [], entries: [
        { name: 'native_docs', transport: 'stdio', source: '~/.claude.json', scope: 'user', configured: 'enabled', command: 'COMMAND_CANARY', args: ['ARGUMENT_CANARY'], env: { SYNTHETIC_TOKEN: 'ENV_CANARY' } },
        { name: 'native_remote', transport: 'http', source: '/synthetic/project/.mcp.json', scope: 'project', configured: 'disabled', url: 'https://example.invalid/URL_CANARY', headers: { Authorization: 'HEADER_CANARY' } },
      ] },
      { id: 'codex', label: 'Codex', available: true, coverage: 'partial', notices: ['Synthetic project source was not inspected'], entries: [
        { name: 'partial_native', transport: 'unknown', source: '~/.codex/config.toml', scope: 'user', configured: 'unknown' },
      ] },
      { id: 'opencode', label: 'OpenCode', available: true, coverage: 'unsupported', notices: [], entries: [] },
      { id: 'failed', label: 'Failed provider', available: true, coverage: 'failed', notices: ['Synthetic configuration could not be read'], entries: [] },
      { id: 'offline', label: 'Offline provider', available: false, coverage: 'inspected', notices: [], entries: [] },
    ] },
    'host-b': { scannedAt: 'synthetic-scan-b', notices: [], providers: [
      { id: 'codex', label: 'Codex', available: true, coverage: 'inspected', notices: [], entries: [
        { name: 'host_b_only', transport: 'sse', source: '/synthetic/host-b/config.toml', scope: 'user', configured: 'enabled' },
      ] },
    ] },
  },
};
fixture.rpc = async (contract, input, host) => {
  contract.input.parse(input);
  fixture.calls.push({ name: contract.name, host });
  if (contract.name === 'mcp.inventory') {
    const result = mcpInventorySchema.parse(fixture.inventory[host]);
    if (fixture.holdInventory) await new Promise(resolve => { fixture.releaseInventory = resolve; });
    if (fixture.failInventory) throw Error('Synthetic inventory unavailable');
    return result;
  }
  if (contract.name === 'mcp.list') return { revision: 'managed-empty', servers: [] };
  if (contract.name === 'mcp.providers') return [{ id: 'claude', label: 'Claude Code', available: true, support: 'supported' }];
  throw Error('Unexpected RPC ' + contract.name);
};
const screens = [], sidebar = [], commands = [];
const add = collection => contribution => { collection.push(contribution); return () => collection.splice(collection.indexOf(contribution), 1); };
registerMcpManagerClient({ addScreen: add(screens), addSidebarHeaderItem: add(sidebar), addCommandCenterItem: add(commands) });
const dark = { surface0: '#141414', surface1: '#242424', surface2: '#333333', foreground: '#eeeeee', foregroundMuted: '#bbbbbb', border: '#666666', accent: '#88bbff', accentForeground: '#111111', statusSuccess: '#77cc99', statusWarning: '#ffcc66', statusDanger: '#ff8888' };
const light = { ...dark, surface0: '#ffffff', surface1: '#f5f5f5', surface2: '#eeeeee', foreground: '#111111', foregroundMuted: '#555555', border: '#cccccc', accent: '#2255aa', accentForeground: '#ffffff', statusDanger: '#aa2222' };
const colors = ${JSON.stringify(mode)} === 'dark' ? dark : light;
const app = createRoot(document.getElementById('root'));
const query = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
const openScreen = value => { fixture.opened = value; render(); };
fixture.switchHost = host => { fixture.host = host; render(); };
function render() {
  const Sidebar = sidebar[0].Component, Screen = screens.find(screen => screen.id === fixture.opened?.screenId)?.Component;
  app.render(<QueryClientProvider client={query}><div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', background: colors.surface0, color: colors.foreground }}>
    <nav><Sidebar currentScreen={fixture.opened} openScreen={openScreen} /></nav>
    {Screen ? <Screen host={{ id: fixture.host, label: fixture.host }} theme={{ appearance: '${mode}', colors }} layout={{ compact: innerWidth < 600, platform: 'web' }} params={{}} navigation={{}} /> : null}
  </div></QueryClientProvider>);
}
render();`;
  const client = `import { useCallback } from 'react';export function useRpc(contract) { const host = window.fixture.host; return useCallback(async input => contract.output.parseAsync(await window.fixture.rpc(contract, input, host)), [contract, host]); }`;
  // Only host services are faked: the registered screen, UI kit and React Native Web are real.
  const host = `
import React from 'react';
import { View, Text, TextInput, Switch, Pressable } from 'react-native';
export { TextInput };
export const Icon = ({name, size = 16, color}) => <svg aria-hidden="true" data-icon={name} width={size} height={size}><path d="M2 2L12 12" stroke={color}/></svg>;
export const SettingsCard = ({children}) => <View style={{gap: 8, minWidth: 0}}>{children}</View>;
export const SettingsSwitch = ({label, hint, value, onValueChange, disabled}) => <View style={{gap: 4}}><Text>{label}</Text>{hint ? <Text>{hint}</Text> : null}<Switch accessibilityLabel={label} value={value} onValueChange={onValueChange} disabled={disabled}/></View>;
export const SettingsInput = ({label, initialValue, onChangeText, disabled, secureTextEntry, placeholder, hint}) => <View style={{gap: 4}}><Text>{label}</Text><TextInput accessibilityLabel={label} defaultValue={initialValue} onChangeText={onChangeText} editable={!disabled} secureTextEntry={secureTextEntry} placeholder={placeholder}/>{hint ? <Text>{hint}</Text> : null}</View>;
export const SidebarRow = ({label, active, onPress}) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: active}} onPress={onPress} style={{padding: 12}}><Text>{label}</Text></Pressable>;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom|@tanstack\/react-query)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `
const { chromium } = require(process.env.PLAYWRIGHT_MODULE), assert = require('node:assert/strict'), fs = require('node:fs');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: ${width}, height: 900 }, colorScheme: '${mode}' });
  try {
    page.setDefaultTimeout(5000);
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
    await page.setContent('<style>body{margin:0}*{box-sizing:border-box}</style><div id="root"></div>');
    await page.addScriptTag({ content: fs.readFileSync(0, 'utf8') });
    const button = name => page.getByRole('button', { name, exact: true });
    const view = name => page.getByRole('radio', { name, exact: true });
    const input = name => page.getByLabel(name, { exact: true });
    const text = value => page.getByText(value, { exact: true });
    const gaps = async () => {
      assert.equal(await text("Not exposed by host: saved-agent MCP configuration; other plugins' session-only MCP servers; internal host servers; live connections.").isVisible(), true, 'coverage gaps remain visible');
      assert.equal(await text('Read-only configuration declarations, not a list of active connections. Coverage varies by provider and source.').isVisible(), true, 'configuration inventory does not claim active connections');
    };
    await button('MCP servers').click();
    await text('native_docs').waitFor();
    ${checks}
    const bounds = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, controls: [...document.querySelectorAll('[role="button"],[role="radio"],input,textarea')].filter(node => node.getClientRects().length).map(node => { const box = node.getBoundingClientRect(); return { label: node.getAttribute('aria-label'), left: box.left, right: box.right }; }) }));
    assert.ok(bounds.document <= bounds.viewport, 'inventory document fits ${width}px ${mode}: ' + JSON.stringify(bounds));
    assert.ok(bounds.controls.every(box => box.left >= -1 && box.right <= bounds.viewport + 1), 'inventory controls fit viewport: ' + JSON.stringify(bounds));
    assert.deepEqual(requests, [], 'synthetic inventory never contacts network services');
    assert.deepEqual(errors, [], 'registered React Native Web screen has no browser errors');
    console.log('PASS MCP inventory ${width} ${mode}');
  } catch (error) {
    console.error('Inventory diagnostics:', JSON.stringify(await page.evaluate(() => ({ host: window.fixture?.host, calls: window.fixture?.calls, alerts: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent) }))));
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain(`PASS MCP inventory ${width} ${mode}`);
}

browserTest.each([
  { width: 1280, mode: "dark" },
  { width: 390, mode: "dark" },
  { width: 1280, mode: "light" },
  { width: 390, mode: "light" },
])("defaults to native inventory with every provider and honest coverage at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
  await runBrowser(`
    assert.equal(await view('Inventory').getAttribute('aria-checked'), 'true', 'Inventory is selected by default');
    assert.equal(await view('Managed').getAttribute('aria-checked'), 'false', 'Managed is not the default');
    assert.equal(await text('native_remote').isVisible(), true, 'native HTTP declaration is shown');
    assert.equal(await text('partial_native').isVisible(), true, 'partial inspection still shows discovered declarations');
    assert.equal(await text('Claude Code').isVisible(), true, 'inspected provider group is shown');
    assert.equal(await text('Codex').isVisible(), true, 'partially inspected provider group is shown');
    assert.equal(await text('OpenCode').isVisible(), true, 'unsupported provider group is shown');
    assert.equal(await text('Failed provider').isVisible(), true, 'failed provider group is shown');
    assert.equal(await text('Offline provider').isVisible(), true, 'unavailable provider group is shown');
    assert.equal(await text('2 declarations · Inspected').isVisible(), true, 'native declaration count is visible');
    assert.equal(await text('1 declarations · Partial inspection').isVisible(), true, 'partial coverage is explicit');
    assert.equal(await text('0 declarations · Inspection unsupported').isVisible(), true, 'unsupported is not presented as inspected');
    assert.equal(await text('0 declarations · Inspection failed').isVisible(), true, 'failed is not presented as inspected');
    assert.equal(await text('0 declarations · Inspected · Provider unavailable').isVisible(), true, 'availability and inspection are distinct');
    assert.equal(await text('Inventory incomplete. Some configuration sources could not be inspected.').isVisible(), true, 'partial inspection warns of missing sources');
    assert.equal(await text('Configuration inspection is not supported for this provider. This does not mean no MCP servers are configured.').isVisible(), true, 'unsupported inspection is not an empty configuration claim');
    assert.equal(await page.getByRole('alert').filter({ hasText: 'Unable to inspect this provider. Use Refresh to try again.' }).isVisible(), true, 'provider failure remains visible alongside discovered rows');
    assert.equal(await text('No configured servers found in inspected sources.').count(), 1, 'only successfully inspected empty provider claims no configured servers');
    assert.equal(await text('Synthetic inventory scope notice').isVisible(), true, 'global notices remain visible');
    assert.equal(await text('Synthetic project source was not inspected').isVisible(), true, 'provider notices remain visible');
    assert.equal(await text('Source: ~/.claude.json').isVisible(), true, 'native provenance is visible');
    assert.equal(await text('Transport: HTTP · Scope: Project').isVisible(), true, 'transport and scope are visible');
    assert.equal(await text('Configured state: Enabled').isVisible(), true, 'enabled configuration is visible');
    assert.equal(await text('Configured state: Disabled').isVisible(), true, 'disabled configuration is visible');
    assert.equal(await text('Configured state: Unknown').isVisible(), true, 'unknown configuration stays unknown');
    assert.equal(await text('Connection status: Not exposed by host').count(), 4, 'every declaration plus coverage summary reports unknown connection status');
    await gaps();
    assert.doesNotMatch(await page.locator('body').innerHTML(), /COMMAND_CANARY|ARGUMENT_CANARY|ENV_CANARY|URL_CANARY|HEADER_CANARY|SYNTHETIC_TOKEN/, 'inventory does not render command, arguments, URL, environment or header details');
    assert.equal(await button('Add server').count(), 0, 'inventory has no managed write controls');
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-inventory-${width}-${mode}.png'), fullPage: true });
    await view('Managed').click();
    await text('No managed servers yet').waitFor();
    await view('Inventory').click();
    assert.equal(await text('native_docs').isVisible(), true, 'empty managed storage does not erase native inventory');
    await gaps();
  `, width, mode);
});

browserTest("keeps the previous scan visibly stale after refresh failure and recovers explicitly", { timeout: 60000 }, async () => {
  await runBrowser(`
    await page.evaluate(() => { window.fixture.failInventory = true; window.fixture.holdInventory = true; });
    await button('Refresh').click();
    await button('Refreshing...').waitFor();
    assert.equal(await button('Refreshing...').isDisabled(), true, 'in-flight refresh cannot be submitted twice');
    assert.equal(await text('native_docs').isVisible(), true, 'refresh keeps previous native declarations visible');
    await gaps();
    await page.evaluate(() => { window.fixture.holdInventory = false; window.fixture.releaseInventory(); });
    await page.getByRole('alert').filter({ hasText: 'Unable to refresh MCP inventory. Showing stale results from the last successful scan. Use Refresh to try again.' }).waitFor();
    assert.equal(await text('Stale inventory: synthetic-scan-a').isVisible(), true, 'failed refresh identifies the retained scan as stale');
    assert.equal(await text('native_docs').isVisible(), true, 'failed refresh retains native declarations');
    assert.equal(await text('partial_native').isVisible(), true, 'failed refresh retains partially inspected declarations too');
    await gaps();
    await page.evaluate(() => {
      window.fixture.failInventory = false;
      window.fixture.inventory['host-a'].scannedAt = 'synthetic-scan-recovered';
      window.fixture.inventory['host-a'].providers[0].entries[0].name = 'refreshed_native_docs';
    });
    await button('Refresh').click();
    await text('refreshed_native_docs').waitFor();
    assert.equal(await text('Last scan: synthetic-scan-recovered').isVisible(), true, 'successful explicit refresh replaces stale timestamp');
    assert.equal(await text('native_docs').count(), 0, 'successful refresh replaces old declarations');
    assert.equal(await page.getByRole('alert').filter({ hasText: 'Unable to refresh MCP inventory.' }).count(), 0, 'successful refresh clears scan failure');
    await gaps();
  `);
});

browserTest("isolates host inventories when a previous host refresh finishes late", { timeout: 60000 }, async () => {
  await runBrowser(`
    await page.evaluate(() => {
      window.fixture.inventory['host-a'].providers[0].entries[0].name = 'host_a_late_only';
      window.fixture.holdInventory = true;
    });
    await button('Refresh').click();
    await button('Refreshing...').waitFor();
    await page.evaluate(() => { window.fixture.holdInventory = false; window.fixture.switchHost('host-b'); });
    await text('host_b_only').waitFor();
    assert.equal(await text('native_docs').count(), 0, 'host B never renders cached host A rows');
    assert.equal(await text('partial_native').count(), 0, 'host B never renders host A provider rows');
    assert.equal(await text('Last scan: synthetic-scan-b').isVisible(), true, 'host B shows its own scan timestamp');
    await page.evaluate(() => window.fixture.releaseInventory());
    await page.evaluate(() => window.fixture.switchHost('host-a'));
    await text('host_a_late_only').waitFor();
    assert.equal(await text('host_b_only').count(), 0, 'host A receives its own late response, not host B data');
    await page.evaluate(() => window.fixture.switchHost('host-b'));
    await text('host_b_only').waitFor();
    assert.equal(await text('host_a_late_only').count(), 0, 'late host A response never contaminates host B cache');
    assert.equal(await text('Last scan: synthetic-scan-b').isVisible(), true, 'late host A response never changes host B timestamp');
    await gaps();
  `);
});

browserTest("preserves unsaved managed fields while visiting Inventory and isolates the draft from another host", { timeout: 60000 }, async () => {
  await runBrowser(`
    await view('Managed').click();
    await text('No managed servers yet').waitFor();
    await button('Add server').click();
    await input('Server name').fill('unsaved_managed');
    await input('Command').fill('synthetic-draft-command');
    await button('Add argument').click();
    await input('Argument 1').fill('--unsaved-argument');
    await input('Enabled').click();
    await input('Claude Code').click();
    await button('Add environment variable').click();
    await input('Environment variables key').fill('DRAFT_TOKEN');
    await input('Value for DRAFT_TOKEN').fill('synthetic-draft-value');
    await view('Inventory').click();
    assert.equal(await text('native_docs').isVisible(), true, 'inventory remains available during managed editing');
    assert.equal(await input('Server name').isVisible(), false, 'managed editor is hidden in Inventory');
    await gaps();
    await view('Managed').click();
    assert.equal(await input('Server name').inputValue(), 'unsaved_managed', 'view switch preserves unsaved name');
    assert.equal(await input('Command').inputValue(), 'synthetic-draft-command', 'view switch preserves unsaved command');
    assert.equal(await input('Argument 1').inputValue(), '--unsaved-argument', 'view switch preserves unsaved argument');
    assert.equal(await input('Enabled').isChecked(), true, 'view switch preserves enabled draft');
    assert.equal(await input('Claude Code').isChecked(), true, 'view switch preserves selected provider');
    assert.equal(await input('Value for DRAFT_TOKEN').inputValue(), 'synthetic-draft-value', 'view switch preserves unsaved secret');
    assert.equal(await page.evaluate(() => window.fixture.calls.filter(call => call.name === 'mcp.save').length), 0, 'switching views never submits a managed draft');
    await page.evaluate(() => window.fixture.switchHost('host-b'));
    await text('host_b_only').waitFor();
    assert.equal(await view('Inventory').getAttribute('aria-checked'), 'true', 'new host starts on Inventory');
    await view('Managed').click();
    await text('No managed servers yet').waitFor();
    assert.equal(await input('Server name').count(), 0, 'another host never inherits the previous host editor');
    await button('Add server').click();
    assert.equal(await input('Server name').inputValue(), '', 'host B starts with a blank managed draft');
    assert.equal(await input('Command').inputValue(), '', 'host B does not inherit host A command');
    assert.equal(await input('Value for DRAFT_TOKEN').count(), 0, 'host B does not inherit host A secret');
    await button('Cancel').click();
  `);
});
