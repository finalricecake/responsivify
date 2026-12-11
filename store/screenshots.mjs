// Renders the store screenshots into store/screenshots/ (1280x800, as AMO recommends).
//   node store/screenshots.mjs   (run `npm run build` first)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium, launch, settle } from '../test/helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'screenshots');
mkdirSync(out, { recursive: true });

const html = readFileSync(join(here, 'demo', 'index.html'));
const server = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(html));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const demoUrl = `http://127.0.0.1:${server.address().port}/`;

const PHONE = { width: 390, height: 720 };

async function shoot(context, extId) {
  const page = await context.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(demoUrl, { waitUntil: 'load' });
  if (extId) await settle(page);
  else await page.waitForTimeout(300);
  const png = await page.screenshot();
  await page.close();
  return png.toString('base64');
}

// Before: plain browser, no extension.
const plain = await chromium.launch();
const before = await shoot(await plain.newContext({ deviceScaleFactor: 2 }));
await plain.close();

// After: same page with Responsivify loaded.
const { context, extensionId } = await launch({ deviceScaleFactor: 2 });
const extId = await extensionId();
const after = await shoot(context, extId);

// Popup rendered on its own, pretending the active tab is the demo site.
const pop = await context.newPage();
await pop.addInitScript(() => {
  chrome.tabs.query = async () => [{ url: 'http://millbrook-railway.example/' }];
});
await pop.setViewportSize({ width: 308, height: 220 });
await pop.goto(`chrome-extension://${extId}/popup.html`);
await pop.waitForSelector('input[name="site"]:checked');
const popupPng = (await pop.locator('body').screenshot()).toString('base64');
await context.close();

const frame = (b64, label, tone) => `
  <figure>
    <figcaption class="${tone}">${label}</figcaption>
    <div class="phone"><img src="data:image/png;base64,${b64}"></div>
  </figure>`;

const BASE = `
*{box-sizing:border-box}
body{margin:0;width:1280px;height:800px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
  background:linear-gradient(135deg,#1f3b4d,#2c5f6e);color:#fff;overflow:hidden}
h1{margin:0;font-size:34px;font-weight:700;letter-spacing:-.3px}
p.sub{margin:6px 0 0;font-size:18px;color:#cfe3ea}
.phone{width:300px;height:554px;border-radius:30px;background:#111;padding:10px;box-shadow:0 18px 40px rgba(0,0,0,.35)}
.phone img{width:280px;height:534px;border-radius:20px;display:block;object-fit:cover;object-position:top left}
figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:14px}
figcaption{font-size:20px;font-weight:700;padding:6px 16px;border-radius:999px}
.bad{background:#b4473a}.good{background:#3d8b5a}
`;

const page1 = `<!doctype html><html><head><style>${BASE}
header{padding:34px 60px 0;text-align:center}
.row{display:flex;justify-content:center;align-items:center;gap:70px;margin-top:26px}
.arrow{font-size:54px;color:#cfe3ea}
</style></head><body>
<header><h1>Fixed-width websites, made to fit</h1>
<p class="sub">The same old-fashioned page in a phone-sized window</p></header>
<div class="row">
${frame(before, 'Without Responsivify', 'bad')}
<div class="arrow">&rarr;</div>
${frame(after, 'With Responsivify', 'good')}
</div></body></html>`;

const page2 = `<!doctype html><html><head><style>${BASE}
.wrap{display:flex;align-items:center;justify-content:center;gap:80px;height:800px;padding:0 70px}
.text{max-width:470px}
.text h1{font-size:36px}
ul{padding-left:0;list-style:none;margin:26px 0 0;font-size:19px;line-height:1.5}
li{margin:0 0 16px;padding-left:28px;position:relative;color:#e6f1f4}
li::before{content:"";position:absolute;left:0;top:9px;width:12px;height:12px;border-radius:50%;background:#7fd1a0}
li b{color:#fff}
.popup{background:#fff;border-radius:12px;box-shadow:0 18px 40px rgba(0,0,0,.35);padding:6px;transform:scale(1.45);transform-origin:center}
.popup img{display:block;width:308px}
</style></head><body><div class="wrap">
<div class="text"><h1>You decide, site by site</h1>
<ul>
<li><b>Auto</b> fixes only pages that don't already fit your screen.</li>
<li><b>Always on</b> for sites that claim to be mobile-friendly but aren't.</li>
<li><b>Off</b> for any site you'd rather see untouched.</li>
<li>No data collected. Everything happens on your device.</li>
</ul></div>
<div class="popup"><img src="data:image/png;base64,${popupPng}"></div>
</div></body></html>`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
for (const [name, doc] of [['1-before-after.png', page1], ['2-per-site-control.png', page2]]) {
  const p = await ctx.newPage();
  await p.setContent(doc, { waitUntil: 'load' });
  await p.screenshot({ path: join(out, name) });
  console.log('wrote', join(out, name));
}
await browser.close();
server.close();
