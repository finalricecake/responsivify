// Emulated Android phone: the page is laid out at a 980px desktop width unless it has a
// device-width viewport, as in real mobile browsers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch, settle, metrics } from './helpers.mjs';

const PHONE = { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

let srv, ctx;
before(async () => {
  srv = await startServer();
  ({ context: ctx } = await launch(PHONE));
});
after(async () => {
  await ctx?.close();
  srv?.close();
});

async function open(file) {
  const page = await ctx.newPage();
  await page.goto(srv.url(file), { waitUntil: 'load' });
  await settle(page);
  return page;
}

test('desktop-width page with width media queries is still fixed on a phone', async () => {
  const page = await open('collection.html');
  const m = await metrics(page);
  assert.ok(m.active, 'should not be mistaken for a responsive page');
  assert.equal(m.vw, 412, 'injected viewport should give the phone width');
  assert.ok(m.scrollWidth <= m.vw + 1, `horizontal scroll: ${m.scrollWidth}`);
  await page.close();
});

test('wide data table becomes labelled cards on a phone', async () => {
  const page = await open('collection.html');
  const t = await page.$eval('#collectionitems', (table) => {
    const row = table.rows[5]; // Azul, which has a comment
    const cell = (cls) => row.querySelector('.' + cls);
    return {
      cards: table.hasAttribute('data-rsp-cards'),
      headIsSortBar: table.rows[0].hasAttribute('data-rsp-sortbar'),
      headCellsHidden: ['collection_version', 'collection_status'].every((k) => getComputedStyle(table.rows[0].querySelector('.' + k)).display === 'none'),
      avgLabel: cell('collection_bggrating').getAttribute('data-rsp-label'),
      commentLabel: cell('collection_comment').getAttribute('data-rsp-label'),
      versionHidden: getComputedStyle(cell('collection_version')).display === 'none',
      thumbColumn: getComputedStyle(cell('collection_thumbnail')).gridColumnStart,
      yourLabel: cell('collection_rating').getAttribute('data-rsp-label'),
      title: cell('collection_objectname').hasAttribute('data-rsp-title'),
      widest: Math.max(...Array.from(table.querySelectorAll('td')).map((c) => c.getBoundingClientRect().right)),
    };
  });
  assert.equal(t.cards, true);
  assert.equal(t.headIsSortBar, true, 'header row with sort links becomes the sort bar');
  assert.equal(t.headCellsHidden, true, 'headers that cannot sort are not in the bar');
  assert.equal(t.avgLabel, 'Avg Rating');
  assert.equal(t.commentLabel, 'Comment');
  assert.equal(t.versionHidden, true, 'empty cells hidden');
  assert.equal(t.thumbColumn, '1', 'thumbnail in the left column of the card');
  assert.equal(t.yourLabel, 'Your Rating', 'a <br> in the header becomes a space');
  assert.equal(t.title, true, 'game name is the card heading');
  assert.ok(t.widest <= 413, `a cell sticks out to ${t.widest}`);
  await page.close();
});

test('Firefox font inflation is turned off on fixed pages', async () => {
  const page = await open('collection.html');
  // Chromium ignores -moz-text-size-adjust, so check our stylesheet carries the rule.
  const css = await page.$eval('#__responsivify-style', (s) => s.textContent);
  assert.match(css, /-moz-text-size-adjust:none/);
  await page.close();
});

test('cards revert to a normal table when the screen gets wide', async () => {
  const page = await open('collection.html');
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page);
  const cards = await page.$eval('#collectionitems', (t) => t.hasAttribute('data-rsp-cards'));
  assert.equal(cards, false);
  assert.equal(await page.$$eval('[data-rsp-label],[data-rsp-empty],[data-rsp-head],[data-rsp-thumb],[data-rsp-thumbrow],[data-rsp-title]', (e) => e.length), 0);
  assert.equal(await page.$$eval('tr', (rows) => rows.filter((r) => r.hasAttribute('style')).length), 0, 'row styles left behind');
  await page.close();
});

test('genuinely responsive page is left alone on a phone', async () => {
  const page = await open('responsive.html');
  assert.equal((await metrics(page)).active, false);
  await page.close();
});

test('small data table keeps its columns and scrolls instead of becoming cards', async () => {
  const page = await open('tables.html');
  const a = await page.$eval('#data', (t) => t.getAttributeNames());
  assert.ok(a.includes('data-rsp-data'));
  assert.ok(!a.includes('data-rsp-cards'));
  await page.close();
});

for (const file of ['vp-two.html', 'vp-late.html', 'vp-reset.html']) {
  test(`${file}: page's own desktop viewport tags don't beat ours`, async () => {
    const page = await ctx.newPage();
    await page.goto(srv.url(file), { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await settle(page);
    const m = await metrics(page);
    assert.equal(m.vw, 412, `laid out ${m.vw}px wide`);
    await page.close();
  });
}

test('wide data table inside a scrolling box becomes cards', async () => {
  const page = await open('collection-scroll.html');
  const t = await page.$eval('#collectionitems', (table) => ({
    cards: table.hasAttribute('data-rsp-cards'),
    fits: table.getBoundingClientRect().width <= table.parentElement.clientWidth + 1,
  }));
  assert.deepEqual(t, { cards: true, fits: true });
  await page.close();
});

test('sort bar: sortable headers shown as buttons and they still sort', async () => {
  const page = await open('collection-scroll.html');
  const buttons = await page.$$eval('#collectionitems tr:first-child > *', (cells) =>
    cells.filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.textContent.replace(/\s+/g, ' ').trim())
  );
  assert.deepEqual(buttons, ['Title', 'Your Rating', 'Avg Rating', 'Your Plays', 'Comment']);
  await page.close();
  const p2 = await open('sortable.html');
  await p2.click('[data-rsp-sortable][data-key="1"]');
  await settle(p2);
  assert.equal(await p2.$eval('#games tbody tr', (r) => r.cells[0].textContent), 'Cascadia');
  await p2.close();
});

for (const file of ['collection-scroll.html', 'nowrap-toolbar.html']) {
  test(`${file}: toolbar in a nowrap container wraps instead of widening the page`, async () => {
    const page = await open(file);
    const m = await metrics(page);
    assert.ok(m.scrollWidth <= m.vw + 1, `page is ${m.scrollWidth}px wide on ${m.vw}px`);
    await page.close();
  });
}
