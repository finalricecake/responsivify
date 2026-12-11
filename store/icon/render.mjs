// Renders the icon PNGs into src/icons/ from icon.svg (48px and up) and icon-small.svg (16, 32).
//   node store/icon/render.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../test/helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const icons = join(here, '..', '..', 'src', 'icons');
const svg = (f) => readFileSync(join(here, f), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [16, 32, 48, 96, 128]) {
  const src = size <= 32 ? svg('icon-small.svg') : svg('icon.svg');
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
  writeFileSync(join(icons, `icon${size}.png`), await page.screenshot({ omitBackground: true }));
  console.log(`icon${size}.png`);
}
// Preview sheet: every size at 1x on light and dark backgrounds, plus a 4x zoom of the small ones.
const imgs = [16, 32, 48, 96, 128].map((s) => `<img src="data:image/png;base64,${readFileSync(join(icons, `icon${s}.png`)).toString('base64')}" width="${s}" height="${s}">`).join('');
const zoom = [16, 32].map((s) => `<img src="data:image/png;base64,${readFileSync(join(icons, `icon${s}.png`)).toString('base64')}" width="${s * 4}" height="${s * 4}" style="image-rendering:pixelated">`).join('');
await page.setViewportSize({ width: 760, height: 540 });
await page.setContent(`<style>body{margin:0;font:14px system-ui}div{display:flex;gap:24px;align-items:flex-end;padding:24px}.l{background:#f4f4f5}.d{background:#1c1b22;color:#eee}</style>
<div class="l">${imgs}</div><div class="d">${imgs}</div><div class="l">${zoom}<span>16px and 32px at 4&times;</span></div>`);
await page.screenshot({ path: join(here, 'preview.png') });
await browser.close();
