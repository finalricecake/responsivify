// Runs in real Firefox. See harness.mjs for the Android-like setup.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, startServer, settle, metrics, openAddonPage, POPUP } from './harness.mjs';
import { By } from 'selenium-webdriver';

let srv, d;
before(async () => {
  srv = await startServer();
  d = await launch();
});
after(async () => {
  await d?.quit();
  srv?.close();
});

async function open(file) {
  await d.get(srv.url(file));
  await settle(d);
}

// Open the popup in its own window, like Firefox for Android does (the popup page is then
// the active tab of that window), read the status line, and go back to the page.
async function popupStatus() {
  const page = await openAddonPage(d, POPUP);
  let s = { text: '', grant: false };
  for (let i = 0; i < 30 && !s.text; i++) {
    await d.sleep(100);
    s = await d.executeScript(() => ({
      text: document.getElementById('status').textContent,
      grant: !document.getElementById('grant').hidden,
      host: document.getElementById('host').textContent,
      noSite: !document.getElementById('noSite').hidden,
      version: document.getElementById('version').textContent,
    }));
  }
  await d.close();
  await d.switchTo().window(page);
  return s;
}

test('without a viewport tag the page is laid out at desktop width (Android behaviour)', async () => {
  const plain = await launch({ addon: false });
  try {
    await plain.get(srv.url('collection.html'));
    await plain.sleep(500);
    assert.equal((await metrics(plain)).layoutWidth, 980);
  } finally {
    await plain.quit();
  }
});

test('BGG-style page is fixed: fits the screen, table becomes cards', async () => {
  await open('collection.html');
  const m = await metrics(d);
  assert.ok(m.active, 'add-on should be active');
  // Phone-style layout: as wide as the window (headless Firefox 161 won't go below 500px),
  // not the 980px desktop width.
  const inner = await d.executeScript(() => window.innerWidth);
  assert.ok(m.layoutWidth < 980 && m.layoutWidth <= inner, `layout width ${m.layoutWidth} is still desktop-sized`);
  assert.ok(m.scrollWidth <= m.layoutWidth + 1, `horizontal scroll: ${m.scrollWidth} > ${m.layoutWidth}`);
  const t = await d.executeScript(() => {
    const table = document.getElementById('collectionitems');
    return {
      cards: table.hasAttribute('data-rsp-cards'),
      avg: table.rows[5].querySelector('.collection_bggrating').getAttribute('data-rsp-label'),
      widest: Math.max(...Array.from(table.querySelectorAll('td')).map((c) => c.getBoundingClientRect().right)),
      vw: document.documentElement.clientWidth,
    };
  });
  assert.equal(t.cards, true);
  assert.equal(t.avg, 'Avg Rating');
  assert.ok(t.widest <= t.vw + 1, `a cell sticks out to ${t.widest}`);
});

test('font inflation is switched off on fixed pages', async () => {
  await open('collection.html');
  const v = await d.executeScript(() => getComputedStyle(document.documentElement).getPropertyValue('-moz-text-size-adjust'));
  assert.equal(v.trim(), 'none');
});

test('popup shows version and that the page is being fixed', async () => {
  await open('collection.html');
  const s = await popupStatus();
  assert.equal(s.host, '127.0.0.1');
  assert.match(s.version, /^Version \d+\.\d+\.\d+$/);
  assert.match(s.text, /^Fixing this page: \d+ changes?\./);
  assert.equal(s.grant, false);
});

test('popup explains when a page is left alone as mobile-friendly', async () => {
  await open('responsive.html');
  assert.equal((await metrics(d)).active, false);
  const s = await popupStatus();
  assert.match(s.text, /mobile-friendly/);
});

test('popup offers to grant access when website permission is missing', async () => {
  // Revoke the optional MV3 host permission, as a user can in Firefox's add-on settings.
  const page = await openAddonPage(d, POPUP);
  const removed = await d.executeAsyncScript((done) => {
    browser.permissions.remove({ origins: ['http://*/*', 'https://*/*'] }).then(done, (e) => done(String(e)));
  });
  await d.close();
  await d.switchTo().window(page);
  assert.equal(removed, true);
  try {
    await open('collection.html'); // fresh load: content script must not be injected now
    assert.equal((await metrics(d)).active, false, 'content script still ran without permission');
    const s = await popupStatus();
    assert.match(s.text, /not allowed to run on websites/);
    assert.equal(s.grant, true, 'Allow button should be shown');
    assert.equal(s.noSite, false, 'should not tell the user to open a web page');
  } finally {
    // permissions.request needs a user click on a prompt, which can't be automated here;
    // put the permission back the way a fresh install has it by reinstalling.
    await d.quit();
    d = await launch();
  }
});

// Sites that add or rewrite their own viewport tag from script (as BGG appears to) must not
// win over ours, or the page stays laid out at desktop width and is shrunk to fit.
for (const [file, what] of [
  ['vp-two.html', 'two desktop viewport tags'],
  ['vp-late.html', 'a desktop viewport tag added by script after load'],
  ['vp-reset.html', 'a script that resets its viewport tag whenever it changes'],
]) {
  test(`page with ${what} still gets a phone-width layout`, async () => {
    await d.get(srv.url(file));
    await d.sleep(1200); // vp-late adds its tag after 600ms
    await settle(d);
    const r = await d.executeScript(() => ({
      layout: document.documentElement.clientWidth,
      inner: window.innerWidth,
      pageTags: [...document.querySelectorAll('meta[name=viewport]:not([data-rsp-meta])')].map((m) => m.content),
    }));
    assert.ok(r.layout < 980 && r.layout <= r.inner, `still laid out ${r.layout}px wide`);
    assert.ok(r.pageTags.every((c) => c.startsWith('width=1024')), `page's own tags were edited: ${r.pageTags}`);
  });
}

test('switching a site Off gives the page its own viewport back', async () => {
  await d.get(srv.url('vp-two.html'));
  await settle(d);
  const page = await openAddonPage(d, POPUP);
  await d.executeAsyncScript((done) => browser.storage.local.set({ settings: { enabled: true, sites: { '127.0.0.1': 'off' } } }).then(() => done()));
  await d.close();
  await d.switchTo().window(page);
  await d.sleep(800);
  const r = await d.executeScript(() => ({
    layout: document.documentElement.clientWidth,
    ours: document.querySelectorAll('meta[data-rsp-meta]').length,
  }));
  assert.equal(r.ours, 0);
  // The page's last tag (width=1024, initial-scale=0.4) applies again: desktop-width layout.
  assert.ok(r.layout >= 1024, `page's own viewport not restored: ${r.layout}px`);
  // back to Auto for the remaining tests
  const p2 = await openAddonPage(d, POPUP);
  await d.executeAsyncScript((done) => browser.storage.local.set({ settings: { enabled: true, sites: {} } }).then(() => done()));
  await d.close();
  await d.switchTo().window(p2);
});

test('popup shows the page layout and screen widths', async () => {
  await open('collection.html');
  const page = await openAddonPage(d, POPUP);
  let details = '';
  for (let i = 0; i < 30 && !details; i++) {
    await d.sleep(100);
    details = await d.executeScript(() => document.getElementById('details').textContent);
  }
  await d.close();
  await d.switchTo().window(page);
  assert.match(details, /^Page layout \d+px wide · screen \d+px$/);
});

// BGG keeps its collection table inside a box that scrolls sideways, so the page itself fits
// and the overflow passes never see the table.
test('wide data table inside a scrolling box becomes cards on a phone', async () => {
  await open('collection-scroll.html');
  const t = await d.executeScript(() => {
    const table = document.getElementById('collectionitems');
    return {
      cards: table.hasAttribute('data-rsp-cards'),
      width: table.getBoundingClientRect().width,
      box: table.parentElement.clientWidth,
      boxScrolls: table.parentElement.scrollWidth > table.parentElement.clientWidth + 1,
    };
  });
  assert.equal(t.cards, true);
  assert.ok(t.width <= t.box + 1, `table ${t.width}px wider than its ${t.box}px box`);
  assert.equal(t.boxScrolls, false, 'box should no longer need sideways scrolling');
});

test('ordinary scrolling content is still left alone', async () => {
  await open('legacy.html');
  const r = await d.executeScript(() => {
    const s = document.getElementById('scroller');
    return { marks: s.getAttributeNames().filter((n) => n.startsWith('data-rsp')), scrolls: s.scrollWidth > s.clientWidth };
  });
  assert.deepEqual(r.marks, []);
  assert.equal(r.scrolls, true);
});

test('cards: name as heading, labels from headers with <br> as a space, values aligned', async () => {
  await open('collection-scroll.html');
  const c = await d.executeScript(() => {
    const row = document.getElementById('collectionitems').rows[5];
    const cell = (cls) => row.querySelector('.' + cls);
    const valueLeft = (el) => {
      // left edge of the value: first child element, or the text after the label
      const kid = el.firstElementChild;
      if (kid) return Math.round(kid.getBoundingClientRect().left);
      const r = document.createRange();
      r.selectNodeContents(el);
      return Math.round(r.getClientRects()[0].left);
    };
    return {
      title: cell('collection_objectname').hasAttribute('data-rsp-title'),
      titleLabel: cell('collection_objectname').getAttribute('data-rsp-label'),
      your: cell('collection_rating').getAttribute('data-rsp-label'),
      lefts: ['collection_rating', 'collection_bggrating', 'collection_status', 'collection_comment'].map((k) => valueLeft(cell(k))),
      thumbRight: Math.round(cell('collection_thumbnail').getBoundingClientRect().right),
      detailsLeft: Math.round(cell('collection_status').getBoundingClientRect().left),
    };
  });
  assert.equal(c.title, true);
  assert.equal(c.titleLabel, null, 'heading has no label');
  assert.equal(c.your, 'Your Rating');
  assert.ok(Math.max(...c.lefts) - Math.min(...c.lefts) <= 2, `values not aligned: ${c.lefts}`);
  assert.ok(c.detailsLeft >= c.thumbRight, 'details sit to the right of the picture');
});

test('cards are fully removed when the window gets wide', async () => {
  await open('collection-scroll.html');
  await d.manage().window().setRect({ width: 1280, height: 900 });
  await d.sleep(500);
  await settle(d);
  const r = await d.executeScript(() => ({
    marks: document.querySelectorAll('[data-rsp-cards],[data-rsp-label],[data-rsp-title],[data-rsp-thumb],[data-rsp-thumbrow],[data-rsp-empty],[data-rsp-head]').length,
    styled: [...document.querySelectorAll('tr')].filter((tr) => tr.style.getPropertyValue('--rsp-span') || tr.hasAttribute('style')).length,
  }));
  await d.manage().window().setRect({ width: 412, height: 915 });
  assert.deepEqual(r, { marks: 0, styled: 0 });
});

test('cards: a multi-part value (comment plus its date) stays in the value column', async () => {
  await open('collection-scroll.html');
  const c = await d.executeScript(() => {
    const cell = document.getElementById('collectionitems').rows[5].querySelector('.collection_comment');
    const text = cell.querySelector('.comment-text').getBoundingClientRect();
    const date = cell.querySelector('.comment-date').getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    return { textWidth: text.width, cellWidth: box.width, dateWidth: date.width, dateLeft: date.left, textLeft: text.left, dateTop: date.top, textBottom: text.bottom };
  });
  assert.ok(c.textWidth > c.cellWidth * 0.5, `comment squeezed to ${c.textWidth}px of ${c.cellWidth}px`);
  assert.ok(c.dateWidth > 50, `date squeezed to ${c.dateWidth}px`);
  assert.ok(c.dateTop >= c.textBottom - 1 || c.dateLeft >= c.textLeft, 'date should sit with the comment');
});

test('cards: row-action column (same links in every row) is hidden; data and pictures stay', async () => {
  await open('collection-scroll.html');
  const r = await d.executeScript(() => {
    const row = document.getElementById('collectionitems').rows[5];
    const shown = (cls) => getComputedStyle(row.querySelector('.' + cls)).display !== 'none';
    return {
      actions: shown('collection_actions'),
      thumb: shown('collection_thumbnail'),
      status: shown('collection_status'), // "Owned" in every row, but it's data, not a control
      title: shown('collection_objectname'),
    };
  });
  assert.deepEqual(r, { actions: false, thumb: true, status: true, title: true });
});

// Sorting: in card view the header row is hidden, so its sort controls are shown as a
// "Sort by" bar made of the site's own header cells.
test('sort bar: the sortable headers are shown as buttons, others are left out', async () => {
  await open('collection-scroll.html');
  const r = await d.executeScript(() => {
    const head = document.getElementById('collectionitems').rows[0];
    const visible = (c) => getComputedStyle(c).display !== 'none';
    return {
      bar: visible(head),
      buttons: [...head.cells].filter(visible).map((c) => c.textContent.replace(/\s+/g, ' ').trim()),
      heights: [...head.cells].filter(visible).map((c) => Math.round(c.getBoundingClientRect().height)),
      arrow: !!head.querySelector('.sortarrow') && visible(head.querySelector('.sortarrow')),
    };
  });
  assert.equal(r.bar, true);
  assert.deepEqual(r.buttons, ['Title', 'Your Rating', 'Avg Rating', 'Your Plays', 'Comment']);
  assert.ok(Math.max(...r.heights) - Math.min(...r.heights) <= 2, `buttons wrap onto two lines: ${r.heights}`);
  assert.equal(r.arrow, true, "site's sort-direction arrow is kept");
});

test('sort bar: tapping a button uses the site’s own sort link', async () => {
  await open('collection-scroll.html');
  await (await d.findElement(By.css('[data-rsp-sortable] a[href="#sort=avg"]'))).click();
  assert.match(await d.getCurrentUrl(), /#sort=avg$/);
});

test('sort bar: tapping a button runs the site’s own sort script', async () => {
  await open('sortable.html');
  const first = () => d.executeScript(() => document.querySelector('#games tbody tr').cells[0].textContent);
  assert.equal(await first(), 'Brass: Birmingham');
  await (await d.findElement(By.css('[data-rsp-sortable][data-key="1"]'))).click(); // Plays
  await d.sleep(500);
  await settle(d);
  assert.equal(await first(), 'Cascadia');
  assert.equal(await d.executeScript(() => document.getElementById('games').hasAttribute('data-rsp-cards')), true);
});

test('sort bar: a table without sort controls gets no bar', async () => {
  await d.get(srv.url('vp-two.html'));
  await settle(d);
  const r = await d.executeScript(() => {
    const t = document.getElementById('t');
    return { cards: t.hasAttribute('data-rsp-cards'), bar: getComputedStyle(t.rows[0]).display !== 'none' };
  });
  assert.deepEqual(r, { cards: true, bar: false });
});

test('sort bar: spaces added for line breaks are removed when the cards go', async () => {
  await open('collection-scroll.html');
  await d.manage().window().setRect({ width: 1280, height: 900 });
  await d.sleep(500);
  await settle(d);
  const html = await d.executeScript(() => document.querySelector('.collection_rating a').innerHTML);
  await d.manage().window().setRect({ width: 412, height: 915 });
  assert.equal(html, 'Your<br>Rating');
});

// BGG's search toolbar is a layout table with nowrap cells: stacking the cells isn't enough,
// the cell's contents must be allowed to wrap too, or the page widens and the phone zooms out.
test('toolbar in a nowrap layout-table cell wraps instead of widening the page', async () => {
  await open('collection-scroll.html');
  const m = await metrics(d);
  const right = await d.executeScript(() => Math.round(document.querySelector('table.toolbar input[value=Clear]').getBoundingClientRect().right));
  assert.ok(m.scrollWidth <= m.layoutWidth + 1, `page is ${m.scrollWidth}px wide on a ${m.layoutWidth}px layout`);
  assert.ok(right <= m.layoutWidth + 1, `Clear button sticks out to ${right}px`);
});

test('controls in a nowrap container wrap instead of widening the page', async () => {
  await open('nowrap-toolbar.html');
  const m = await metrics(d);
  assert.ok(m.scrollWidth <= m.layoutWidth + 1, `page is ${m.scrollWidth}px wide on a ${m.layoutWidth}px layout`);
});
