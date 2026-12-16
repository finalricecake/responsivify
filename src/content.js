/*
 * Responsivify content script.
 *
 * Runs at document_start, waits for the DOM, then reflows fixed-width layouts so
 * they fit the current window. It is overflow-driven: it only touches elements
 * that actually stick out past the viewport, and re-runs on resize and on DOM
 * changes. Pages that already look responsive are left alone (unless forced).
 */
(() => {
  'use strict';
  if (window.__responsivifyLoaded) return;
  window.__responsivifyLoaded = true;

  const api = globalThis.browser ?? globalThis.chrome;
  const HOST = location.hostname;

  const VIEWPORT = 'width=device-width, initial-scale=1';
  const STYLE_ID = '__responsivify-style';
  const OWN_META = 'data-rsp-meta';

  const A = {
    fix: 'data-rsp-fix', // width/min-width/max-width reset
    pos: 'data-rsp-pos', // absolutely positioned element pulled back on-screen
    unfloat: 'data-rsp-unfloat',
    wrap: 'data-rsp-wrap', // flex container allowed to wrap
    grid: 'data-rsp-grid', // grid with fixed tracks -> auto-fit
    data: 'data-rsp-data', // data table -> scroll horizontally
    layout: 'data-rsp-layout', // layout table -> stack cells
    clip: 'data-rsp-clip', // last resort: scroll inside the element
    media: 'data-rsp-media', // image/video squashed by max-width: restore aspect ratio
    cards: 'data-rsp-cards', // wide data table on a narrow screen -> one card per row
    head: 'data-rsp-head', // header row of a cards table (hidden; its text becomes labels)
    sortbar: 'data-rsp-sortbar', // header row kept as a "Sort by" bar (it has sort controls)
    sortable: 'data-rsp-sortable', // header cell shown in the sort bar
    label: 'data-rsp-label', // cell label, taken from its column header
    empty: 'data-rsp-empty', // empty cell in a cards table (hidden)
    actions: 'data-rsp-actions', // row-action cell (same links/buttons in every row) in a cards table (hidden)
    thumb: 'data-rsp-thumb', // image-only cell in a cards table (left column of the card)
    thumbRow: 'data-rsp-thumbrow', // card row that has a picture cell
    title: 'data-rsp-title', // first value of a card, shown as its heading without a label
  };
  const ALL_ATTRS = Object.values(A);

  const MAX_PASSES = 6;
  const MAX_SCAN = 20000;
  const MAX_SIBLINGS = 30;
  // Data tables turn into cards only below this viewport width, and only when they are
  // clearly too wide; otherwise they keep their columns and scroll sideways.
  const CARDS_MAX_VW = 760;
  const CARDS_MIN_OVERFLOW = 1.25;

  const CSS = `
html{-webkit-text-size-adjust:100%;text-size-adjust:100%;-moz-text-size-adjust:none}
body{overflow-wrap:break-word}
img,video,canvas,picture,iframe,embed,object{max-width:100%}
img,video{height:auto}
pre{max-width:100%;overflow-x:auto}

[${A.fix}]{width:auto!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;white-space:normal!important}
[${A.fix}]:is(img,video,canvas,svg){height:auto!important}
[${A.fix}]:is(iframe,embed,object){height:auto!important;aspect-ratio:16/9}
[${A.pos}]{left:0!important;right:auto!important;margin-left:0!important;margin-right:0!important}
[${A.unfloat}]{float:none!important;margin-left:0!important;margin-right:0!important}
[${A.wrap}]{flex-wrap:wrap!important}
[${A.grid}]{grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))!important}
[${A.clip}]{overflow-x:auto!important;max-width:100%!important}
[${A.media}]{height:auto!important}

table[${A.data}]{display:block!important;max-width:100%!important;overflow-x:auto!important;width:auto!important}

table[${A.cards}],
table[${A.cards}]>:is(thead,tbody,tfoot){display:block!important;width:auto!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;border:0!important}
/* each row is a card: picture (if any) on the left, then the title and the labelled values */
table[${A.cards}]>tr,
table[${A.cards}]>:is(thead,tbody,tfoot)>tr{
  display:grid!important;grid-template-columns:minmax(0,1fr);column-gap:.75em;align-items:start;
  margin:0 0 .6em!important;padding:.6em .5em!important;box-sizing:border-box!important;
  border:1px solid color-mix(in srgb,currentColor 18%,transparent)!important;border-radius:10px!important;
  background:color-mix(in srgb,currentColor 4%,transparent)!important
}
table[${A.cards}] tr[${A.thumbRow}]{grid-template-columns:auto minmax(0,1fr)}
table[${A.cards}] tr[${A.head}]:not([${A.sortbar}]){display:none!important}
/* header row with sort controls: shown as a "Sort by" bar of the site's own header cells */
table[${A.cards}] tr[${A.sortbar}]{
  display:flex!important;flex-wrap:wrap;align-items:center;gap:.4em;margin:0 0 .6em!important;padding:.2em 0!important;
  border:0!important;border-radius:0!important;background:none!important
}
table[${A.cards}] tr[${A.sortbar}]::before{content:"Sort by";font-size:.85em;font-weight:600;opacity:.65;margin-inline-end:.2em}
table[${A.cards}] tr[${A.sortbar}]>:not([${A.sortable}]){display:none!important}
table[${A.cards}] tr[${A.sortbar}]>[${A.sortable}]{
  display:inline-flex!important;align-items:center;gap:.3em;width:auto!important;min-width:0!important;height:auto!important;
  margin:0!important;padding:.3em .75em!important;font-size:.9em!important;white-space:nowrap!important;text-align:center!important;
  border:1px solid color-mix(in srgb,currentColor 30%,transparent)!important;border-radius:999px!important;background:none!important
}
/* a line break inside a header ("Your<br>Rating") would split the button onto two lines: it is
   hidden, and a space is added after it while the cards are shown */
table[${A.cards}] tr[${A.sortbar}] br{display:none!important}
table[${A.cards}]>tr>:is(td,th),
table[${A.cards}]>:is(thead,tbody,tfoot)>tr>:is(td,th){
  display:block!important;width:auto!important;min-width:0!important;max-width:100%!important;height:auto!important;box-sizing:border-box!important;
  border:0!important;padding:.15em .25em!important;margin:0!important;text-align:start!important;white-space:normal!important;background:none!important
}
table[${A.cards}] tr[${A.thumbRow}]>:not([${A.thumb}]){grid-column:2}
table[${A.cards}] [${A.thumb}]{grid-column:1;grid-row:1 / span var(--rsp-span,1)}
table[${A.cards}] [${A.thumb}] :is(img,svg,picture,video,canvas){max-width:min(28vw,96px)!important;height:auto!important}
table[${A.cards}] [${A.title}]{font-weight:600;font-size:1.05em;padding-bottom:.3em!important}
/* labelled value: the label sits in a fixed column on the left and the whole value (text,
   dates, icons, boxes) flows normally to its right, so values line up and multi-part values
   stay together. Stray margins from the site's own styles are reset. */
table[${A.cards}] [${A.label}]{position:relative!important;padding-inline-start:7.1em!important}
table[${A.cards}] [${A.label}]::before{
  content:attr(${A.label});position:absolute;inset-inline-start:.3em;top:.38em;width:7.6em;
  font-size:.85em;font-weight:600;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
table[${A.cards}] [${A.label}]>*{margin-inline-start:0!important;max-width:100%;float:none!important}
table[${A.cards}] :is([${A.empty}],[${A.actions}]){display:none!important}

table[${A.layout}],
table[${A.layout}]>:is(tbody,thead,tfoot,tr),
table[${A.layout}]>:is(tbody,thead,tfoot)>tr,
table[${A.layout}]>tr>:is(td,th),
table[${A.layout}]>:is(tbody,thead,tfoot)>tr>:is(td,th){
  display:block!important;width:auto!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;
  white-space:normal!important /* stacked cells often carry nowrap, which keeps toolbars on one too-long line */
}
`;

  // ---------------------------------------------------------------- state
  let settings = { enabled: true, sites: {} };
  let active = false;
  let styleEl = null;
  let viewportUndo = null;
  let originalViewport; // undefined = not captured yet, null = page had none
  let mo = null;
  let debounceTimer = 0;
  let lastRun = 0;

  // ------------------------------------------------------------- settings
  function normalize(s) {
    const o = s && typeof s === 'object' ? s : {};
    return { enabled: o.enabled !== false, sites: o.sites && typeof o.sites === 'object' ? o.sites : {} };
  }
  async function loadSettings() {
    try {
      const { settings: s } = await api.storage.local.get('settings');
      return normalize(s);
    } catch {
      return normalize(null);
    }
  }
  function mode() {
    if (!settings.enabled) return 'off';
    const m = settings.sites[HOST];
    return m === 'off' || m === 'force' ? m : 'auto';
  }

  // ---------------------------------------------- "is it already responsive?"
  const WIDTH_MQ = /(min|max)-(device-)?width|width\s*[<>]=?|\d\s*(px|em|rem)\s*[<>]=?\s*width/i;

  function hasWidthMediaQueries() {
    let budget = 8000;
    const scan = (rules, depth) => {
      for (const rule of rules) {
        if (--budget < 0) return false;
        if (rule.media && WIDTH_MQ.test(rule.media.mediaText || '')) return true;
        if (depth < 3 && rule.cssRules && rule.cssRules.length && scan(rule.cssRules, depth + 1)) return true;
      }
      return false;
    };
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules; // throws for cross-origin sheets
      } catch {
        continue;
      }
      if (rules && scan(rules, 0)) return true;
    }
    return false;
  }

  function pageViewportContent() {
    if (originalViewport !== undefined) return originalViewport;
    const m = document.querySelector(`meta[name="viewport" i]:not([${OWN_META}])`);
    return m ? m.getAttribute('content') || '' : null;
  }

  // On a phone, a page without a device-width viewport is laid out at a desktop width
  // (about 980px) and zoomed out, so its width media queries never fire there. Measured
  // once, before we inject our own viewport meta (which changes the layout width).
  let desktopFallback;
  function inDesktopFallbackViewport() {
    if (desktopFallback === undefined) {
      const touch = matchMedia('(pointer: coarse)').matches;
      desktopFallback = touch && document.documentElement.clientWidth > screen.width * 1.15;
    }
    return desktopFallback;
  }

  // Why the page counts as already responsive ('viewport' or 'media'), or '' if it doesn't.
  function responsiveReason() {
    const vp = pageViewportContent();
    if (vp && /width\s*=\s*device-width/i.test(vp)) return 'viewport';
    if (inDesktopFallbackViewport()) return '';
    return hasWidthMediaQueries() ? 'media' : '';
  }

  // -------------------------------------------------------------- viewport
  // Browsers obey the viewport tag that was added or changed last (Firefox) or that comes
  // last in the document (Chrome). Pages that add or rewrite their own tag from script
  // (e.g. width=1024) would beat ours and keep a desktop-width layout, so ours is kept at
  // the end of <head> and moved back there whenever the page touches a viewport tag. The
  // page's own tags are never edited, so a page that resets its tag can't start a fight.
  const MAX_VIEWPORT_REASSERTS = 50;
  let ownMeta = null;
  let viewportObserver = null;
  let viewportReasserts = 0;

  const isViewportMeta = (n) => n && n.nodeType === 1 && n.tagName === 'META' && /^viewport$/i.test(n.getAttribute('name') || '');

  function placeOwnViewport() {
    const head = document.head || document.documentElement;
    if (head.lastElementChild !== ownMeta) head.appendChild(ownMeta);
    else {
      // Already last: re-add it so Firefox sees it as the newest viewport tag.
      ownMeta.remove();
      head.appendChild(ownMeta);
    }
  }

  function ensureViewport() {
    if (viewportUndo) return;
    if (originalViewport === undefined) originalViewport = pageViewportContent();
    ownMeta = document.createElement('meta');
    ownMeta.name = 'viewport';
    ownMeta.content = VIEWPORT;
    ownMeta.setAttribute(OWN_META, '');
    placeOwnViewport();
    viewportReasserts = 0;
    viewportObserver = new MutationObserver((muts) => {
      const pageTouched = muts.some(
        (m) =>
          (m.type === 'attributes' && m.target !== ownMeta && isViewportMeta(m.target)) ||
          (m.type === 'childList' && Array.from(m.addedNodes).some((n) => n !== ownMeta && isViewportMeta(n)))
      );
      if (pageTouched && ownMeta && viewportReasserts++ < MAX_VIEWPORT_REASSERTS) placeOwnViewport();
    });
    viewportObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['content', 'name'],
    });
    viewportUndo = () => {
      viewportObserver.disconnect();
      viewportObserver = null;
      ownMeta.remove();
      ownMeta = null;
      // Firefox doesn't fall back to the page's own tag when ours is removed, so touch the
      // page's last viewport tag (same value) to make it the newest again.
      const pageTags = document.querySelectorAll('meta[name="viewport" i]');
      const last = pageTags[pageTags.length - 1];
      if (last) {
        const v = last.getAttribute('content') || '';
        last.setAttribute('content', `${v} `);
        last.setAttribute('content', v);
      }
    };
  }

  // ------------------------------------------------------------------ core
  function rootClipsOverflow() {
    for (const el of [document.documentElement, document.body]) {
      if (!el) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  }

  function isClipped(el, vw, r, cs) {
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const acs = getComputedStyle(a);
      const ox = acs.overflowX;
      if (ox === 'visible') continue;
      if (a.getBoundingClientRect().right > vw + 1) continue; // ancestor itself overflows: not a real clip
      if (ox === 'auto' || ox === 'scroll') return true; // legitimate scroller
      // hidden/clip: skip sliders/carousels (transform or absolute tracks), not cut-off layouts
      if (cs.transform !== 'none' || cs.position === 'absolute') return true;
      if (!(r.left < vw - 1 && r.width > vw * 1.05)) return true;
    }
    return false;
  }

  function isDataTable(table) {
    return !!table.querySelector(':scope > caption, :scope > thead, :scope > tbody > tr > th, :scope > tr > th');
  }

  // Column labels for showing a data table as cards: the last thead row, or else the first
  // row made only of <th>. Returns null when the table can't be labelled reliably.
  function cardLabels(table) {
    const rows = Array.from(table.rows);
    if (rows.length < 3) return null;
    let head = table.tHead && table.tHead.rows.length ? table.tHead.rows[table.tHead.rows.length - 1] : null;
    if (!head) head = rows.find((r) => r.cells.length > 1 && Array.from(r.cells).every((c) => c.tagName === 'TH')) || null;
    if (!head) return null;
    for (const r of rows) for (const c of r.cells) if (c.rowSpan > 1) return null; // can't map columns
    const labels = [];
    for (const c of head.cells) {
      const text = cellText(c).slice(0, 40);
      for (let i = 0; i < c.colSpan; i++) labels.push(text);
    }
    if (labels.filter(Boolean).length < 2) return null;
    return { head, labels, headRows: table.tHead ? Array.from(table.tHead.rows) : [head] };
  }

  const HAS_CONTENT = 'img,svg,input,button,select,textarea,video,canvas,iframe,object,embed';

  // A header cell's text as it is shown: line breaks (e.g. "Your<br>Rating") become spaces
  // and hidden parts are skipped. innerText needs layout; fall back to textContent.
  function cellText(c) {
    const t = typeof c.innerText === 'string' && c.innerText.trim() ? c.innerText : c.textContent || '';
    return t.replace(/\s+/g, ' ').trim();
  }

  // Columns of row actions: every row has the same links or buttons with the same text (e.g.
  // add/remove icons and "Subscribe"). In a card they repeat on every card and crowd it, so
  // they are hidden. Data columns are kept even when every row has the same value ("Owned"),
  // because those cells hold text, not controls.
  const CONTROLS = 'a[href],button,input,select,[role="button"],[onclick]';
  function actionColumns(rows) {
    const byCol = new Map();
    for (const r of rows) {
      let col = 0;
      for (const c of r.cells) {
        if (!byCol.has(col)) byCol.set(col, []);
        byCol.get(col).push(c);
        col += c.colSpan;
      }
    }
    const found = new Set();
    if (rows.length < 2) return found;
    for (const [col, cells] of byCol) {
      if (cells.length < rows.length) continue; // column missing from some rows: not a clean column
      if (!cells.every((c) => c.querySelector(CONTROLS))) continue;
      const texts = new Set(cells.map((c) => cellText(c)));
      if (texts.size !== 1) continue; // values differ per row: real data
      const text = [...texts][0];
      // without text, only small icons count: a column of pictures (thumbnails) is content
      if (!text && !cells.every((c) => Array.from(c.querySelectorAll('img,svg')).every((i) => i.getBoundingClientRect().width <= 32))) continue;
      // all of the cell's text must come from its controls (no plain data next to them)
      const controlText = (c) => Array.from(c.querySelectorAll(CONTROLS)).map((e) => e.textContent).join(' ').replace(/\s+/g, ' ').trim();
      if (text && !cells.every((c) => controlText(c).length >= text.replace(/\s+/g, ' ').length - 1)) continue;
      found.add(col);
    }
    return found;
  }

  // Header cells the site lets you click to sort: a link or button inside, aria-sort, a
  // "sort" class, or a pointer cursor (script-sorted tables). Shown as a "Sort by" bar so
  // sorting still works in card view; the site's own cells and handlers are reused.
  let addedSpaces = []; // text nodes added after <br> in sort-bar buttons; removed with the marks

  function sortableHeaderCells(head) {
    return Array.from(head.cells).filter((c) => {
      if (!cellText(c)) return false;
      if (c.querySelector(CONTROLS) || c.hasAttribute('aria-sort') || /sort/i.test(c.className || '')) return true;
      const role = c.getAttribute('role');
      return role === 'button' || role === 'columnheader' && c.tabIndex >= 0 || getComputedStyle(c).cursor === 'pointer';
    });
  }

  function applyCards(table, { head, headRows, labels }) {
    table.setAttribute(A.cards, '');
    const sortable = sortableHeaderCells(head);
    for (const r of headRows) r.setAttribute(A.head, '');
    if (sortable.length) {
      head.setAttribute(A.sortbar, '');
      for (const c of sortable) {
        c.setAttribute(A.sortable, '');
        for (const br of c.querySelectorAll('br')) {
          const space = document.createTextNode(' ');
          br.after(space);
          addedSpaces.push(space);
        }
      }
    }
    const dataRows = Array.from(table.rows).filter((r) => !headRows.includes(r));
    const actionCols = actionColumns(dataRows);
    for (const r of table.rows) {
      if (headRows.includes(r)) continue;
      let col = 0;
      let thumb = null;
      let titled = false;
      let shown = 0;
      for (const c of r.cells) {
        const label = labels[col];
        const isAction = actionCols.has(col);
        col += c.colSpan;
        if (isAction) {
          c.setAttribute(A.actions, '');
          continue;
        }
        const hasText = !!(c.textContent || '').trim();
        if (!hasText && !c.querySelector(HAS_CONTENT)) {
          c.setAttribute(A.empty, '');
          continue;
        }
        if (!hasText && !thumb && c.querySelector('img,svg,picture,video,canvas')) {
          thumb = c; // picture only: left column of the card, no label
          c.setAttribute(A.thumb, '');
          continue;
        }
        shown++;
        if (!titled && hasText) {
          titled = true; // first value is the card's heading (e.g. the game's name)
          c.setAttribute(A.title, '');
          continue;
        }
        if (label) c.setAttribute(A.label, label);
      }
      if (thumb) {
        r.setAttribute(A.thumbRow, '');
        r.style.setProperty('--rsp-span', String(Math.max(shown, 1)));
      }
    }
  }

  function planPass(vw) {
    const all = document.body ? document.body.querySelectorAll('*') : [];
    const limit = Math.min(all.length, MAX_SCAN);
    const cand = [];
    const set = new Set();

    const consider = (el) => {
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.left >= vw - 1) return; // fully off-screen to the right (drawers, carousels)
      if (r.width > vw + 1 || r.right > vw + 1) {
        cand.push({ el, r });
        set.add(el);
      }
    };

    if (document.body) consider(document.body);
    for (let i = 0; i < limit; i++) consider(all[i]);

    const plan = [];
    for (const { el, r } of cand) {
      let p = el.parentElement;
      let nested = false;
      while (p) {
        if (set.has(p)) {
          nested = true;
          break;
        }
        p = p.parentElement;
      }
      if (nested) continue;

      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.position === 'fixed' && !(r.left >= -1 && r.left < vw - 20 && r.width > vw)) continue;
      if (el !== document.body && isClipped(el, vw, r, cs)) continue;

      const parent = el.parentElement;
      const pcs = parent ? getComputedStyle(parent) : null;
      const gridCols = (c) => (c.gridTemplateColumns && c.gridTemplateColumns !== 'none' ? c.gridTemplateColumns.split(/\s+/).length : 0);
      const floating = cs.cssFloat && cs.cssFloat !== 'none';

      // An inline item (form control, link, button...) that sticks out only because its
      // container forbids wrapping: let the container wrap instead.
      const nowrapParent =
        !!parent && /^inline/.test(cs.display) && /^(nowrap|pre)$/.test(getComputedStyle(parent).whiteSpace) ? parent : null;

      plan.push({
        el,
        parent,
        nowrapParent,
        tag: el.tagName,
        isData: el.tagName === 'TABLE' && isDataTable(el),
        cards:
          el.tagName === 'TABLE' && vw <= CARDS_MAX_VW && r.width > vw * CARDS_MIN_OVERFLOW && isDataTable(el)
            ? cardLabels(el)
            : null,
        absolute: cs.position === 'absolute' && r.right > vw + 1,
        floating,
        siblings:
          floating && parent
            ? Array.from(parent.children)
                .slice(0, MAX_SIBLINGS)
                .filter((s) => s !== el && getComputedStyle(s).cssFloat !== 'none')
            : [],
        selfWrap: /flex/.test(cs.display) && cs.flexWrap === 'nowrap' && cs.flexDirection.startsWith('row'),
        selfGrid: /grid/.test(cs.display) && gridCols(cs) > 1,
        parentWrap: !!pcs && /flex/.test(pcs.display) && pcs.flexWrap === 'nowrap' && pcs.flexDirection.startsWith('row'),
        parentGrid: !!pcs && /grid/.test(pcs.display) && gridCols(pcs) > 1,
      });
    }
    return plan;
  }

  function applyPlan(plan) {
    let changed = false;
    const set = (el, attr) => {
      if (el && !el.hasAttribute(attr)) {
        el.setAttribute(attr, '');
        changed = true;
      }
    };
    for (const p of plan) {
      const { el } = p;
      if (p.tag === 'TABLE') {
        if (el.hasAttribute(A.data) || el.hasAttribute(A.layout) || el.hasAttribute(A.cards)) {
          set(el, A.clip); // already reflowed but still too wide
        } else if (p.cards) {
          applyCards(el, p.cards);
          changed = true;
        } else {
          set(el, p.isData ? A.data : A.layout);
        }
      } else if (el.hasAttribute(A.fix)) {
        set(el, A.clip); // already reset but content is still wider than the viewport
      } else {
        set(el, A.fix);
        if (p.absolute) set(el, A.pos);
        if (p.floating) {
          set(el, A.unfloat);
          p.siblings.forEach((s) => set(s, A.unfloat));
        }
        if (p.selfWrap) set(el, A.wrap);
        if (p.selfGrid) set(el, A.grid);
      }
      if (p.nowrapParent) set(p.nowrapParent, A.fix); // A.fix includes white-space:normal
      if (p.parentWrap) set(p.parent, A.wrap);
      if (p.parentGrid) set(p.parent, A.grid);
    }
    return changed;
  }

  function overflowPasses() {
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const vw = document.documentElement.clientWidth;
      if (!vw) return;
      const root = document.scrollingElement || document.documentElement;
      if (root.scrollWidth <= vw + 1 && !rootClipsOverflow()) return;
      const plan = planPass(vw);
      if (!plan.length || !applyPlan(plan)) return;
    }
  }

  // The base stylesheet gives media max-width:100%, but an author height (e.g.
  // #hero{height:400px}) then squashes it. Those elements never overflow, so the
  // overflow passes miss them: find distorted media and let their height follow.
  function fixSquashedMedia() {
    const els = document.body ? document.body.querySelectorAll(`img:not([${A.media}]),video:not([${A.media}])`) : [];
    for (let i = 0; i < Math.min(els.length, 2000); i++) {
      const el = els[i];
      const nw = el.naturalWidth || el.videoWidth;
      const nh = el.naturalHeight || el.videoHeight;
      if (!nw || !nh) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const natural = nw / nh;
      if (Math.abs(r.width / r.height - natural) / natural < 0.02) continue;
      if (getComputedStyle(el).objectFit !== 'fill') continue; // cropping is intentional
      // Only fix it if max-width is what squashed it (not a deliberate stretch).
      const prev = el.style.getPropertyValue('max-width');
      const prio = el.style.getPropertyPriority('max-width');
      el.style.setProperty('max-width', 'none', 'important');
      const free = el.getBoundingClientRect().width;
      if (prev) el.style.setProperty('max-width', prev, prio);
      else el.style.removeProperty('max-width');
      if (!el.getAttribute('style')) el.removeAttribute('style');
      if (free > r.width + 1) el.setAttribute(A.media, '');
    }
  }

  // Wide data tables that sit inside their own scrolling (or clipping) box don't make the page
  // overflow, so the overflow passes never see them, and the scroller check would skip them
  // anyway. On narrow screens they read better as cards, so look for them directly. Only
  // tables that can be labelled from a header row are changed; other scrollers are left alone.
  const MAX_TABLES = 200;
  function cardsForBoxedTables() {
    const vw = document.documentElement.clientWidth;
    if (!vw || vw > CARDS_MAX_VW || !document.body) return false;
    let changed = false;
    const tables = document.body.getElementsByTagName('table');
    for (let i = 0; i < Math.min(tables.length, MAX_TABLES); i++) {
      const t = tables[i];
      if (t.hasAttribute(A.cards) || t.parentElement?.closest(`table[${A.cards}]`)) continue;
      const r = t.getBoundingClientRect();
      if (r.width <= vw * CARDS_MIN_OVERFLOW || r.height === 0) continue;
      if (!isDataTable(t)) continue;
      const labels = cardLabels(t);
      if (!labels) continue;
      applyCards(t, labels);
      changed = true;
    }
    return changed;
  }

  function fixPass() {
    if (!active) return;
    lastRun = Date.now();
    overflowPasses();
    if (cardsForBoxedTables()) overflowPasses(); // card contents may still need fitting
    fixSquashedMedia();
  }

  function clearMarks() {
    for (const n of addedSpaces) n.remove();
    addedSpaces = [];
    document.querySelectorAll(`[${A.thumbRow}]`).forEach((r) => {
      r.style.removeProperty('--rsp-span');
      if (!r.getAttribute('style')) r.removeAttribute('style');
    });
    for (const a of ALL_ATTRS) document.querySelectorAll(`[${a}]`).forEach((e) => e.removeAttribute(a));
  }

  // Re-measure from scratch so elements can "un-shrink" when the window grows.
  function reflow() {
    if (!active) return;
    clearMarks();
    fixPass();
  }

  // ----------------------------------------------------------- observers
  // One timer for everything. A pending full reflow (clear + re-measure) is never
  // downgraded to a plain fixPass, or a DOM change right after a resize would stop
  // the layout relaxing when the window grows.
  let pendingFn = null;
  function schedule(fn, delay) {
    if (pendingFn === reflow) fn = reflow;
    clearTimeout(debounceTimer);
    pendingFn = fn;
    const wait = Math.max(delay, 600 - (Date.now() - lastRun));
    debounceTimer = setTimeout(() => {
      pendingFn = null;
      fn();
    }, Math.max(wait, 0));
  }
  const onResize = () => schedule(reflow, 150);
  const onMutations = (muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && n.id !== STYLE_ID && !n.hasAttribute?.(OWN_META)) {
          schedule(fixPass, 250);
          return;
        }
      }
    }
  };

  const onMediaLoad = (e) => {
    if (e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) schedule(fixPass, 250);
  };

  function startObservers() {
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('load', onMediaLoad, true);
    document.addEventListener('loadedmetadata', onMediaLoad, true);
    if (!mo) {
      mo = new MutationObserver(onMutations);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  function stopObservers() {
    window.removeEventListener('resize', onResize);
    document.removeEventListener('load', onMediaLoad, true);
    document.removeEventListener('loadedmetadata', onMediaLoad, true);
    if (mo) {
      mo.disconnect();
      mo = null;
    }
    clearTimeout(debounceTimer);
    pendingFn = null;
  }

  // ------------------------------------------------------- apply / remove
  function apply() {
    if (active) return;
    active = true;
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = CSS;
    (document.head || document.documentElement).appendChild(styleEl);
    ensureViewport();
    startObservers();
    fixPass();
  }

  function remove() {
    if (!active) return;
    active = false;
    stopObservers();
    clearMarks();
    styleEl?.remove();
    styleEl = null;
    viewportUndo?.();
    viewportUndo = null;
  }

  // What the last evaluate() decided, for the popup's status line.
  let decision = 'starting';

  function evaluate() {
    const m = mode();
    if (m === 'off') {
      decision = settings.enabled ? 'off-site' : 'off-global';
      return remove();
    }
    const why = m === 'force' ? '' : responsiveReason();
    if (!why) {
      decision = m === 'force' ? 'forced' : 'fixing';
      if (active) reflow();
      else apply();
    } else {
      decision = `responsive-${why}`;
      remove();
    }
  }

  function status() {
    const root = document.scrollingElement || document.documentElement;
    return {
      version: api.runtime.getManifest().version,
      decision,
      active,
      fixes: active ? document.querySelectorAll(ALL_ATTRS.map((a) => `[${a}]`).join(',')).length : 0,
      layoutWidth: document.documentElement.clientWidth,
      screenWidth: screen.width,
      overflows: root.scrollWidth > document.documentElement.clientWidth + 1,
      desktopFallback: !!desktopFallback,
    };
  }

  // ------------------------------------------------------------------ boot
  function waitForStylesheets(ms) {
    const pending = Array.from(document.querySelectorAll('link[rel~="stylesheet" i]')).filter((l) => !l.sheet && !l.disabled);
    if (!pending.length) return Promise.resolve();
    return Promise.race([
      Promise.all(
        pending.map(
          (l) =>
            new Promise((res) => {
              l.addEventListener('load', res, { once: true });
              l.addEventListener('error', res, { once: true });
            })
        )
      ),
      new Promise((res) => setTimeout(res, ms)),
    ]);
  }

  async function boot() {
    settings = await loadSettings();
    if (document.readyState === 'loading') {
      await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    }
    await waitForStylesheets(1500);
    evaluate();
    if (document.readyState !== 'complete') window.addEventListener('load', evaluate, { once: true });
  }

  try {
    // The popup asks for a status line. Answer synchronously (works in Chrome and Firefox).
    api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'responsivify-status') sendResponse(status());
    });
  } catch {
    /* extension context invalidated */
  }

  try {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.settings) {
        settings = normalize(changes.settings.newValue);
        if (document.readyState !== 'loading') evaluate();
      }
    });
  } catch {
    /* extension context invalidated */
  }

  boot();
})();
