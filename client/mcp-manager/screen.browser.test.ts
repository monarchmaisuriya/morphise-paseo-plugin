import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

const browserTest = it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE);

async function runBrowser(checks: string, width = 1280, mode = "dark") {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerMcpManagerClient } from '${root}/client/mcp-manager/register';
import { mcpOverviewSchema } from '${root}/shared/mcp-config';
const server = (name, extra = {}) => ({ name, transport: 'stdio', command: 'npx', args: ['-y', name], url: '', envKeys: [], headerKeys: [], enabled: true, canToggle: true, editable: true, extraKeys: [], ...extra });
const fixture = window.fixture = {
  host: 'host-a', opened: null, calls: [], toasts: [], fail: null, hold: false, revision: 1, moved: false,
  overview: {
    'host-a': () => ({ scannedAt: 's', backupDirectory: '~/.paseo/plugin-data/morphise/mcp-backups', notices: [],
      legacy: fixture.moved ? null : { revision: 'legacy-1', servers: [{ id: 'l1', name: 'old_events', transport: 'sse', enabled: true, providers: ['claude', 'codex'] }, { id: 'l2', name: 'loose', transport: 'stdio', enabled: false, providers: [] }] },
      providers: [
        { id: 'claude', label: 'Claude Code', available: true, supported: true, transports: ['stdio', 'http', 'sse'], notices: ['Claude stores on/off per project.'], sources: [
          { id: 'claude-user', label: '~/.claude.json', state: 'ok', writable: true, revision: 'r' + fixture.revision, toggleRevision: 'r' + fixture.revision, servers: [
            server('docs', { envKeys: ['TOKEN'], canToggle: true, enabled: true }),
            server('remote', { transport: 'http', command: '', args: [], url: 'https://example.invalid/mcp', headerKeys: ['Authorization'], canToggle: false, enabled: null, extraKeys: ['timeout'] }),
          ] },
          { id: 'claude-second', label: '~/.claude/alt.json', state: 'absent', writable: true, revision: 'absent', toggleRevision: 'absent', servers: [] },
        ] },
        { id: 'codex', label: 'Codex', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
          { id: 'codex-user', label: '~/.codex/config.toml', state: 'ok', writable: true, revision: 'c' + fixture.revision, toggleRevision: 'c' + fixture.revision, servers: [server('search', { enabled: false }), server('odd', { transport: 'unknown', editable: false, canToggle: true })] },
        ] },
        { id: 'pi', label: 'Pi', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
          { id: 'pi-user', label: '~/.pi/agent/mcp.json', state: 'invalid', writable: false, revision: 'x', toggleRevision: 'x', servers: [] },
        ] },
        { id: 'acp', label: 'Custom ACP agent', available: true, supported: false, transports: [], notices: ['Managing MCP servers is not supported for this provider.'], sources: [] },
      ] }),
    'host-b': () => ({ scannedAt: 's', backupDirectory: '~/b', notices: [], legacy: null, providers: [
      { id: 'codex', label: 'Codex', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
        { id: 'codex-user', label: '~/.codex/config.toml', state: 'ok', writable: true, revision: 'b', toggleRevision: 'b', servers: [server('host_b_only')] }] }] }),
  },
};
fixture.rpc = async (contract, input, host) => {
  contract.input.parse(input);
  fixture.calls.push({ name: contract.name, host, input: structuredClone(input) });
  if (fixture.hold) await new Promise(resolve => { fixture.release = resolve; });
  if (fixture.fail === contract.name) throw Error('The configuration file changed elsewhere. Refresh and try again.');
  if (fixture.fail === contract.name + ':path') throw Error('EACCES: permission denied, open /Users/secret-path-canary/.claude.json');
  if (contract.name === 'mcp.config.list') return mcpOverviewSchema.parse(fixture.overview[host]());
  if (contract.name === 'mcp.config.signin') return { url: 'https://example.invalid/authorize?redirect_uri=http%3A%2F%2Flocalhost%3A1%2Fcb' };
  if (contract.name === 'mcp.config.status') return host === 'host-a' ? { providers: { claude: { docs: 'connected', remote: 'needs-auth' }, codex: { search: 'disabled' } } } : { providers: {} };
  if (contract.name === 'mcp.config.move') { fixture.moved = true; return { results: [{ server: 'old_events', provider: 'Claude Code', moved: true, reason: 'Added to ~/.claude.json.' }, { server: 'old_events', provider: 'Codex', moved: false, reason: 'Codex does not support SSE servers.' }] }; }
  fixture.revision++;
  return contract.name === 'mcp.config.legacy.delete' ? { revision: 'next', notice: 'Saved server deleted.' } : { revision: 'next' };
};
const screens = [], sidebar = [], commands = [];
const add = collection => contribution => { collection.push(contribution); return () => collection.splice(collection.indexOf(contribution), 1); };
registerMcpManagerClient({ addScreen: add(screens), addSidebarHeaderItem: add(sidebar), addCommandCenterItem: add(commands) });
const dark = { surface0: '#141414', surface1: '#242424', surface2: '#333333', foreground: '#eeeeee', foregroundMuted: '#bbbbbb', border: '#666666', accent: '#88bbff', accentForeground: '#111111', statusSuccess: '#77cc99', statusWarning: '#ffcc66', statusDanger: '#ff8888' };
const light = { ...dark, surface0: '#ffffff', surface1: '#f5f5f5', surface2: '#eeeeee', foreground: '#111111', foregroundMuted: '#555555', border: '#cccccc', accent: '#2255aa', accentForeground: '#ffffff', statusDanger: '#aa2222' };
const colors = ${JSON.stringify(mode)} === 'dark' ? dark : light;
window.fixtureColor = colors.foreground;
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
  const client = `import { useCallback } from 'react';export async function openExternalUrl(url) { window.fixture.opened_urls = [...(window.fixture.opened_urls ?? []), url]; }export function useRpc(contract) { const host = window.fixture.host; return useCallback(async input => contract.output.parseAsync(await window.fixture.rpc(contract, input, host)), [contract, host]); }`;
  // Only host services are faked: the registered screen, UI kit and React Native Web are real.
  const host = `
import React from 'react';
import { View, Text as BaseText, TextInput, Switch, Pressable } from 'react-native';
export { TextInput };
const Text = ({style, ...props}) => <BaseText {...props} style={[{color: window.fixtureColor}, style]}/>;
export const Icon = ({name, size = 16, color}) => <svg aria-hidden="true" data-icon={name} width={size} height={size}><path d="M2 2L12 12" stroke={color}/></svg>;
export const ProviderIcon = ({provider, size = 16, color}) => <svg aria-hidden="true" data-provider={provider} data-color={color ?? 'unset'} width={size} height={size}/>;
export const SettingsSection = ({title, info, trailing, children}) => <View accessibilityRole="group" accessibilityLabel={title} style={{gap: 8}}><View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32}}><Text style={{fontWeight: '500'}}>{title}</Text>{trailing}</View>{info ? <Text>{info}</Text> : null}{children}</View>;
export const SettingsCard = ({children}) => <View style={{borderWidth: 1, borderColor: '#666', borderRadius: 12}}>{children}</View>;
export const SettingsRow = ({label, hint, error, children}) => <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', padding: 12, gap: 8}}><View style={{flexGrow: 1, flexShrink: 1, flexBasis: 160}}><Text>{label}</Text>{hint ? <Text>{hint}</Text> : null}{error ? <Text accessibilityRole="alert">{error}</Text> : null}</View>{children}</View>;
const Modal = ({title, icon, open, onOpenChange, children}) => open ? <View accessibilityRole="dialog" accessibilityLabel={title} style={{position: 'fixed', inset: 0, background: 'inherit', display: 'flex', flexDirection: 'column'}}>{icon}<Text>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => onOpenChange(false)}><Text>x</Text></Pressable>{children}</View> : null;
Modal.Content = ({children, contentContainerStyle}) => <View style={[{flex: 1, minHeight: 0}, contentContainerStyle]}>{children}</View>;
export { Modal };
export const useToast = () => ({ show: (message) => { window.fixture.toasts.push(message); }, error: (message) => { window.fixture.toasts.push('error: ' + message); } });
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
    const text = value => page.getByText(value, { exact: true });
    const tab = name => page.getByRole('tab', { name });
    const dialog = () => page.getByRole('dialog');
    const provider = async name => { if (${width} < 600 && await button('All providers').count()) await button('All providers').click(); await tab(name).click(); };
    const calls = name => page.evaluate(name => window.fixture.calls.filter(call => call.name === name).map(call => call.input), name);
    const fits = async () => {
      const bounds = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, controls: [...document.querySelectorAll('[role="button"],[role="radio"],[role="switch"],input,textarea')].filter(node => node.getClientRects().length).map(node => { const box = node.getBoundingClientRect(); return { label: node.getAttribute('aria-label'), left: box.left, right: box.right }; }) }));
      assert.ok(bounds.document <= bounds.viewport, 'document fits ${width}px ${mode}: ' + JSON.stringify(bounds));
      assert.ok(bounds.controls.every(box => box.left >= -1 && box.right <= bounds.viewport + 1), 'controls fit viewport: ' + JSON.stringify(bounds));
    };
    await button('MCP servers').click();
    if (${width} < 600) { await tab('Claude Code').waitFor(); await tab('Claude Code').click(); }
    await text('docs').waitFor();
    ${checks}
    await fits();
    assert.deepEqual(requests, [], 'synthetic host never contacts network services');
    assert.deepEqual(errors, [], 'registered React Native Web screen has no browser errors');
    console.log('PASS MCP config ${width} ${mode}');
  } catch (error) {
    console.error('Diagnostics:', JSON.stringify(await page.evaluate(() => ({ calls: window.fixture?.calls, alerts: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent) }))));
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain(`PASS MCP config ${width} ${mode}`);
}

browserTest.each([
  { width: 1280, mode: "dark" },
  { width: 390, mode: "dark" },
  { width: 1280, mode: "light" },
  { width: 390, mode: "light" },
])("lists providers beside their servers, grouped by file, at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
  await runBrowser(`
    assert.equal(await page.getByRole('radio', { name: 'Managed' }).count(), 0, 'no Inventory/Managed tabs');
    assert.equal(await page.getByRole('group', { name: 'Claude Code' }).isVisible(), true, 'provider is the section title, as in Paseo settings');
    assert.equal(await text('Only the first 100 project folders are shown.').count(), 0, 'no project scanning notice');
    await page.getByLabel('Status: Connected').waitFor();
    assert.equal(await page.getByLabel('Status: Connected').locator('[data-icon="CircleCheck"]').count(), 1, 'status has an icon');
    assert.equal(await page.getByLabel('Status: Connected').innerText(), 'Connected', 'and a short label');
    assert.equal(await page.getByLabel('Status: Sign in needed').count(), 1);
    const toggle = await page.getByRole('switch', { name: 'docs on' }).boundingBox();
    assert.ok(toggle && toggle.width <= 30 && toggle.height <= 18, 'switch is the compact size: ' + JSON.stringify(toggle));
    assert.equal(await button('Sign in to docs').count(), 0, 'no sign-in for a connected server');
    await button('Sign in to remote').click();
    await page.waitForFunction(() => window.fixture.opened_urls?.length === 1);
    assert.deepEqual(await calls('mcp.config.signin'), [{ provider: 'claude', name: 'remote' }]);
    assert.ok((await page.evaluate(() => window.fixture.opened_urls[0])).startsWith('https://example.invalid/authorize'), 'the provider link opens in the browser');
    assert.match(await page.locator('body').innerText(), /Local · npx -y docs · 1 secret/, 'one-line summary per server');
    assert.equal(await page.getByRole('switch', { name: 'docs on' }).isChecked(), true, 'Claude servers have a switch');
    assert.equal(await text('remote on').count(), 0, 'no switch where the file offers none');
    assert.equal(await button('Edit docs').isVisible(), true);
    assert.equal(await button('Add server to Claude Code').isVisible(), true, 'one primary action');
    assert.doesNotMatch(await page.locator('body').innerHTML(), /TOKEN|Authorization/, 'secret key names are counted, not listed in rows');
    if (${width} < 600) await button('All providers').click();
    const iconColors = await page.evaluate(() => [...document.querySelectorAll('[data-provider]')].map(node => node.getAttribute('data-color')));
    assert.ok(iconColors.length >= 4 && iconColors.every(color => color && color !== 'unset'), 'every provider icon is tinted from the theme: ' + JSON.stringify(iconColors));
    if (${width} < 600) await tab('Claude Code').click();
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-config-${width}-${mode}.png'), fullPage: true });
    await provider('Codex');
    await text('search').waitFor();
    assert.equal(await page.getByRole('switch', { name: 'search on' }).isChecked(), false, 'switched-off server shows off');
    assert.equal(await page.getByLabel(/^Status:/).count(), 0, 'a switched-off server shows no status word');
    assert.equal(await text('Unrecognized · npx -y odd · edit in the file').isVisible(), true, 'unrecognized entry explained');
    assert.equal(await button('Edit odd').count(), 0);
    await provider('Pi');
    await page.getByRole('alert').filter({ hasText: 'This file could not be parsed. Fix it in an editor, then refresh' }).waitFor();
    assert.equal(await button('Add server to Pi').count(), 0, 'no add when no file is writable');
    await provider('Custom ACP agent');
    await text('Managing MCP servers is not supported for this provider').waitFor();
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-config-unsupported-${width}-${mode}.png'), fullPage: true });
  `, width, mode);
});

browserTest("adds a server in a dialog, keeps saved secrets and edits with key-only retention", { timeout: 60000 }, async () => {
  await runBrowser(`
    await button('Add server to Claude Code').click();
    await dialog().waitFor();
    assert.notEqual(await dialog().locator('[data-provider]').getAttribute('data-color'), 'unset', 'dialog provider icon is tinted from the theme');
    await input('Name').fill('team');
    await page.getByRole('button', { name: /^File:/ }).click();
    await page.getByRole('radio', { name: '~/.claude/alt.json' }).click();
    await page.getByRole('radio', { name: 'SSE', exact: true }).click();
    await input('URL').fill('\${API}/sse');
    await button('Add header').click();
    await input('Headers key').fill('Authorization');
    await input('Value for Authorization').fill('dummy-header');
    assert.equal(await input('Value for Authorization').getAttribute('type'), 'password', 'secret values are masked');
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-config-editor-390.png'), fullPage: true });
    await button('Add server').click();
    await page.waitForFunction(() => window.fixture.toasts.includes('Server saved'));
    assert.equal(await dialog().count(), 0, 'dialog closes on save');
    assert.deepEqual(await calls('mcp.config.save'), [{ provider: 'claude', sourceId: 'claude-second', revision: 'absent', name: 'team', server: { transport: 'sse', command: '', args: [], url: '\${API}/sse', env: {}, headers: { Authorization: 'dummy-header' } } }]);
    await button('Edit remote').click();
    assert.equal(await text('Saved to ~/.claude.json').count(), 0, 'editing shows no file picker');
    assert.match(await dialog().innerText(), /Other settings in the file are kept: timeout/);
    assert.equal(await input('URL').inputValue(), 'https://example.invalid/mcp');
    assert.equal(await input('Value for Authorization').inputValue(), '', 'saved secret never sent to the editor');
    await input('URL').fill('https://example.invalid/v2');
    await button('Save').click();
    await page.getByRole('alert').filter({ hasText: 'The connection changed, so re-enter or remove the saved values' }).waitFor();
    await input('Value for Authorization').fill('dummy-new');
    await button('Save').click();
    await page.waitForFunction(() => window.fixture.calls.filter(call => call.name === 'mcp.config.save').length === 2);
    assert.deepEqual((await calls('mcp.config.save'))[1], { provider: 'claude', sourceId: 'claude-user', revision: 'r2', originalName: 'remote', name: 'remote', server: { transport: 'http', command: '', args: [], url: 'https://example.invalid/v2', env: {}, headers: { Authorization: 'dummy-new' } } });
    await button('Edit docs').click();
    assert.equal(await input('Arguments').inputValue(), '-y\\ndocs', 'arguments shown one per line');
    await button('Save').click();
    await page.waitForFunction(() => window.fixture.calls.filter(call => call.name === 'mcp.config.save').length === 3);
    assert.deepEqual((await calls('mcp.config.save'))[2].server, { transport: 'stdio', command: 'npx', args: ['-y', 'docs'], url: '', env: { TOKEN: null }, headers: {} }, 'unchanged secret is kept by key');
  `);
});

browserTest("switches, deletes with a second press, and shows refused writes without raw error text", { timeout: 60000 }, async () => {
  await runBrowser(`
    await provider('Codex');
    await page.getByRole('switch', { name: 'search on' }).click();
    await page.waitForFunction(() => window.fixture.toasts.includes('Change saved'));
    assert.deepEqual(await calls('mcp.config.toggle'), [{ provider: 'codex', sourceId: 'codex-user', revision: 'c1', name: 'search', enabled: true }]);
    await button('Delete search').click();
    assert.equal(await calls('mcp.config.delete').then(list => list.length), 0, 'first press only arms');
    await page.evaluate(() => { window.fixture.fail = 'mcp.config.delete'; });
    await button('Press again to delete search').click();
    await page.waitForFunction(() => window.fixture.toasts.includes('error: The configuration file changed elsewhere. Refresh and try again'));
    await page.evaluate(() => { window.fixture.fail = 'mcp.config.toggle:path'; });
    await page.getByRole('switch', { name: 'search on' }).click();
    await page.waitForFunction(() => window.fixture.toasts.includes('error: The change was not saved. Refresh and try again'));
    assert.doesNotMatch(JSON.stringify(await page.evaluate(() => window.fixture.toasts)) + await page.locator('body').innerHTML(), /secret-path-canary/, 'raw file system errors never shown');
  `);
});

browserTest("moves and deletes servers from an earlier Morphise version", { timeout: 60000 }, async () => {
  await runBrowser(`
    assert.equal(await page.getByRole('group', { name: 'Servers from an earlier Morphise version' }).isVisible(), true);
    assert.equal(await text('claude, codex').isVisible(), true);
    assert.equal(await button('Delete saved server old_events').count(), 0, 'assigned servers are moved, not deleted');
    await button('Delete saved server loose').click();
    await page.waitForFunction(() => window.fixture.toasts.includes('Saved server deleted.'));
    assert.deepEqual(await calls('mcp.config.legacy.delete'), [{ id: 'l2', revision: 'legacy-1' }]);
    await button('Move into provider files').click();
    await text('old_events → Codex').waitFor();
    assert.equal(await page.getByRole('alert').filter({ hasText: 'Codex does not support SSE servers.' }).isVisible(), true);
    assert.equal(await text('Added to ~/.claude.json.').isVisible(), true);
    assert.deepEqual(await calls('mcp.config.move'), [{ revision: 'legacy-1' }]);
  `);
});

browserTest("isolates hosts and drops an open editor when the host changes", { timeout: 60000 }, async () => {
  await runBrowser(`
    await button('Edit docs').click();
    await input('Command').fill('draft-command');
    await page.evaluate(() => window.fixture.switchHost('host-b'));
    await text('host_b_only').waitFor();
    assert.equal(await text('docs').count(), 0, 'host B never shows host A servers');
    assert.equal(await dialog().count(), 0, 'host A editor does not follow to host B');
  `);
});
