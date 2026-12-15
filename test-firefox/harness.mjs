// Firefox test harness: drives real Firefox (Gecko) through geckodriver, with the
// dist/firefox build installed as a temporary add-on, set up to behave like Firefox for
// Android (mobile viewport, touch pointer, font inflation, 412px-wide screen).
//
// Needs: FIREFOX_BIN (Firefox 128+), GECKODRIVER (path to geckodriver). On GitHub's
// ubuntu runners both are preinstalled; the workflow sets them.
import { Builder } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';
import { createServer } from 'node:http';
import { readFileSync, mkdtempSync, cpSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(root, 'test', 'fixtures');
const DIST = join(root, 'dist', 'firefox');
const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.json'), 'utf8'));
export const ADDON_ID = manifest.browser_specific_settings.gecko.id;
export const ADDON_UUID = '0f8c6e2a-5b1d-4c3e-9a7f-2d4b6c8e0a1f'; // fixed moz-extension:// host
export const POPUP = `moz-extension://${ADDON_UUID}/popup.html`;

export const PHONE = { width: 412, height: 915 };

export function startServer() {
  const server = createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = join(FIXTURES, name);
    if (!file.startsWith(FIXTURES) || !existsSync(file)) return res.writeHead(404).end();
    const type = { '.html': 'text/html' }[extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type }).end(readFileSync(file));
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: (f) => `http://127.0.0.1:${port}/${f}`, close: () => server.close() });
    })
  );
}

// The add-on as an .xpi. The installed Firefox may be older than the manifest's
// strict_min_version, so the test copy only requires 128 (first version with full MV3).
function buildXpi() {
  if (!existsSync(join(DIST, 'manifest.json'))) throw new Error('dist/firefox missing: run `npm run build` first');
  const dir = mkdtempSync(join(tmpdir(), 'rsp-xpi-'));
  cpSync(DIST, join(dir, 'addon'), { recursive: true });
  const m = structuredClone(manifest);
  m.browser_specific_settings.gecko.strict_min_version = '128.0';
  writeFileSync(join(dir, 'addon', 'manifest.json'), JSON.stringify(m));
  execFileSync('zip', ['-qr', join(dir, 'addon.xpi'), '.'], { cwd: join(dir, 'addon') });
  return join(dir, 'addon.xpi');
}

export async function launch({ phone = true, addon = true } = {}) {
  const binary = process.env.FIREFOX_BIN;
  const driverPath = process.env.GECKODRIVER;
  if (!binary || !driverPath) throw new Error('set FIREFOX_BIN and GECKODRIVER');
  const o = new firefox.Options().setBinary(binary).addArguments('-headless');
  const prefs = {
    'extensions.webextensions.uuids': JSON.stringify({ [ADDON_ID]: ADDON_UUID }),
    'browser.shell.checkDefaultBrowser': false,
    'datareporting.policy.dataSubmissionEnabled': false,
  };
  if (phone) {
    Object.assign(prefs, {
      'dom.meta-viewport.enabled': true, // 980px layout without a viewport tag, as on Android
      'apz.allow_zooming': true,
      'ui.primaryPointerCapabilities': 1, // coarse pointer (touchscreen)
      'ui.allPointerCapabilities': 1,
      'dom.w3c_touch_events.enabled': 1,
      'font.size.inflation.forceEnabled': true, // Android's font inflation
      'font.size.inflation.minTwips': 120,
    });
  }
  for (const [k, v] of Object.entries(prefs)) o.setPreference(k, v);
  const size = phone ? PHONE : { width: 1280, height: 900 };
  const env = { ...process.env, MOZ_HEADLESS_WIDTH: String(size.width), MOZ_HEADLESS_HEIGHT: String(size.height) };
  // --allow-system-access lets tests open the popup page through Firefox's own UI code
  // (Firefox 138+ refuses WebDriver navigation to moz-extension:// URLs). Needs geckodriver 0.36+.
  const service = new firefox.ServiceBuilder(driverPath).addArguments('--allow-system-access').setEnvironment(env);
  const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(o).setFirefoxService(service).build();
  await driver.manage().window().setRect(size);
  if (addon) await driver.installAddon(buildXpi(), true);
  return driver;
}

// Wait until the add-on's marks stop changing (it debounces up to ~600ms).
export async function settle(driver, quietMs = 800, maxMs = 6000) {
  const snap = () =>
    driver.executeScript(() =>
      Array.from(document.querySelectorAll('*'))
        .map((e) => e.getAttributeNames().filter((n) => n.startsWith('data-rsp')).join(','))
        .join('|') + '#' + !!document.getElementById('__responsivify-style')
    );
  const start = Date.now();
  let last = await snap();
  let since = Date.now();
  while (Date.now() - start < maxMs) {
    await driver.sleep(150);
    const now = await snap();
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= quietMs) return;
  }
}

// Open a page of the add-on (e.g. the popup) in a new window, the way Firefox itself would,
// and switch to it. Returns the handle of the window that was active before.
export async function openAddonPage(driver, url) {
  const before = await driver.getAllWindowHandles();
  const previous = await driver.getWindowHandle();
  await driver.setContext(firefox.Context.CHROME);
  try {
    await driver.executeScript((u) => {
      const win = Services.wm.getMostRecentWindow('navigator:browser');
      win.openTrustedLinkIn(u, 'window');
    }, url);
  } finally {
    await driver.setContext(firefox.Context.CONTENT);
  }
  let handle;
  for (let i = 0; i < 50 && !handle; i++) {
    await driver.sleep(100);
    handle = (await driver.getAllWindowHandles()).find((h) => !before.includes(h));
  }
  if (!handle) throw new Error(`could not open ${url}`);
  await driver.switchTo().window(handle);
  for (let i = 0; i < 50 && !(await driver.getCurrentUrl()).startsWith('moz-extension:'); i++) await driver.sleep(100);
  return previous;
}

export const metrics = (driver) =>
  driver.executeScript(() => ({
    layoutWidth: document.documentElement.clientWidth,
    scrollWidth: (document.scrollingElement || document.documentElement).scrollWidth,
    active: !!document.getElementById('__responsivify-style'),
  }));
