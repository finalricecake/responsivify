// Shared test harness: serves test/fixtures over HTTP (content scripts don't run
// on file://) and launches Chromium with the built extension from dist/chrome.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    // Fall back to a global install (NODE_PATH is ignored by ESM imports).
    for (const p of (process.env.NODE_PATH || '').split(':').filter(Boolean)) {
      try {
        return require(join(p, 'playwright'));
      } catch {}
    }
    return require('/opt/node-tools/node_modules/playwright');
  }
}
export const { chromium } = loadPlaywright();

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(root, 'test', 'fixtures');
export const EXT = join(root, 'dist', 'chrome');

export function startServer() {
  const server = createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = join(FIXTURES, name);
    if (!file.startsWith(FIXTURES) || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    const type = { '.html': 'text/html', '.css': 'text/css' }[extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type }).end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: (f) => `http://127.0.0.1:${port}/${f}`, close: () => server.close() });
    });
  });
}

export async function launch(options = {}) {
  if (!existsSync(join(EXT, 'manifest.json'))) throw new Error('dist/chrome missing: run `npm run build` first');
  const userDataDir = mkdtempSync(join(tmpdir(), 'rsp-profile-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    channel: 'chromium', // new headless mode, which supports extensions
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    ...options,
  });
  return { context, extensionId: () => findExtensionId() };
}

// Chrome derives an unpacked extension's id from its absolute path:
// sha256(path), first 32 hex digits, each mapped 0-f -> a-p.
function findExtensionId() {
  const hex = createHash('sha256').update(EXT).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

// Open a fixture at a given viewport width and wait for Responsivify to settle.
export async function openAt(context, url, width, height = 800) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.goto(url, { waitUntil: 'load' });
  await settle(page);
  return page;
}

// The script debounces at up to ~600ms; wait until the marks stop changing.
export async function settle(page, quietMs = 700, maxMs = 5000) {
  const snapshot = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('*'))
        .map((e) => Array.from(e.attributes).filter((a) => a.name.startsWith('data-rsp')).map((a) => a.name).join(','))
        .join('|') + '#' + !!document.getElementById('__responsivify-style')
    );
  const start = Date.now();
  let last = await snapshot();
  let stableSince = Date.now();
  while (Date.now() - start < maxMs) {
    await page.waitForTimeout(100);
    const now = await snapshot();
    if (now !== last) {
      last = now;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= quietMs) return;
  }
}

export const metrics = (page) =>
  page.evaluate(() => ({
    vw: document.documentElement.clientWidth,
    scrollWidth: (document.scrollingElement || document.documentElement).scrollWidth,
    active: !!document.getElementById('__responsivify-style'),
    marks: document.querySelectorAll(
      '[data-rsp-fix],[data-rsp-pos],[data-rsp-unfloat],[data-rsp-wrap],[data-rsp-grid],[data-rsp-data],[data-rsp-layout],[data-rsp-clip]'
    ).length,
  }));

export const rect = (page, sel) =>
  page.$eval(sel, (e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width, height: r.height };
  });

export const attrs = (page, sel) =>
  page.$eval(sel, (e) => Array.from(e.attributes).map((a) => a.name).filter((n) => n.startsWith('data-rsp')));

export async function setSettings(context, extensionId, settings) {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId}/popup.html`);
  await p.evaluate((s) => chrome.storage.local.set({ settings: s }), settings);
  await p.close();
}
