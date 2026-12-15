# Changelog

## 0.3.0
- Wide data tables on narrow screens become labelled cards, one per row (thumbnails beside the
  details, empty cells hidden). Small or unlabellable tables still scroll sideways.
- Fixed: on phones, pages without a device-width viewport but with width media queries were
  wrongly skipped as responsive (e.g. boardgamegeek.com collection pages).
- Fixed: Firefox for Android font inflation made text giant on reflowed pages.
- Tests run in an emulated phone as well as desktop windows.

## 0.2.2
- New icon, at 16, 32, 48, 96 and 128px.

## 0.2.1
- Ship `LICENSE` (MIT) and `PRIVACY.md` inside the extension package.

## 0.2.0
- Renamed to Responsivify.
- Images squashed by `max-width` plus a fixed CSS height keep their aspect ratio.
- Fixed: a DOM change right after a window resize could stop the layout relaxing.
- Separate Chrome and Firefox builds; permanent Firefox add-on id; declares no data collection.
- Regression test suite (reflow fixtures and popup modes).

## 0.1.0
- First version.
