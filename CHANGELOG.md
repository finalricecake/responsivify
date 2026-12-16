# Changelog

## 0.3.8
- Fixed: a toolbar (such as BGG's search box with Go and Clear) could stay on one line wider than
  the screen, so phones zoomed the whole page out. Stacked layout-table cells may now wrap, and so
  may any container whose no-wrap setting is the only thing pushing its controls off-screen.

## 0.3.7
- Sorting in card view: when the table's header has sort controls (links, buttons, aria-sort,
  a "sort" class or a pointer cursor), the header row is shown above the cards as a "Sort by"
  bar of the site's own header cells, so tapping one sorts exactly as the site does. Headers
  that can't sort are left out; tables without sort controls get no bar.

## 0.3.6
- Cards hide row-action columns: a column where every row has the same links or buttons (e.g.
  add/remove icons and "Subscribe"). Data columns stay, even when every row has the same value,
  and so do picture columns.

## 0.3.5
- Cards: each label sits in a fixed column and the whole value flows beside it, so values line
  up even when the site adds its own margins, and multi-part values (a comment and its date,
  a row of icons) stay together instead of being squeezed into narrow columns.

## 0.3.4
- Tidier table cards: each row is a rounded card with the picture on the left, the first value
  (e.g. the game's name) as a bold heading, and the other values in one aligned column with
  smaller, lighter labels.
- Labels read header text as displayed, so "Your<br>Rating" becomes "Your Rating".

## 0.3.3
- Wide data tables that sit inside their own sideways-scrolling box (as on boardgamegeek.com
  collection pages) now become cards on narrow screens too. Before, the page itself fitted, so
  the table was never looked at. Other scrolling content is still left alone.
- `firefox-dev` build for loading unsigned in desktop Firefox.

## 0.3.2
- Fixed: on sites whose scripts add or rewrite their own desktop viewport tag (e.g. width=1024),
  that tag won over Responsivify's, so the page stayed laid out at desktop width and shrunk to
  fit, with tiny text, even with Always on. Responsivify now keeps its viewport tag the newest
  one and never edits the page's own tags; switching off restores the page's viewport.
- Popup shows the page's layout width and the screen width, and warns when a page is still laid
  out for a desktop screen.

## 0.3.1
- Popup shows the installed version and a status line for the current page: fixing it, left
  alone as mobile-friendly (and why), switched off, or not running.
- If Firefox has not given the add-on access to websites, the popup says so and offers an
  "Allow access to websites" button (declares `host_permissions` so it can be requested).
- Firefox test suite: the Firefox build is now tested in real Firefox, set up like Firefox for
  Android; Chromium tests only cover the Chrome build.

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
