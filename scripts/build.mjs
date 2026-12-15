#!/usr/bin/env node
// Builds per-browser copies of the extension from src/ into dist/<browser>/.
//   node scripts/build.mjs            -> dist/chrome, dist/firefox
//   node scripts/build.mjs --zip      -> also dist/responsivify-<browser>-<version>.zip
// GECKO_ID is the permanent addons.mozilla.org identity of the add-on: never change it
// after the first upload, or Firefox treats it as a different add-on.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const dist = join(root, 'dist');
const base = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));

const targets = {
  chrome: (m) => m,
  firefox: (m) => firefoxManifest(m),
  // For loading unsigned in desktop Firefox (about:debugging -> Load Temporary Add-on).
  // Own id and name, so it can run next to the signed add-on without replacing it.
  'firefox-dev': (m) => {
    const f = firefoxManifest(m);
    f.name = `${m.name} (dev)`;
    f.action = { ...f.action, default_title: `${m.action.default_title} (dev)` };
    f.browser_specific_settings.gecko.id = 'responsivify-dev@localhost';
    return f;
  },
};

function firefoxManifest(m) {
  return {
    ...m,
    browser_specific_settings: {
      gecko: {
        id: GECKO_ID,
        strict_min_version: '140.0',
        // Required by addons.mozilla.org for new add-ons: Responsivify collects nothing.
        data_collection_permissions: { required: ['none'] },
      },
      gecko_android: { strict_min_version: '142.0' },
    },
  };
}

const GECKO_ID = '{b3d736bc-8f73-4abe-8f03-dda5a84bcb53}';

const zip = process.argv.includes('--zip');
for (const [name, transform] of Object.entries(targets)) {
  const out = join(dist, name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(src, out, { recursive: true });
  for (const doc of ['LICENSE', 'PRIVACY.md']) cpSync(join(root, doc), join(out, doc));
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(transform(structuredClone(base)), null, 2) + '\n');
  if (zip) {
    const file = join(dist, `responsivify-${name}-${base.version}.zip`);
    rmSync(file, { force: true });
    execFileSync('zip', ['-qr', file, '.'], { cwd: out });
  }
  console.log(`built ${out}`);
}
