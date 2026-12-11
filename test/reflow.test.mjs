import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch, openAt, metrics, rect, attrs, settle } from './helpers.mjs';

let srv, ctx;
before(async () => {
  srv = await startServer();
  ({ context: ctx } = await launch());
});
after(async () => {
  await ctx?.close();
  srv?.close();
});

const noHScroll = (m) => assert.ok(m.scrollWidth <= m.vw + 1, `horizontal scroll: scrollWidth ${m.scrollWidth} > vw ${m.vw}`);

for (const width of [390, 500, 768]) {
  test(`legacy page fits at ${width}px`, async () => {
    const page = await openAt(ctx, srv.url('legacy.html'), width);
    const m = await metrics(page);
    assert.ok(m.active, 'extension should be active');
    noHScroll(m);
    await page.close();
  });
}

test('legacy page: wide image scales and keeps aspect ratio', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  const r = await rect(page, '#big');
  assert.ok(r.right <= 391, `image right edge ${r.right}`);
  assert.ok(Math.abs(r.width / r.height - 2) < 0.05, `aspect ${r.width / r.height}`);
  await page.close();
});

test('legacy page: intentional scroller is preserved', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  assert.deepEqual(await attrs(page, '#scroller'), []);
  const sw = await page.$eval('#scroller', (e) => e.scrollWidth > e.clientWidth);
  assert.ok(sw, 'scroller should still scroll');
  await page.close();
});

test('legacy page: fixed grid becomes auto-fit, flex nav wraps', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  const cards = await rect(page, '#cards');
  assert.ok(cards.right <= 391, `cards right ${cards.right}`);
  const nav = await rect(page, '#nav');
  assert.ok(nav.right <= 391, `nav right ${nav.right}`);
  await page.close();
});

test('legacy page: marks clear and layout relaxes when window grows', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  assert.ok((await metrics(page)).marks > 0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page);
  const m = await metrics(page);
  assert.equal(m.marks, 0);
  assert.equal((await rect(page, '#wrap')).width, 960);
  await page.close();
});

test('responsive page is left alone in auto mode', async () => {
  const page = await openAt(ctx, srv.url('responsive.html'), 390);
  const m = await metrics(page);
  assert.equal(m.active, false);
  assert.equal(m.marks, 0);
  await page.close();
});

test('tables: layout table stacks, data table scrolls inside itself', async () => {
  const page = await openAt(ctx, srv.url('tables.html'), 390);
  noHScroll(await metrics(page));
  assert.ok((await attrs(page, '#layout')).includes('data-rsp-layout'));
  assert.ok((await attrs(page, '#data')).includes('data-rsp-data'));
  const scrolls = await page.$eval('#data', (e) => e.scrollWidth > e.clientWidth);
  assert.ok(scrolls, 'data table should scroll horizontally');
  await page.close();
});

test('old-school <center>/<font>/table markup fits', async () => {
  const page = await openAt(ctx, srv.url('oldschool.html'), 390);
  noHScroll(await metrics(page));
  const t = await rect(page, 'table');
  assert.ok(t.right <= 391, `table right ${t.right}`);
  await page.close();
});

test('body overflow-x:hidden page: content is not cut off', async () => {
  const page = await openAt(ctx, srv.url('bodyhidden.html'), 390);
  const r = await rect(page, '#page');
  assert.ok(r.right <= 391, `#page right ${r.right} is clipped by body`);
  await page.close();
});

test('fixed header fits; offscreen drawer untouched', async () => {
  const page = await openAt(ctx, srv.url('fixedheader.html'), 390);
  noHScroll(await metrics(page));
  const h = await rect(page, '#hdr');
  assert.ok(h.right <= 391, `header right ${h.right}`);
  assert.deepEqual(await attrs(page, '#drawer'), []);
  await page.close();
});

test('carousel track is not flattened', async () => {
  const page = await openAt(ctx, srv.url('carousel.html'), 390);
  noHScroll(await metrics(page));
  assert.deepEqual(await attrs(page, '#track'), []);
  await page.close();
});

test('iframe scales to fit', async () => {
  const page = await openAt(ctx, srv.url('iframe.html'), 390);
  noHScroll(await metrics(page));
  const r = await rect(page, '#frame');
  assert.ok(r.right <= 391, `iframe right ${r.right}`);
  await page.close();
});

test('content added after load is reflowed', async () => {
  const page = await openAt(ctx, srv.url('dynamic.html'), 390);
  await page.waitForSelector('#late');
  await settle(page);
  noHScroll(await metrics(page));
  await page.close();
});

test('media: squashed image keeps aspect ratio; cover/stretched images untouched', async () => {
  const page = await openAt(ctx, srv.url('media.html'), 390);
  const hero = await rect(page, '#hero');
  assert.ok(hero.right <= 391, `hero right ${hero.right}`);
  assert.ok(Math.abs(hero.width / hero.height - 2) < 0.05, `hero aspect ${hero.width / hero.height}`);
  assert.equal((await rect(page, '#thumb')).height, 120, 'object-fit:cover keeps its height');
  assert.deepEqual(await attrs(page, '#stretch'), [], 'deliberate stretch left alone');
  await page.close();
});

test('resize followed quickly by a DOM change still relaxes the layout', async () => {
  const page = await openAt(ctx, srv.url('legacy.html'), 390);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => setTimeout(() => document.body.appendChild(document.createElement('div')), 50));
  await settle(page);
  assert.equal((await metrics(page)).marks, 0);
  assert.equal((await rect(page, '#wrap')).width, 960);
  await page.close();
});
