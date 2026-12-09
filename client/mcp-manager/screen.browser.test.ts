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
import { mcpOverviewSchema } from '${root}/shared/mcp-config';
const server = (name, extra = {}) => ({ name, transport: 'stdio', command: 'npx', args: ['-y', name], url: '', envKeys: [], headerKeys: [], enabled: true, canToggle: true, editable: true, extraKeys: [], ...extra });
const fixture = window.fixture = {
  host: 'host-a', opened: null, calls: [], fail: null, hold: false, revision: 1, moved: false,
  overview: {
    'host-a': () => ({ scannedAt: 's', backupDirectory: '~/.paseo/plugin-data/morphise/mcp-backups', notices: [],
      legacy: fixture.moved ? null : { revision: 'legacy-1', servers: [{ id: 'l1', name: 'old_events', transport: 'sse', enabled: true, providers: ['claude', 'codex'] }, { id: 'l2', name: 'loose', transport: 'stdio', enabled: false, providers: [] }] },
      providers: [
        { id: 'claude', label: 'Claude Code', available: true, supported: true, transports: ['stdio', 'http', 'sse'], notices: ['Claude stores on/off per project.'], sources: [
          { id: 'claude-user', label: '~/.claude.json', scope: 'user', state: 'ok', writable: true, revision: 'r' + fixture.revision, toggleRevision: 'r' + fixture.revision, servers: [
            server('docs', { envKeys: ['TOKEN'], canToggle: false, enabled: null }),
            server('remote', { transport: 'http', command: '', args: [], url: 'https://example.invalid/mcp', headerKeys: ['Authorization'], canToggle: false, enabled: null, extraKeys: ['timeout'] }),
          ] },
          { id: 'claude-project', label: '~/repo/.mcp.json', scope: 'project', state: 'absent', writable: true, revision: 'absent', toggleRevision: 'absent', servers: [] },
        ] },
        { id: 'codex', label: 'Codex', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
          { id: 'codex-user', label: '~/.codex/config.toml', scope: 'user', state: 'ok', writable: true, revision: 'c' + fixture.revision, toggleRevision: 'c' + fixture.revision, servers: [server('search', { enabled: false }), server('odd', { transport: 'unknown', editable: false, canToggle: true })] },
        ] },
        { id: 'pi', label: 'Pi', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
          { id: 'pi-user', label: '~/.pi/agent/mcp.json', scope: 'user', state: 'invalid', writable: false, revision: 'x', toggleRevision: 'x', servers: [] },
        ] },
        { id: 'acp', label: 'Custom ACP agent', available: true, supported: false, transports: [], notices: ['Managing MCP servers is not supported for this provider.'], sources: [] },
      ] }),
    'host-b': () => ({ scannedAt: 's', backupDirectory: '~/b', notices: [], legacy: null, providers: [
      { id: 'codex', label: 'Codex', available: true, supported: true, transports: ['stdio', 'http'], notices: [], sources: [
        { id: 'codex-user', label: '~/.codex/config.toml', scope: 'user', state: 'ok', writable: true, revision: 'b', toggleRevision: 'b', servers: [server('host_b_only')] }] }] }),
  },
};
fixture.rpc = async (contract, input, host) => {
  contract.input.parse(input);
  fixture.calls.push({ name: contract.name, host, input: structuredClone(input) });
  if (fixture.hold) await new Promise(resolve => { fixture.release = resolve; });
  if (fixture.fail === contract.name) throw Error('The configuration file changed elsewhere. Refresh and try again.');
  if (fixture.fail === contract.name + ':path') throw Error('EACCES: permission denied, open /Users/secret-path-canary/.claude.json');
  if (contract.name === 'mcp.config.list') return mcpOverviewSchema.parse(fixture.overview[host]());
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
    const calls = name => page.evaluate(name => window.fixture.calls.filter(call => call.name === name).map(call => call.input), name);
    const fits = async () => {
      const bounds = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, controls: [...document.querySelectorAll('[role="button"],[role="radio"],[role="switch"],input,textarea')].filter(node => node.getClientRects().length).map(node => { const box = node.getBoundingClientRect(); return { label: node.getAttribute('aria-label'), left: box.left, right: box.right }; }) }));
      assert.ok(bounds.document <= bounds.viewport, 'document fits ${width}px ${mode}: ' + JSON.stringify(bounds));
      assert.ok(bounds.controls.every(box => box.left >= -1 && box.right <= bounds.viewport + 1), 'controls fit viewport: ' + JSON.stringify(bounds));
    };
    await button('MCP servers').click();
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
])("shows one list per provider with every file's servers and states at $width px in $mode mode", { timeout: 60000 }, async ({ width, mode }) => {
  await runBrowser(`
    assert.equal(await page.getByRole('radio', { name: 'Managed' }).count(), 0, 'no Inventory/Managed tabs');
    for (const label of ['Claude Code', 'Codex', 'Pi', 'Custom ACP agent']) assert.equal(await text(label).isVisible(), true, label + ' group shown');
    assert.equal(await text('2 servers').count(), 2, 'server counts per provider');
    assert.equal(await text('~/.claude.json · User').isVisible(), true, 'source file and scope shown');
    assert.equal(await text('No file yet. Adding a server creates it.').isVisible(), true, 'absent project file explained');
    assert.equal(await text('Could not parse; not editable.').isVisible(), true, 'invalid file explained');
    assert.equal(await text('Managing MCP servers is not supported for this provider.').isVisible(), true, 'unsupported provider explained');
    assert.equal(await text('Keys: TOKEN').isVisible(), true, 'secret key names shown');
    assert.equal(await text('npx -y docs').isVisible(), true, 'command shown');
    assert.equal(await text('Also set in the file and kept unchanged: timeout').count(), 0, 'extra keys only inside the editor');
    assert.equal(await input('search on').isChecked(), false, 'switched-off server shows off');
    assert.equal(await input('docs on').count(), 0, 'no switch where the provider keeps on/off elsewhere');
    assert.equal(await button('Edit odd in Codex').count(), 0, 'unrecognized entries cannot be edited');
    assert.equal(await button('Delete odd from Codex').isVisible(), true, 'unrecognized entries can still be deleted');
    assert.equal(await button('Add server to Custom ACP agent').count(), 0, 'no add for unsupported providers');
    assert.equal(await button('Add server to Pi').count(), 0, 'no add when no file is writable');
    if (process.env.MORPHISE_SCREENSHOTS) await page.screenshot({ path: require('node:path').join(process.env.MORPHISE_SCREENSHOTS, 'mcp-config-${width}-${mode}.png'), fullPage: true });
  `, width, mode);
});

browserTest("adds a server to the chosen file, keeps saved secrets and edits with key-only retention", { timeout: 60000 }, async () => {
  await runBrowser(`
    await button('Add server to Claude Code').click();
    await input('~/repo/.mcp.json').click();
    await input('Server name').fill('team');
    await page.getByRole('radio', { name: 'SSE', exact: true }).click();
    await input('Server URL').fill('\${API}/sse');
    await button('Add header').click();
    await input('Headers key').fill('Authorization');
    await input('Value for Authorization').fill('dummy-header');
    assert.equal(await input('Value for Authorization').getAttribute('type'), 'password', 'secret values are masked');
    await button('Save changes').click();
    await text('Server saved. A backup of the previous file was kept.').waitFor();
    assert.deepEqual(await calls('mcp.config.save'), [{ provider: 'claude', sourceId: 'claude-project', revision: 'absent', name: 'team', server: { transport: 'sse', command: '', args: [], url: '\${API}/sse', env: {}, headers: { Authorization: 'dummy-header' } } }]);
    await button('Edit remote in Claude Code').click();
    assert.equal(await text('Also set in the file and kept unchanged: timeout').isVisible(), true, 'extra fields named in editor');
    assert.equal(await input('Server URL').inputValue(), 'https://example.invalid/mcp');
    assert.equal(await input('Value for Authorization').inputValue(), '', 'saved secret never sent to the editor');
    await input('Server URL').fill('https://example.invalid/v2');
    await button('Save changes').click();
    await text('Changing connection details requires replacing or removing saved values.').waitFor();
    await input('Value for Authorization').fill('dummy-new');
    await button('Save changes').click();
    await text('Server saved. A backup of the previous file was kept.').waitFor();
    const saves = await calls('mcp.config.save');
    assert.deepEqual(saves[1], { provider: 'claude', sourceId: 'claude-user', revision: 'r2', originalName: 'remote', name: 'remote', server: { transport: 'http', command: '', args: [], url: 'https://example.invalid/v2', env: {}, headers: { Authorization: 'dummy-new' } } });
    await button('Edit docs in Claude Code').click();
    await button('Save changes').click();
    await text('Server saved. A backup of the previous file was kept.').waitFor();
    assert.deepEqual((await calls('mcp.config.save'))[2].server.env, { TOKEN: null }, 'unchanged secret is kept by key');
  `);
});

browserTest("switches, deletes with confirmation, and shows refused writes without raw error text", { timeout: 60000 }, async () => {
  await runBrowser(`
    await input('search on').click();
    await text('Change saved. A backup of the previous file was kept.').waitFor();
    assert.deepEqual(await calls('mcp.config.toggle'), [{ provider: 'codex', sourceId: 'codex-user', revision: 'c1', name: 'search', enabled: true }]);
    await button('Delete search from Codex').click();
    await text('Delete search from ~/.codex/config.toml?').waitFor();
    await page.evaluate(() => { window.fixture.fail = 'mcp.config.delete'; });
    await button('Delete search').click();
    await page.getByRole('alert').filter({ hasText: 'The configuration file changed elsewhere. Refresh and try again.' }).waitFor();
    await page.evaluate(() => { window.fixture.fail = 'mcp.config.toggle:path'; });
    await input('search on').click();
    await page.getByRole('alert').filter({ hasText: 'The change was not saved. Refresh and try again.' }).waitFor();
    assert.doesNotMatch(await page.locator('body').innerHTML(), /secret-path-canary/, 'raw file system errors never rendered');
  `);
});

browserTest("moves earlier Morphise servers and reports skipped providers", { timeout: 60000 }, async () => {
  await runBrowser(`
    assert.equal(await text('Servers saved by an earlier Morphise version').isVisible(), true);
    assert.equal(await text('old_events: claude, codex').isVisible(), true);
    await button('Move into provider files').click();
    await text('old_events to Codex: Skipped. Codex does not support SSE servers.').waitFor();
    assert.equal(await text('old_events to Claude Code: Moved. Added to ~/.claude.json.').isVisible(), true);
    assert.deepEqual(await calls('mcp.config.move'), [{ revision: 'legacy-1' }]);
  `);
});

browserTest("deletes an unassigned earlier server from the banner", { timeout: 60000 }, async () => {
  await runBrowser(`
    assert.equal(await text('loose: Not assigned to any provider').isVisible(), true);
    assert.equal(await button('Delete saved server old_events').count(), 0, 'assigned servers are moved, not deleted');
    await page.evaluate(() => { window.fixture.legacyNotice = true; });
    await button('Delete saved server loose').click();
    await text('Saved server deleted.').waitFor();
    assert.deepEqual(await calls('mcp.config.legacy.delete'), [{ id: 'l2', revision: 'legacy-1' }]);
  `);
});

browserTest("isolates hosts and drops an open editor when the host changes", { timeout: 60000 }, async () => {
  await runBrowser(`
    await button('Edit docs in Claude Code').click();
    await input('Command').fill('draft-command');
    await page.evaluate(() => window.fixture.switchHost('host-b'));
    await text('host_b_only').waitFor();
    assert.equal(await text('docs').count(), 0, 'host B never shows host A servers');
    assert.equal(await input('Command').count(), 0, 'host A editor does not follow to host B');
  `);
});
