# Responsivify

Reflows fixed-width web pages to fit the current window at render time. Chrome and Firefox (Manifest V3).

## Layout
- `src/` – the extension (one shared base `manifest.json`).
- `scripts/build.mjs` – writes `dist/chrome/` and `dist/firefox/` (adds the Firefox-only
  `browser_specific_settings`, so Chrome no longer warns about an unknown key).
- `test/` – Chromium suite (Chrome build); `test-firefox/` – Firefox suite (Firefox build).
  Both use the fixture pages in `test/fixtures/`.

## Commands
Run `npm ci` first.
- `npm run build` – build `dist/chrome` and `dist/firefox`.
- `npm run package` – build and zip: `dist/responsivify-<browser>-<version>.zip`.
- `npm test` – both suites below.
- `npm run test:chrome` – the Chrome build in Chromium (Playwright).
- `npm run test:firefox` – the Firefox build in real Firefox, set up like Firefox for Android.
  Needs `FIREFOX_BIN` and `GECKODRIVER` (0.36+). Test with one of the latest 3 Firefox releases;
  the release workflow installs the current one and fails if it is older than that. Firefox's font inflation can't be
  reproduced in headless desktop Firefox, so only the CSS that disables it is checked.
- `npm run lint` – build, then run Mozilla's add-on linter (same checks as AMO).

## Releasing
1. Bump `version` in `src/manifest.json` and `package.json`, add a `CHANGELOG.md` entry, push to `main`.
2. On GitHub: Releases -> Draft a new release -> tag `v<version>` (e.g. `v0.3.1`, created on publish,
   target `main`) -> Publish.
3. The Release workflow (`.github/workflows/release.yml`) checks the tag matches the manifest
   version, runs the tests and Mozilla's linter, then attaches
   `responsivify-firefox-<version>.zip` (upload this to addons.mozilla.org),
   `responsivify-chrome-<version>.zip` and `responsivify-source-<version>.zip` to the release.
   If any check fails, nothing is attached: fix it, then re-run the workflow from the Actions tab.
   It can also be run by hand from the Actions tab to build and check without a release.

## Install (development)
- Chrome / Edge: chrome://extensions -> Developer mode -> Load unpacked -> `dist/chrome`.
- Firefox: about:debugging#/runtime/this-firefox -> Load Temporary Add-on -> `dist/firefox-dev/manifest.json`
  (or `dist/responsivify-firefox-dev-<version>.zip`). The dev build is named "Responsivify (dev)" and has
  its own add-on id, so it runs next to the signed add-on; never upload it to addons.mozilla.org.

## Firefox add-on id
The id in `scripts/build.mjs` (`GECKO_ID`) is the add-on's permanent identity on
addons.mozilla.org. Never change it after the first upload.

## How it works
- Overflow-driven: only elements that stick out past the viewport are touched.
- Fixed widths reset, floats unfloated, flex rows wrap, fixed grids become auto-fit,
  layout tables stack, images/video/iframes scale. Wide data tables on narrow screens become
  one card per row, labelled from the header row; other data tables scroll sideways.
- On touch devices, a page laid out at a desktop width (no device-width viewport) counts as
  not responsive, whatever media queries it has. Firefox font inflation is turned off on pages
  it fixes (`-moz-text-size-adjust:none`).
- Images squashed by `max-width:100%` plus an author height get their aspect ratio back
  (object-fit crops and deliberate stretches are left alone).
- Elements inside intentional scrollers and sliders are left alone.
- Re-runs on window resize, DOM changes and media loads; on resize, marks are removed and
  re-measured so content relaxes again when the window grows.
- Injects `width=device-width` viewport meta when missing (matters on mobile browsers).
- Auto mode skips pages that look responsive (device-width viewport or width media queries).
  The popup lets you force it on, or turn it off, per site, and changes apply to open tabs live.

## Store listing
`STORE_LISTING.md` has the addons.mozilla.org text; `store/screenshots/` the screenshots
(regenerate with `node store/screenshots.mjs` after `npm run build`).

## Privacy
Responsivify collects no data; see `PRIVACY.md`. If a change ever sends data anywhere, update
`PRIVACY.md` and `data_collection_permissions` in `scripts/build.mjs` before releasing it.

## License
MIT, see `LICENSE`.
