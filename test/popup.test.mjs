import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch, openAt, metrics, settle, setSettings } from './helpers.mjs';

let srv, ctx, extId;
before(async () => {
  srv = await startServer();
  const l = await launch();
  ctx = l.context;
  extId = await l.extensionId();
});
after(async () => {
  await ctx?.close();
  srv?.close();
});
beforeEach(async () => setSettings(ctx, extId, { enabled: true, sites: {} }));

// Open popup.html as a tab, pretending the active tab is `pageUrl`.
async function openPopup(pageUrl) {
  const p = await ctx.newPage();
  await p.addInitScript((u) => {
    chrome.tabs.query = async () => [{ url: u }];
  }, pageUrl);
  await p.goto(`chrome-extension://${extId}/popup.html`);
  await p.waitForFunction(() => document.querySelector('input[name="site"]:checked') || !document.getElementById('noSite').hidden);
  return p;
}
const stored = (p) => p.evaluate(async () => (await chrome.storage.local.get('settings')).settings);
const checked = (p) => p.$eval('input[name="site"]:checked', (e) => e.value);

test('popup shows host and defaults to Auto', async () => {
  const p = await openPopup(srv.url('legacy.html'));
  assert.equal(await p.textContent('#host'), '127.0.0.1');
  assert.equal(await checked(p), 'auto');
  assert.equal(await p.isChecked('#enabled'), true);
  await p.close();
});

test('popup on a non-web page shows the notice', async () => {
  const p = await openPopup('chrome://extensions/');
  assert.equal(await p.isHidden('#siteBlock'), true);
  assert.equal(await p.isVisible('#noSite'), true);
  await p.close();
});

test('Off for this site: stored and removes fixes from an open page live', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  assert.equal((await metrics(page)).active, true);
  const p = await openPopup(srv.url('legacy.html'));
  await p.check('input[value="off"]');
  assert.deepEqual(await stored(p), { enabled: true, sites: { '127.0.0.1': 'off' } });
  await settle(page);
  const m = await metrics(page);
  assert.equal(m.active, false);
  assert.equal(m.marks, 0);
  await p.close();
  await page.close();
});

test('Always on: forces fixes on a page that looks responsive', async () => {
  const page = await openAt(ctx, srv.url('responsive.html'), 390);
  assert.equal((await metrics(page)).active, false);
  const p = await openPopup(srv.url('responsive.html'));
  await p.check('input[value="force"]');
  await settle(page);
  const m = await metrics(page);
  assert.equal(m.active, true);
  assert.ok(m.scrollWidth <= m.vw + 1);
  await p.close();
  await page.close();
});

test('back to Auto deletes the site entry', async () => {
  await setSettings(ctx, extId, { enabled: true, sites: { '127.0.0.1': 'force' } });
  const p = await openPopup(srv.url('legacy.html'));
  assert.equal(await checked(p), 'force');
  await p.check('input[value="auto"]');
  assert.deepEqual(await stored(p), { enabled: true, sites: {} });
  await p.close();
});

test('global switch off disables everywhere, on re-enables', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  const p = await openPopup(srv.url('legacy.html'));
  await p.uncheck('#enabled');
  await settle(page);
  assert.equal((await metrics(page)).active, false);
  await p.check('#enabled');
  await settle(page);
  const m = await metrics(page);
  assert.equal(m.active, true);
  assert.ok(m.scrollWidth <= m.vw + 1);
  await p.close();
  await page.close();
});

test('settings persist for newly opened pages', async () => {
  await setSettings(ctx, extId, { enabled: true, sites: { '127.0.0.1': 'off' } });
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  assert.equal((await metrics(page)).active, false);
  await page.close();
});
