import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

const browserTest = it.skipIf(!process.env.MORPHISE_UI_RUNTIME || !process.env.PLAYWRIGHT_MODULE);

// The registered Cleaner screen in React Native Web: only the host (its RPCs, Modal and toasts) is faked.
async function runBrowser(width: number) {
  const root = resolve(__dirname, "../.."), runtime = process.env.MORPHISE_UI_RUNTIME!;
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerMachineCleanerClient } from '${root}/client/machine-cleaner/register';
const item = (id, kind, title, risk, selected, bytes) => ({ id, kind, title, detail: kind + ' detail', path: '/tmp/fixture/' + title, bytes, bytesKnown: true, updatedAt: '2026-11-01T00:00:00.000Z', facts: [], risk, selected, meta: {} });
const fixture = window.fixture = { calls: [], toasts: [], saved: [], settings: { logDays: 3, backupDays: 7, worktreeGraceMinutes: 15, scanPluginLeftovers: true, scanCaches: true, largeFileThresholdMB: 500, largeFileRoots: '', excludedPaths: '', scheduleCadence: 'off', scheduleKinds: [] } };
const group = (id, category, title, items) => ({ id, category, icon: 'Folder', title, description: title + ' description', defaultSelected: true, bytes: items.reduce((s, i) => s + i.bytes, 0), items });
fixture.rpc = async (contract, input) => {
  contract.input.parse(input);
  fixture.calls.push({ name: contract.name, input: structuredClone(input) });
  if (contract.name === 'machine-cleaner.inspect') return { rows: [{ path: input.path ? '/demo/project' : '/demo', size: 2048, allocated: 1024, detail: 'Volume 1', folder: true, free: 3000000 }], warnings: [] };
  if (contract.name === 'machine-cleaner.disk') return { totalBytes: 500e9, usedBytes: 400e9, availableBytes: 100e9 };
  if (contract.name === 'machine-cleaner.scan') {
    const groups = [group('logs', 'paseo', 'Old daemon logs', [item('log-1', 'log', '20261101-daemon.log', 'safe', true, 2e6), item('log-2', 'log', '20261102-daemon.log', 'safe', true, 3e6)])];
    return { home: '/tmp/fixture', worktreesRoot: null, scannedAt: new Date().toISOString(), durationMs: 5, mode: 'deep', includeLargeFiles: true, sizesMeasured: true, scannedRoots: [], partial: false, totalBytes: 5e6, selectedBytes: 5e6, summary: { safeBytes: 5e6, reviewBytes: 0, destructiveBytes: 0, count: 2 }, groups, warnings: [] };
  }
  if (contract.name === 'machine-cleaner.caches') return { scannedAt: '', durationMs: 1, group: group('npm', 'caches', 'npm cache', [item('cache-npm', 'cache', 'npm', 'safe', true, 9e8)]), warnings: [] };
  if (contract.name === 'machine-cleaner.largefiles') return { scannedAt: '', durationMs: 1, group: null, warnings: [], roots: [], truncated: false };
  if (contract.name === 'machine-cleaner.measure') return { items: [] };
  if (contract.name === 'machine-cleaner.schedule.status') return { last: null, nextAt: null, running: false };
  if (contract.name === 'machine-cleaner.schedule.run') return { attemptedAt: Date.now(), finishedAt: Date.now(), removed: 2, skipped: 0, freedBytes: 5e6, error: null, notes: [] };
  if (contract.name === 'machine-cleaner.cleanitem') return { id: input.id, ok: true, bytes: 2e6, trashed: false, message: null };
  throw Error('unexpected ' + contract.name);
};
const screens = [], sidebar = [], commands = [];
const add = collection => contribution => { collection.push(contribution); return () => collection.splice(collection.indexOf(contribution), 1); };
registerMachineCleanerClient({ addScreen: add(screens), addSidebarHeaderItem: add(sidebar), addCommandCenterItem: add(commands) });
const colors = { surface0: '#141414', surface1: '#242424', surface2: '#333333', foreground: '#eeeeee', foregroundMuted: '#bbbbbb', border: '#666666', accent: '#88bbff', accentForeground: '#111111', statusSuccess: '#77cc99', statusWarning: '#ffcc66', statusDanger: '#ff7777' };
window.fixtureColor = colors.foreground;
const app = createRoot(document.getElementById('root'));
let opened = null;
const openScreen = value => { opened = value; render(); };
fixture.commands = commands.map(c => c.title);
function render() {
  const Sidebar = sidebar[0].Component, Screen = screens.find(screen => screen.id === opened?.screenId)?.Component;
  app.render(<div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', background: colors.surface0, color: colors.foreground }}>
    <nav><Sidebar currentScreen={opened} openScreen={openScreen} /></nav>
    {Screen ? <Screen host={{ id: 'host-a', label: 'host-a' }} theme={{ appearance: 'dark', colors }} layout={{ compact: innerWidth < 600, platform: 'web' }} params={{}} navigation={{}} /> : null}
  </div>);
}
render();`;
  const client = `import { useCallback } from 'react';export function useRpc(contract) { return useCallback(async input => contract.output.parseAsync(await window.fixture.rpc(contract, input)), [contract]); }export function useSettings() { const React = require('react'); const [values, setValues] = React.useState(window.fixture.settings); return { status: 'ready', values, revision: 'r', saving: false, saveError: null, save: async (next) => { window.fixture.settings = next; window.fixture.saved.push(next); setValues(next); return true; } }; }`;
  const host = `
import React from 'react';
import { View, Text as BaseText, Pressable, TextInput } from 'react-native';
export { TextInput };
export const SettingsCard = ({children}) => <View>{children}</View>;
export const SettingsAction = () => null, SettingsInput = () => null, SettingsSwitch = () => null;
const Text = ({style, ...props}) => <BaseText {...props} style={[{color: window.fixtureColor}, style]}/>;
export const Icon = ({name, size = 16, color}) => <svg aria-hidden="true" data-icon={name} width={size} height={size}><path d="M2 2L12 12" stroke={color}/></svg>;
const Modal = ({title, open, onOpenChange, children}) => open ? <View accessibilityRole="dialog" accessibilityLabel={title} style={{position: 'fixed', inset: 0, background: 'inherit', display: 'flex', flexDirection: 'column'}}><Text>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => onOpenChange(false)}><Text>x</Text></Pressable>{children}</View> : null;
Modal.Content = ({children, contentContainerStyle}) => <View style={[{flex: 1, minHeight: 0}, contentContainerStyle]}>{children}</View>;
export { Modal };
export const useToast = () => ({ show: (message) => { window.fixture.toasts.push(message); }, error: (message) => { window.fixture.toasts.push('error: ' + message); } });
export const SidebarRow = ({icon, label, active, onPress}) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: active}} onPress={onPress} style={{padding: 12, flexDirection: 'row', gap: 8}}><Icon name={icon}/><Text>{label}</Text></Pressable>;`;
  const bundle = await build({ stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, plugins: [{ name: "host", setup(b) {
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [runtime] }) }));
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: require.resolve("react-native-web", { paths: [runtime] }) }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client$/ }, () => ({ path: "client", namespace: "fixture" }));
    b.onResolve({ filter: /^@getpaseo\/plugin\/client\/ui$/ }, () => ({ path: "ui", namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: a.path === "client" ? client : host, loader: "tsx", resolveDir: root }));
  } }] });
  const runner = `
const { chromium } = require(process.env.PLAYWRIGHT_MODULE), assert = require('node:assert/strict'), fs = require('node:fs');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: ${width}, height: 900 }, colorScheme: 'dark' });
  try {
    page.setDefaultTimeout(5000);
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
    await page.setContent('<style>body{margin:0}*{box-sizing:border-box}</style><div id="root"></div>');
    const code = fs.readFileSync(0, 'utf8');
    await page.addScriptTag({ content: code });
    const button = name => page.getByRole('button', { name, exact: true });
    const calls = name => page.evaluate(name => window.fixture.calls.filter(call => call.name === name).map(call => call.input), name);
    assert.deepEqual(await page.evaluate(() => window.fixture.commands), ['Cleaner'], 'a Command Center item opens it');
    await button('Cleaner').click();
    await page.waitForFunction(() => window.fixture.calls.some(c => c.name === 'machine-cleaner.caches'));
    await button('Advanced review').click();
    await button('Storage').click();
    await button('Explore folder').click();
    await page.getByText('/demo/project', { exact: true }).waitFor();
    await button('Back').click();
    await page.getByText(/since last scan/).waitFor();
    await button('Hide advanced review').click();
    const ticked = name => page.getByRole('checkbox', { name, exact: true }).evaluate(node => node.getAttribute('aria-checked'));
    const boxes = page.getByRole('checkbox', { name: /^Select (20261101-daemon.log|20261102-daemon.log|npm)$/ });
    await boxes.first().waitFor();
    assert.equal(await boxes.count(), 3, 'every finding is listed in one list, with no tabs to switch');
    assert.equal(await page.getByRole('tab').count(), 0, 'no tabs');
    for (const name of ['Select 20261101-daemon.log', 'Select 20261102-daemon.log', 'Select npm']) assert.equal(await ticked(name), 'false', 'nothing is ticked for removal until you tick it: ' + name);
    assert.equal(await button('Clean').count(), 0, 'no cleanup is offered before anything is ticked');
    await page.getByRole('checkbox', { name: 'Select all 3 shown', exact: true }).click();
    for (const name of ['Select 20261101-daemon.log', 'Select 20261102-daemon.log', 'Select npm']) assert.equal(await ticked(name), 'true', 'Select all ticks every item shown: ' + name);
    assert.equal(await ticked('Select all in Old daemon logs'), 'true');
    await page.getByRole('button', { name: 'Clear selection', exact: true }).click();
    assert.equal(await ticked('Select npm'), 'false', 'and clears them again');
    await page.getByRole('textbox', { name: 'Search findings' }).fill('daemon');
    await page.getByRole('checkbox', { name: 'Select all 2 shown', exact: true }).click();
    assert.equal(await ticked('Select 20261101-daemon.log'), 'true');
    await page.getByRole('textbox', { name: 'Search findings' }).fill('');
    assert.equal(await ticked('Select npm'), 'false', 'Select all never ticks items the search hid');
    assert.equal(await ticked('Select all in Old daemon logs'), 'true', 'a group header shows every item in it is ticked');
    await page.getByRole('checkbox', { name: 'Select 20261102-daemon.log', exact: true }).click();
    assert.equal(await ticked('Select all in Old daemon logs'), 'mixed', 'and half-ticked when only some are');
    await page.getByRole('checkbox', { name: 'Select all in Old daemon logs', exact: true }).click();
    assert.equal(await ticked('Select 20261102-daemon.log'), 'true', 'a group header ticks the rest of its group');
    await page.getByRole('checkbox', { name: 'Select 20261102-daemon.log', exact: true }).click();
    await button('Clean').click();
    assert.deepEqual(await calls('machine-cleaner.cleanitem'), [], 'nothing is removed before the confirmation');
    await page.getByRole('dialog').getByRole('button', { name: 'Clean', exact: true }).click();
    await page.waitForFunction(() => window.fixture.calls.some(c => c.name === 'machine-cleaner.cleanitem'));
    const cleaned = await calls('machine-cleaner.cleanitem');
    assert.deepEqual(cleaned.map(c => c.id), ['log-1'], 'only the ticked item is cleaned');
    assert.equal(cleaned[0].expectedRisk, 'safe');
    await button('Session history').click();
    await page.getByText(/no automatic undo/).waitFor();
    await button('Hide advanced review').click();
    await page.getByRole('button', { name: /^Scheduled cleanup: Off/ }).click();
    await page.getByRole('radio', { name: 'Weekly', exact: true }).click();
    assert.equal(await page.evaluate(() => window.fixture.settings.scheduleCadence), 'weekly');
    assert.equal(await button('Run now').isDisabled(), true, 'nothing can run before a kind is chosen');
    await page.getByRole('button', { name: 'Allow all kinds', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.fixture.settings.scheduleKinds), ['logs', 'caches', 'empty-worktrees'], 'Select all allows every kind');
    await page.getByRole('checkbox', { name: 'Developer caches', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.fixture.settings.scheduleKinds), ['logs', 'empty-worktrees']);
    await button('Run now').click();
    await page.getByText(/^Ran now: removed 2, freed/).waitFor();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-${width}.png', fullPage: true });
    const fits = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
    assert.ok(fits.document <= fits.viewport, 'the screen fits ${width}px: ' + JSON.stringify(fits));
    assert.deepEqual(requests, [], 'the screen makes no network requests');
    await page.reload();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: code });
    await button('Cleaner').click();
    await button('Advanced review').click();
    await button('History').click();
    await page.getByText('No manual cleanups this session.').waitFor();
    assert.deepEqual(errors, [], 'no browser errors');
    console.log('PASS machine cleaner ${width}');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const output = await new Promise<string>((done, reject) => {
    const child = execFile(process.execPath, ["-e", runner], { timeout: 50000 }, (error, out, err) => error ? reject(new Error(out + err)) : done(out));
    child.stdin!.end(bundle.outputFiles[0]!.text);
  });
  expect(output).toContain(`PASS machine cleaner ${width}`);
}

browserTest.each([1280, 390])("opens from the sidebar, lists findings unticked, selects all or per group, cleans only what is ticked and confirmed, and schedules allowed kinds (%ipx)", { timeout: 60000 }, async (width) => {
  await runBrowser(width);
});
