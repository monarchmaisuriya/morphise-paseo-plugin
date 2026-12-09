import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

const browserTest = it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE);

async function runBrowser(checks: string, width: number, mode: string) {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerMcpManagerClient } from '${root}/client/mcp-manager/register';
import { mcpListSchema, mcpSaveSchema, listMcpProviders, deleteMcp } from '${root}/shared/mcp-manager';
const fixture = window.fixture = {
  revision: 'revision-0', servers: [], saves: [], deletes: [], opened: null,
  holdList: true, failList: false, failProviders: false, failSave: false, failDelete: false,
  providers: [
    { id: 'claude', label: 'Claude Code', available: true, support: 'supported' },
    { id: 'codex', label: 'Codex', available: true, support: 'unknown' },
    { id: 'offline', label: 'Unavailable provider', available: false, support: 'supported' },
    { id: 'unsupported', label: 'Unsupported provider', available: true, support: 'unsupported' },
  ],
};
const view = () => mcpListSchema.parse({ revision: fixture.revision, servers: fixture.servers.map(({ env, headers, ...server }) => ({ ...server, envKeys: Object.keys(env), headerKeys: Object.keys(headers) })) });
fixture.read = view;
fixture.rpc = async (contract, input) => {
  contract.input.parse(input);
  if (contract.name === 'mcp.list') {
    if (fixture.holdList) await new Promise(resolve => { fixture.releaseList = resolve; });
    if (fixture.failList) throw Error('Synthetic list unavailable');
    return view();
  }
  if (contract.name === 'mcp.providers') {
    if (fixture.failProviders) throw Error('Synthetic providers unavailable');
    return listMcpProviders.output.parse(fixture.providers);
  }
  if (contract.name === 'mcp.inventory') return { providers: [], notices: [], scannedAt: 'synthetic-scan' };
  if (contract.name === 'mcp.save') {
    const patch = mcpSaveSchema.parse(input);
    fixture.saves.push(structuredClone(patch));
    if (fixture.failSave) throw Error('Synthetic save unavailable');
    if (patch.revision !== fixture.revision) throw Error('Configuration changed elsewhere; refresh before saving');
    const old = fixture.servers.find(server => server.id === patch.id);
    const secrets = (values, previous) => Object.fromEntries(Object.entries(values).map(([key, value]) => {
      if (value === null && !(key in (previous ?? {}))) throw Error('Cannot retain missing secret');
      return [key, value === null ? previous[key] : value];
    }));
    const { revision, ...server } = patch;
    const saved = { ...server, id: patch.id ?? '11111111-1111-4111-8111-111111111111', env: secrets(patch.env, old?.env), headers: secrets(patch.headers, old?.headers) };
    fixture.servers = old ? fixture.servers.map(server => server.id === old.id ? saved : server) : [...fixture.servers, saved];
    fixture.revision = 'revision-' + fixture.saves.length;
    return view();
  }
  if (contract.name === 'mcp.delete') {
    const patch = deleteMcp.input.parse(input);
    fixture.deletes.push(structuredClone(patch));
    if (fixture.failDelete) throw Error('Synthetic delete unavailable');
    if (patch.revision !== fixture.revision) throw Error('Configuration changed elsewhere; refresh before deleting');
    fixture.servers = fixture.servers.filter(server => server.id !== patch.id);
    fixture.revision = 'deleted-' + fixture.deletes.length;
    return view();
  }
  throw Error('Unexpected RPC ' + contract.name);
};
const screens = [], sidebar = [], commands = [];
const add = collection => contribution => { collection.push(contribution); return () => collection.splice(collection.indexOf(contribution), 1); };
fixture.registration = { screens, sidebar, commands };
fixture.cleanup = registerMcpManagerClient({ addScreen: add(screens), addSidebarHeaderItem: add(sidebar), addCommandCenterItem: add(commands) });
const dark = { surface0: '#141414', surface1: '#242424', surface2: '#333333', foreground: '#eeeeee', foregroundMuted: '#bbbbbb', border: '#666666', accent: '#88bbff', accentForeground: '#111111', statusSuccess: '#77cc99', statusWarning: '#ffcc66', statusDanger: '#ff8888' };
const light = { ...dark, surface0: '#ffffff', surface1: '#f5f5f5', surface2: '#eeeeee', foreground: '#111111', foregroundMuted: '#555555', border: '#cccccc', accent: '#2255aa', accentForeground: '#ffffff', statusDanger: '#aa2222' };
const colors = ${JSON.stringify(mode)} === 'dark' ? dark : light;
const app = createRoot(document.getElementById('root'));
const query = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
const openScreen = value => { fixture.opened = value; render(); };
function render() {
  const Sidebar = sidebar[0]?.Component, Screen = screens.find(screen => screen.id === fixture.opened?.screenId)?.Component;
  app.render(<QueryClientProvider client={query}><div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', background: colors.surface0, color: colors.foreground }}>
    <nav>{Sidebar ? <Sidebar currentScreen={fixture.opened} openScreen={openScreen} /> : null}</nav>
    {Screen ? <Screen host={{ id: 'synthetic-host', label: 'Synthetic host' }} theme={{ appearance: '${mode}', colors }} layout={{ compact: innerWidth < 600, platform: 'web' }} params={{}} navigation={{}} /> : null}
  </div></QueryClientProvider>);
}
render();`;
  const client = `import { useCallback } from 'react';export function useRpc(contract) { return useCallback(async input => { try { return await contract.output.parseAsync(await window.fixture.rpc(contract, input)); } catch (error) { window.fixture.lastError = { method: contract.name, message: error.message }; throw error; } }, [contract]); }`;
  // The host primitives preserve their input/switch contracts; the contributed screen and UI kit are real.
  const host = `
import React from 'react';
import { View, Text, TextInput, Switch, Pressable } from 'react-native';
export { TextInput };
export const Icon = ({name, size = 16, color}) => <svg aria-hidden="true" data-icon={name} width={size} height={size}><path d="M2 2L12 12" stroke={color}/></svg>;
export const SettingsCard = ({children}) => <View style={{gap: 8, minWidth: 0}}>{children}</View>;
export const SettingsSwitch = ({label, hint, value, onValueChange, disabled}) => <View style={{gap: 4}}><Text>{label}</Text>{hint ? <Text>{hint}</Text> : null}<Switch accessibilityLabel={label} value={value} onValueChange={onValueChange} disabled={disabled}/></View>;
export const SettingsInput = ({label, initialValue, onChangeText, disabled, secureTextEntry, placeholder, hint}) => <View style={{gap: 4}}><Text>{label}</Text><TextInput accessibilityLabel={label} defaultValue={initialValue} onChangeText={onChangeText} editable={!disabled} secureTextEntry={secureTextEntry} placeholder={placeholder}/>{hint ? <Text>{hint}</Text> : null}</View>;
export const SidebarRow = ({icon, label, active, onPress}) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: active}} onPress={onPress} style={{padding: 12, flexDirection: 'row', gap: 8}}><Icon name={icon}/><Text>{label}</Text></Pressable>;`;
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
    const input = name => page.getByLabel(name, { exact: true });
    const fits = async () => {
      const bounds = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, controls: [...document.querySelectorAll('input,textarea,[role="button"],[role="switch"],[role="radio"]')].map(node => { const box = node.getBoundingClientRect(); return { label: node.getAttribute('aria-label'), left: box.left, right: box.right, width: box.width }; }), scroll: [...document.querySelectorAll('div')].filter(node => getComputedStyle(node).overflowX === 'auto').map(node => ({ width: node.clientWidth, content: node.scrollWidth })) }));
      assert.ok(bounds.document <= bounds.viewport, 'document fits ${width}px ${mode}: ' + JSON.stringify(bounds));
      assert.ok(bounds.controls.every(box => box.width === 0 || box.left >= -1 && box.right <= bounds.viewport + 1), 'visible controls fit ${width}px ${mode}: ' + JSON.stringify(bounds));
      assert.ok(bounds.scroll.every(box => box.content <= box.width + 1), 'scroll containers do not hide horizontal overflow: ' + JSON.stringify(bounds));
    };
    await button('MCP servers').waitFor();
    assert.equal(await button('MCP servers').locator('[data-icon="Plug"]').count(), 1, 'registered sidebar uses Plug');
    await button('MCP servers').click();
    assert.deepEqual(await page.evaluate(() => window.fixture.opened), { screenId: 'mcp-manager' }, 'sidebar opens contributed screen');
    await page.getByRole('radio', { name: 'Managed', exact: true }).click();
    await page.getByText('Loading MCP servers...', { exact: true }).waitFor();
    assert.equal(await button('Add server').isDisabled(), true, 'cannot edit before initial list loads');
    ${checks}
    await fits();
    assert.deepEqual(requests, [], 'in-memory host never accesses a network service');
    assert.deepEqual(errors, [], 'real React Native Web screen renders without browser errors');
    console.log('PASS MCP manager ${width} ${mode}');
  } catch (error) {
    console.error('Screen diagnostics:', JSON.stringify(await page.evaluate(() => ({ alerts: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent), saves: window.fixture?.saves.length, deletes: window.fixture?.deletes.length, revision: window.fixture?.revision, lastError: window.fixture?.lastError }))));
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain(`PASS MCP manager ${width} ${mode}`);
}

browserTest.each([
  { width: 1280, mode: "dark" },
  { width: 390, mode: "dark" },
  { width: 1280, mode: "light" },
  { width: 390, mode: "light" },
])("creates, edits redacted secrets, preserves failed drafts and confirms deletion at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
  await runBrowser(`
    await page.evaluate(() => { window.fixture.holdList = false; window.fixture.releaseList(); });
    await page.getByText('No managed servers yet', { exact: true }).waitFor();
    await button('Add server').click();
    assert.equal(await input('Server name').inputValue(), '', 'Add starts with an empty name');
    assert.equal(await input('Command').inputValue(), '', 'Add starts with an empty command');
    assert.equal(await input('Enabled').isChecked(), false, 'new servers are disabled by default');
    assert.equal(await input('Unavailable provider').isDisabled(), true, 'unavailable provider cannot be selected');
    assert.equal(await input('Unsupported provider').isDisabled(), true, 'unsupported provider cannot be selected');
    await input('Server name').fill('synthetic_docs');
    await input('Command').fill('synthetic-mcp');
    await button('Add argument').click();
    await input('Argument 1').fill('--directory');
    await button('Add argument').click();
    await input('Argument 2').fill('/path with spaces/資料');
    await input('Enabled').click();
    await input('Claude Code').click();
    await input('Codex').click();
    await button('Add environment variable').click();
    await input('Environment variables key').fill('SYNTHETIC_TOKEN');
    await input('Value for SYNTHETIC_TOKEN').fill('dummy-local-value');
    assert.equal(await input('Value for SYNTHETIC_TOKEN').getAttribute('type'), 'password', 'secret editor masks typed values');
    await fits();
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-manager-editor-${width}-${mode}.png'), fullPage: true });
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers), [{ id: '11111111-1111-4111-8111-111111111111', name: 'synthetic_docs', enabled: true, providers: ['claude', 'codex'], transport: 'stdio', command: 'synthetic-mcp', args: ['--directory', '/path with spaces/資料'], url: '', env: { SYNTHETIC_TOKEN: 'dummy-local-value' }, headers: {} }], 'Save commits actual field values to host state');
    assert.deepEqual(await page.evaluate(() => window.fixture.read().servers[0].envKeys), ['SYNTHETIC_TOKEN'], 'list exposes saved keys only');
    assert.equal(await page.evaluate(() => JSON.stringify(window.fixture.read()).includes('dummy-local-value')), false, 'list never returns secret values');
    await button('Edit synthetic_docs').click();
    assert.equal(await input('Command').inputValue(), 'synthetic-mcp', 'Edit loads saved command');
    assert.equal(await input('Argument 1').inputValue(), '--directory', 'Edit retains first argument');
    assert.equal(await input('Argument 2').inputValue(), '/path with spaces/資料', 'Edit retains second argument');
    assert.equal(await input('Claude Code').isChecked(), true, 'Edit retains provider selection');
    assert.equal(await input('Enabled').isChecked(), true, 'Edit retains enabled state');
    assert.equal(await input('Value for SYNTHETIC_TOKEN').inputValue(), '', 'saved secret is not sent back into the editor');
    assert.equal(await input('Value for SYNTHETIC_TOKEN').getAttribute('placeholder'), 'Saved value', 'saved secret is identified without revealing it');
    await input('Enabled').click();
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.saves[1].env), { SYNTHETIC_TOKEN: null }, 'unchanged secret uses explicit null retain intent');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].enabled), false, 'editing enabled state is saved');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].env.SYNTHETIC_TOKEN), 'dummy-local-value', 'editing enabled state preserves saved secret');
    await button('Edit synthetic_docs').click();
    await input('Command').fill('unsaved-draft');
    await input('Argument 1').fill('--draft');
    await input('Value for SYNTHETIC_TOKEN').fill('dummy-replacement');
    await page.evaluate(() => { window.fixture.failSave = true; });
    await button('Save changes').click();
    await page.getByRole('alert').filter({ hasText: 'Your changes are kept' }).waitFor();
    assert.equal(await input('Command').inputValue(), 'unsaved-draft', 'server failure retains command draft');
    assert.equal(await input('Argument 1').inputValue(), '--draft', 'server failure retains arguments draft');
    assert.equal(await input('Value for SYNTHETIC_TOKEN').inputValue(), 'dummy-replacement', 'server failure retains replacement secret draft');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].command), 'synthetic-mcp', 'failed save does not alter saved config');
    await page.evaluate(() => { window.fixture.failSave = false; window.fixture.revision = 'external-revision'; });
    await button('Save changes').click();
    await page.waitForFunction(() => window.fixture.saves.length === 4);
    await page.getByRole('alert').filter({ hasText: 'configuration changed elsewhere' }).waitFor();
    assert.equal(await input('Command').inputValue(), 'unsaved-draft', 'revision conflict retains draft');
    assert.equal(await page.evaluate(() => window.fixture.saves[3].revision), 'revision-2', 'editor sends its original revision, never a guessed fresh one');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].command), 'synthetic-mcp', 'stale revision cannot overwrite config');
    await button('Cancel').click();
    await button('Refresh').click();
    await button('Edit synthetic_docs').click();
    assert.equal(await input('Command').inputValue(), 'synthetic-mcp', 'cancel discards failed draft, not saved config');
    await input('Command').fill('cancelled-command');
    await button('Cancel').click();
    assert.equal(await page.evaluate(() => window.fixture.saves.length), 4, 'cancel never saves');
    await button('Delete synthetic_docs').click();
    await page.getByText('Delete server synthetic_docs?', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.deletes.length), 0, 'opening confirmation does not delete');
    assert.equal(await page.evaluate(() => window.fixture.servers.length), 1, 'server survives until explicit confirmation');
    await button('Cancel').click();
    assert.equal(await page.evaluate(() => window.fixture.servers.length), 1, 'cancelled deletion keeps server');
    await button('Delete synthetic_docs').click();
    await fits();
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-manager-${width}-${mode}.png'), fullPage: true });
    await button('Delete synthetic_docs').last().click();
    await page.getByText('Server deleted', { exact: true }).waitFor();
    await page.getByText('No managed servers yet', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers), [], 'explicit confirmation removes server');
    assert.deepEqual(await page.evaluate(() => window.fixture.deletes), [{ id: '11111111-1111-4111-8111-111111111111', revision: 'external-revision' }], 'delete uses refreshed revision');
    await button('Add server').click();
    await input('Server name').fill('cancelled_add');
    await button('Cancel').click();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers), [], 'cancelled Add never creates');
    assert.equal(await page.evaluate(() => window.fixture.saves.length), 4, 'cancelled Add never submits');
  `, width, mode);
});

browserTest("shows loading and independent list/provider failures, then recovers through explicit Refresh", { timeout: 60000 }, async () => {
  await runBrowser(`
    await fits();
    await page.evaluate(() => { window.fixture.failList = true; window.fixture.holdList = false; window.fixture.releaseList(); });
    await page.getByRole('alert').filter({ hasText: 'Unable to load MCP servers' }).waitFor();
    assert.equal(await button('Add server').isDisabled(), true, 'failed initial list cannot create a revisionless draft');
    await page.evaluate(() => { window.fixture.failList = false; window.fixture.failProviders = true; });
    await button('Refresh').click();
    await page.getByText('No managed servers yet', { exact: true }).waitFor();
    await page.getByRole('alert').filter({ hasText: 'Unable to load providers' }).waitFor();
    await page.evaluate(() => { window.fixture.failProviders = false; });
    await button('Refresh').click();
    await page.getByRole('alert').waitFor({ state: 'detached' });
    await button('Add server').click();
    await input('Claude Code').waitFor();
    assert.equal(await input('Claude Code').isDisabled(), false, 'Refresh recovers providers without remounting the screen');
    await button('Cancel').click();
    await page.evaluate(() => window.fixture.registration.commands[0].onSelect({ openScreen: value => { window.fixture.commandOpened = value; } }));
    assert.deepEqual(await page.evaluate(() => window.fixture.commandOpened), { screenId: 'mcp-manager' }, 'command center opens the same contributed screen');
    assert.equal(await page.evaluate(() => window.fixture.registration.commands[0].icon), 'Plug', 'command center uses Plug too');
    await page.evaluate(() => window.fixture.cleanup());
    assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(window.fixture.registration).map(([key, values]) => [key, values.length]))), { screens: 0, sidebar: 0, commands: 0 }, 'cleanup releases all contributions');
  `, 390, "dark");
});

browserTest.each([
  { label: "an empty argument", args: [""] },
  { label: "a newline inside one argument", args: ["first\nsecond"] },
])("preserves $label when only the server name changes", { timeout: 60000 }, async ({ args }) => {
  await runBrowser(`
    await page.evaluate(args => {
      window.fixture.servers = [{ id: '22222222-2222-4222-8222-222222222222', name: 'seeded_args', enabled: false, providers: [], transport: 'stdio', command: 'synthetic-mcp', args, url: '', env: {}, headers: {} }];
      window.fixture.holdList = false;
      window.fixture.releaseList();
    }, ${JSON.stringify(args)});
    await button('Edit seeded_args').click();
    await input('Server name').fill('renamed_args');
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers[0].args), ${JSON.stringify(args)}, 'metadata-only name edit preserves the exact saved argument array');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].name), 'renamed_args', 'metadata edit is actually committed');
    await button('Edit renamed_args').click();
    assert.equal(await input('Argument 1').inputValue(), ${JSON.stringify(args[0])}, 'reopened argument field preserves the complete value');
    await fits();
  `, 390, "dark");
});

browserTest("rejects enabled servers without a provider before submitting and allows correction", { timeout: 60000 }, async () => {
  await runBrowser(`
    await page.evaluate(() => { window.fixture.holdList = false; window.fixture.releaseList(); });
    await button('Add server').click();
    await input('Server name').fill('needs_provider');
    await input('Command').fill('synthetic-mcp');
    await input('Enabled').click();
    await button('Save changes').click();
    await page.getByRole('alert').filter({ hasText: 'Choose at least one provider' }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.saves.length), 0, 'enabled server without provider is rejected before RPC');
    assert.equal(await input('Server name').inputValue(), 'needs_provider', 'validation preserves name');
    await input('Claude Code').click();
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers[0].providers), ['claude'], 'selecting a provider fixes validation');
  `, 390, "dark");
});

browserTest("rejects duplicate names without changing the existing server", { timeout: 60000 }, async () => {
  await runBrowser(`
    await page.evaluate(() => {
      window.fixture.servers = [{ id: '22222222-2222-4222-8222-222222222222', name: 'existing_name', enabled: false, providers: [], transport: 'stdio', command: 'original-command', args: [], url: '', env: {}, headers: {} }];
      window.fixture.holdList = false; window.fixture.releaseList();
    });
    await button('Edit existing_name').waitFor();
    await button('Add server').click();
    await input('Server name').fill('existing_name');
    await input('Command').fill('duplicate-command');
    await button('Save changes').click();
    await page.getByRole('alert').filter({ hasText: 'Choose a unique server name' }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.saves.length), 0, 'duplicate name is rejected before RPC');
    assert.equal(await page.evaluate(() => window.fixture.servers.length), 1, 'duplicate never creates a second server');
    assert.equal(await page.evaluate(() => window.fixture.servers[0].command), 'original-command', 'duplicate never overwrites original');
    await input('Server name').fill('unique_name');
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.servers.length), 2, 'unique corrected name creates a second server');
  `, 390, "light");
});

browserTest("treats HTTP header names case-insensitively and keeps the draft for correction", { timeout: 60000 }, async () => {
  await runBrowser(`
    await page.evaluate(() => { window.fixture.holdList = false; window.fixture.releaseList(); });
    await button('Add server').click();
    await input('Server name').fill('header_validation');
    await page.getByRole('radio', { name: 'HTTP', exact: true }).click();
    await input('Server URL').fill('https://example.invalid/mcp');
    await button('Add header').click();
    await input('Headers key').fill('X-Synthetic-Key');
    await input('Value for X-Synthetic-Key').fill('dummy-first');
    await button('Add header').click();
    await input('Headers key').nth(1).fill('x-synthetic-key');
    await input('Value for x-synthetic-key').fill('dummy-second');
    await button('Save changes').click();
    await page.getByRole('alert').filter({ hasText: 'header keys are case-insensitive' }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.saves.length), 0, 'case-only duplicate is rejected before RPC');
    assert.equal(await input('Value for X-Synthetic-Key').inputValue(), 'dummy-first', 'duplicate validation preserves first header draft');
    assert.equal(await input('Value for x-synthetic-key').inputValue(), 'dummy-second', 'duplicate validation preserves second header draft');
    await button('Remove headers key x-synthetic-key').click();
    await button('Save changes').click();
    await page.getByText('Server saved', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.servers[0].headers), { 'X-Synthetic-Key': 'dummy-first' }, 'removing duplicate preserves the intended header');
  `, 390, "light");
});
